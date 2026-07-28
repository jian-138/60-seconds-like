using Godot;
using DeepSea.Data;
using DeepSea.Types;
using System.IO;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

namespace DeepSea.Autoload;

public partial class LLMService : Node
{
    private static readonly System.Net.Http.HttpClient Http = new() { Timeout = System.Threading.Timeout.InfiniteTimeSpan };

    public static LLMService? Instance { get; private set; }

    public sealed class LlmGenerationException : Exception
    {
        public string Code { get; }
        public string? Detail { get; }
        public LlmGenerationException(string code, string message, string? detail = null) : base(message)
        {
            Code = code;
            Detail = detail;
        }
    }

    public override void _EnterTree()
    {
        Instance = this;
        LoadEnvFile();
    }

    private static bool _envLoaded;

    private static void LoadEnvFile()
    {
        if (_envLoaded) return;
        _envLoaded = true;

        try
        {
            var projectDir = ProjectSettings.GlobalizePath("res://");
            var envPath = Path.Combine(projectDir, "..", ".env.local");
            var fullPath = Path.GetFullPath(envPath);
            if (!File.Exists(fullPath)) return;

            foreach (var line in File.ReadAllLines(fullPath))
            {
                var trimmed = line.Trim();
                if (string.IsNullOrWhiteSpace(trimmed) || trimmed.StartsWith('#')) continue;
                var eq = trimmed.IndexOf('=');
                if (eq < 1) continue;

                var key = trimmed[..eq].Trim();
                var value = trimmed[(eq + 1)..].Trim();
                if (string.IsNullOrWhiteSpace(value)) continue;

                System.Environment.SetEnvironmentVariable(key, value, EnvironmentVariableTarget.Process);
            }
        }
        catch (Exception ex)
        {
            GD.PrintErr($"[LLM] .env.local 加载失败: {ex.Message}");
        }
    }
    public override void _ExitTree() { if (ReferenceEquals(Instance, this)) Instance = null; }

    public LlmProvider GetProvider() => HasDeepSeekConfig() ? LlmProvider.DeepSeek : LlmProvider.Unknown;
    public bool IsConfigured() => HasDeepSeekConfig();

    public string GetApiKey() => GetEnvironmentValue("DEEPSEEK_API_KEY", "VITE_DEEPSEEK_API_KEY");
    public string GetModel() => GetEnvironmentValue("DEEPSEEK_MODEL", "VITE_DEEPSEEK_MODEL", fallback: "deepseek-chat");
    public string GetBaseUrl() => GetEnvironmentValue("DEEPSEEK_BASE_URL", "VITE_DEEPSEEK_BASE_URL", fallback: "https://api.deepseek.com/v1").TrimEnd('/');
    public string GetChatCompletionsUrl() => $"{GetBaseUrl()}/chat/completions";

    public string GetStatusSummary()
    {
        var provider = GetProvider();
        var configured = IsConfigured() ? "ready" : "missing_api_key";
        return $"{provider}:{configured}";
    }

    public async Task<(List<string> Items, PetState Pet, List<EndingLineState> EndingLines)> GenerateInitialLoadout()
    {
        EnsureConfigured();

        const int maxAttempts = 3;
        for (var attempt = 1; attempt <= maxAttempts; attempt++)
        {
            try
            {
                var compact = attempt > 1;
                var payload = await RequestJsonOrThrowAsync(
                    BuildLoadoutMessages(compact),
                    timeoutMs: compact ? 30_000 : 28_000,
                    temperature: compact ? 0.05 : 0.18,
                    maxTokens: compact ? 1300 : 1500,
                    forceJsonObject: attempt == 1);

                var (rawItems, items, pet, endingLines) = NormalizeInitialLoadout(payload);

                GD.Print($"[LLM] 物资第{attempt}次 原始{rawItems.Count}个: [{string.Join(", ", rawItems)}]");
                GD.Print($"[LLM] 物资第{attempt}次 过滤{items.Count}个: [{string.Join(", ", items)}]");

                if (items.Count >= GameBalance.InitialOwnedItemMin)
                    return (items.Take(GameBalance.InitialGeneratedItemPoolSize).ToList(), pet, endingLines);

                GD.Print($"[LLM] 第 {attempt} 次物资生成仅得 {items.Count} 个有效道具，重试...");
            }
            catch (LlmGenerationException ex)
            {
                GD.PrintErr($"[LLM] 第 {attempt} 次物资生成失败: {ex.Message}");
                if (attempt >= maxAttempts) throw;
            }

            await Task.Delay(750 * attempt);
        }

        throw new LlmGenerationException("initial_loadout_items_invalid",
            $"{maxAttempts} 次尝试后仍无法生成 {GameBalance.InitialOwnedItemMin} 个有效物资，请检查 LLM 输出");
    }

    public async Task<(ActiveEvent Event, DayEventDebug Debug)> GenerateDayEvent(GameStateData state, NarrativeChain? chainContext = null)
    {
        if (state.LlmMode != LlmMode.Enabled) throw new LlmGenerationException("llm_disabled", "generateDayEvent 在 LLM 关闭时被调用");
        EnsureConfigured();
        var actualChain = chainContext ?? state.NarrativeChain;
        try
        {
            var payload = await RequestJsonOrThrowAsync(BuildDayEventMessages(state, actualChain, compact: false), 30_000,
                temperature: state.Day <= 1 ? 0.2 : 0.3, maxTokens: state.Day <= 1 ? 1200 : 1800);
            var evt = NormalizeDayEvent(payload, state.Day);
            return (evt, new DayEventDebug { Source = "llm", Status = "success", Attempts = 1, LastRequestedDay = state.Day, EventTitle = evt.Title, InteractionType = evt.InteractionType.ToString() });
        }
        catch (LlmGenerationException primaryError) when (IsRetryableDayEventError(primaryError))
        {
            try
            {
                var payload = await RequestJsonOrThrowAsync(BuildDayEventMessages(state, actualChain, compact: true),
                    35_000, temperature: 0.08, maxTokens: 2200, forceJsonObject: true);
                var evt = NormalizeDayEvent(payload, state.Day);
                return (evt, new DayEventDebug { Source = "llm", Status = "success", Reason = "compact_retry", Detail = primaryError.Detail, Attempts = 2, LastRequestedDay = state.Day, EventTitle = evt.Title, InteractionType = evt.InteractionType.ToString() });
            }
            catch (LlmGenerationException compactError)
            {
                throw new LlmGenerationException(
                    compactError.Code,
                    compactError.Message,
                    $"首次失败: {primaryError.Detail ?? primaryError.Message}\n重试失败: {compactError.Detail ?? compactError.Message}");
            }
        }
    }

    public async Task<FreeTextJudgement> JudgeFreeText(ActiveEvent activeEvent, string playerInput, GameStateData state, bool triggerChain)
    {
        if (state.LlmMode != LlmMode.Enabled) throw new LlmGenerationException("llm_disabled", "judgeFreeText 在 LLM 关闭时被调用");
        EnsureConfigured();

        JsonElement payload;
        try { payload = await RequestJsonOrThrowAsync(BuildFreeTextMessages(activeEvent, playerInput, state, triggerChain, compact: false), 15_000, temperature: 0.3, maxTokens: 1000); }
        catch (LlmGenerationException ex) { GD.PrintErr($"[LLM] 自由文本首次裁定失败({ex.Code}), 重试: {ex.Message}"); payload = await RequestJsonOrThrowAsync(BuildFreeTextMessages(activeEvent, playerInput, state, triggerChain, compact: true), 15_000, temperature: 0.08, maxTokens: 900, forceJsonObject: true); }

        return NormalizeFreeTextJudgement(payload, triggerChain);
    }

    public async Task<string?> EnhanceDiaryCopy(DayReport report, GameStateData state)
    {
        if (state.LlmMode != LlmMode.Enabled || !IsConfigured()) return null;
        try
        {
            var payload = await RequestJsonOrThrowAsync(new List<ChatMessage>
            {
                new("system", "你是深海校园广播站，只输出 JSON。请把摘要改写成带黑色幽默的日记，但不要改动事实。格式：{\"diary\":\"...\"}"),
                new("user", JsonSerializer.Serialize(new { day = report.Day, title = report.Title, summary = report.Summary, highlights = report.Highlights })),
            }, 8_000, temperature: 0.3, maxTokens: 700);
            return CoerceTextValue(GetElement(payload, "diary"));
        }
        catch { return null; }
    }

    private bool HasDeepSeekConfig() => !string.IsNullOrWhiteSpace(GetApiKey());

    private void EnsureConfigured()
    {
        if (!IsConfigured()) throw new LlmGenerationException("missing_api_key", "LLM 尚未配置 API Key");
    }

    private static bool IsRetryableDayEventError(LlmGenerationException error) =>
        !new[] { "llm_disabled", "missing_api_key", "http_401", "http_403" }.Contains(error.Code);

    private static string GetEnvironmentValue(string primary, string secondary, string fallback = "")
    {
        LoadEnvFile();
        var pv = System.Environment.GetEnvironmentVariable(primary)?.Trim();
        if (!string.IsNullOrWhiteSpace(pv)) return pv;
        var sv = System.Environment.GetEnvironmentVariable(secondary)?.Trim();
        return !string.IsNullOrWhiteSpace(sv) ? sv : fallback;
    }

    private sealed record ChatMessage(string Role, string Content);
}


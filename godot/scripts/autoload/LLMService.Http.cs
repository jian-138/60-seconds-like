using System.Diagnostics;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace DeepSea.Autoload;

public partial class LLMService
{
    private sealed record RequestAttemptTrace(
        int Attempt,
        int TimeoutMs,
        bool JsonMode,
        string Reason,
        string? Detail,
        long ElapsedMs);

    private static readonly JsonSerializerOptions RequestJsonOptions = new()
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    private async Task<JsonElement> RequestJsonOrThrowAsync(
        List<ChatMessage> messages,
        int timeoutMs,
        double temperature,
        int maxTokens,
        bool forceJsonObject = false)
    {
        var traces = new List<RequestAttemptTrace>();
        LlmGenerationException? lastError = null;
        string? lastRaw = null;

        var stopwatch = Stopwatch.StartNew();
        try
        {
            var raw = await ChatCompletionAsync(messages, timeoutMs, temperature, maxTokens, forceJsonObject);
            stopwatch.Stop();
            lastRaw = raw;

            var parsed = ParseJsonContent(raw);
            if (parsed is not null) return parsed.Value;

            lastError = new LlmGenerationException("json_parse_failed", "LLM returned content that could not be parsed as JSON.", SummarizeText(raw, 260));
            traces.Add(new RequestAttemptTrace(1, timeoutMs, forceJsonObject, lastError.Code, lastError.Detail, stopwatch.ElapsedMilliseconds));
        }
        catch (LlmGenerationException error)
        {
            stopwatch.Stop();
            lastError = error;
            traces.Add(new RequestAttemptTrace(1, timeoutMs, forceJsonObject, error.Code, error.Detail ?? error.Message, stopwatch.ElapsedMilliseconds));

            if (IsResponseFormatUnsupported(error) && forceJsonObject)
            {
                var fallbackStopwatch = Stopwatch.StartNew();
                try
                {
                    var raw = await ChatCompletionAsync(messages, timeoutMs, temperature, maxTokens, forceJsonObject: false);
                    fallbackStopwatch.Stop();
                    lastRaw = raw;
                    var parsed = ParseJsonContent(raw);
                    if (parsed is not null) return parsed.Value;

                    lastError = new LlmGenerationException("json_parse_failed", "LLM returned content that could not be parsed as JSON.", SummarizeText(raw, 260));
                    traces.Add(new RequestAttemptTrace(2, timeoutMs, false, lastError.Code, lastError.Detail, fallbackStopwatch.ElapsedMilliseconds));
                }
                catch (LlmGenerationException fallbackError)
                {
                    fallbackStopwatch.Stop();
                    lastError = fallbackError;
                    traces.Add(new RequestAttemptTrace(2, timeoutMs, false, fallbackError.Code, fallbackError.Detail ?? fallbackError.Message, fallbackStopwatch.ElapsedMilliseconds));
                }
            }
        }

        var detail = BuildTraceSummary(traces, lastError?.Detail ?? SummarizeText(lastRaw, 220));
        throw new LlmGenerationException(lastError?.Code ?? "llm_request_failed", lastError?.Message ?? "LLM request failed.", detail);
    }

    private async Task<string> ChatCompletionAsync(
        List<ChatMessage> messages,
        int timeoutMs,
        double temperature,
        int maxTokens,
        bool forceJsonObject)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, GetChatCompletionsUrl());
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", GetApiKey());
        request.Content = new StringContent(
            JsonSerializer.Serialize(BuildRequestBody(messages, temperature, maxTokens, forceJsonObject), RequestJsonOptions),
            Encoding.UTF8,
            "application/json");

        using var cts = new CancellationTokenSource(timeoutMs);

        HttpResponseMessage response;
        try
        {
            response = await Http.SendAsync(request, cts.Token);
        }
        catch (OperationCanceledException)
        {
            throw new LlmGenerationException("timeout", $"LLM request timed out ({timeoutMs}ms).", $"timeoutMs={timeoutMs}");
        }
        catch (Exception error)
        {
            throw new LlmGenerationException("http_request_failed", "LLM request could not be sent.", error.Message);
        }

        var body = await response.Content.ReadAsStringAsync(cts.Token);
        if (!response.IsSuccessStatusCode)
            throw new LlmGenerationException($"http_{(int)response.StatusCode}", $"LLM HTTP error {(int)response.StatusCode}", SummarizeText(body, 320));

        try
        {
            using var document = JsonDocument.Parse(body);
            var content = document.RootElement.GetProperty("choices")[0].GetProperty("message").GetProperty("content").GetString();
            if (string.IsNullOrWhiteSpace(content)) throw new LlmGenerationException("empty_content", "LLM returned empty content.");
            return content;
        }
        catch (Exception error) when (error is not LlmGenerationException)
        {
            throw new LlmGenerationException("response_shape_invalid", "LLM response shape was not compatible with chat completions.", SummarizeText(body, 320));
        }
    }

    private static object BuildRequestBody(List<ChatMessage> messages, double temperature, int maxTokens, bool forceJsonObject)
    {
        var body = new Dictionary<string, object?>
        {
            ["model"] = Instance?.GetModel() ?? "deepseek-chat",
            ["temperature"] = temperature,
            ["max_tokens"] = maxTokens,
            ["messages"] = messages.Select(m => new { role = m.Role, content = m.Content }).ToList(),
        };
        if (forceJsonObject) body["response_format"] = new { type = "json_object" };
        return body;
    }

    private static bool IsHardFailure(LlmGenerationException error) =>
        error.Code is "missing_api_key" or "llm_disabled" or "http_401" or "http_403";

    private static bool IsResponseFormatUnsupported(LlmGenerationException error) =>
        error.Code is "http_400" or "http_422"
        && (error.Detail?.Contains("response_format", StringComparison.OrdinalIgnoreCase) ?? false);

    private static string BuildTraceSummary(List<RequestAttemptTrace> traces, string? finalDetail)
    {
        var attemptLines = traces.Select(t =>
            $"attempt {t.Attempt}: timeout={t.TimeoutMs}ms jsonMode={t.JsonMode} elapsed={t.ElapsedMs}ms reason={t.Reason} detail={t.Detail}");
        return string.Join("\n", attemptLines.Concat(new[] { $"final: {finalDetail ?? "no extra detail"}" }));
    }
}

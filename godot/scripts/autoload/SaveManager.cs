using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Godot;
using DeepSea.Engine;
using DeepSea.Types;

namespace DeepSea.Autoload;

public partial class SaveManager : Node
{
    public static SaveManager? Instance { get; private set; }

    private const string SavePath = "user://deepsea-save.json";
    private const string BackupPath = "user://deepsea-save.backup.json";
    private const string TempPath = "user://deepsea-save.tmp.json";
    private const string SaveFormat = "deepsea-save";
    private const int CurrentSchemaVersion = 1;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
    };

    public string? LastSaveError { get; private set; }
    public string? LastLoadError { get; private set; }
    public string LastLoadSource { get; private set; } = "none";

    public override void _EnterTree()
    {
        Instance = this;
    }

    public override void _ExitTree()
    {
        if (ReferenceEquals(Instance, this))
        {
            Instance = null;
        }
    }

    public bool SaveGame(GameStateData game)
    {
        LastSaveError = null;

        if (game is null)
        {
            LastSaveError = "无法保存空的游戏状态。";
            return false;
        }

        try
        {
            var snapshot = PrepareSnapshot(GameEngine.CloneState(game));
            var envelope = new SaveEnvelope
            {
                Format = SaveFormat,
                SchemaVersion = CurrentSchemaVersion,
                SaveId = "default",
                SavedAtUnixSeconds = DateTimeOffset.UtcNow.ToUnixTimeSeconds(),
                Game = snapshot,
            };
            envelope.Checksum = ComputeChecksum(envelope);

            var json = JsonSerializer.Serialize(envelope, JsonOptions);
            return CommitJson(json);
        }
        catch (Exception ex)
        {
            LastSaveError = $"序列化存档失败：{ex.Message}";
            GD.PrintErr($"[SaveManager] save failed: {ex}");
            return false;
        }
    }

    public GameStateData? LoadGame()
    {
        LastLoadError = null;
        LastLoadSource = "none";

        var primary = TryReadSave(SavePath, out var state, out var error, out var legacy);
        if (primary && state is not null)
        {
            LastLoadSource = legacy ? "legacy-primary" : "primary";
            if (legacy)
            {
                MigrateLegacySave(state);
            }
            return state;
        }

        var primaryError = error;
        var backup = TryReadSave(BackupPath, out state, out error, out legacy);
        if (backup && state is not null)
        {
            LastLoadSource = legacy ? "legacy-backup" : "backup";
            PromoteBackup();
            if (legacy)
            {
                MigrateLegacySave(state);
            }
            GD.PrintErr($"[SaveManager] primary save rejected; restored {LastLoadSource}.");
            return state;
        }

        LastLoadError = $"主存档不可用：{primaryError ?? "未找到"}；备份存档不可用：{error ?? "未找到"}。";
        GD.PrintErr($"[SaveManager] load failed: {LastLoadError}");
        return null;
    }

    public void ClearSave()
    {
        RemoveIfExists(SavePath);
        RemoveIfExists(BackupPath);
        RemoveIfExists(TempPath);
        LastSaveError = null;
        LastLoadError = null;
        LastLoadSource = "none";
    }

    public bool HasSave() =>
        Godot.FileAccess.FileExists(SavePath) || Godot.FileAccess.FileExists(BackupPath);

    public bool HasValidSave() => LoadGame() is not null;

    public string GetLastLoadSource() => LastLoadSource;

    public string GetLastLoadError() => LastLoadError ?? string.Empty;

    public string GetSavePath()
    {
        return ProjectSettings.GlobalizePath(SavePath);
    }

    private static GameStateData PrepareSnapshot(GameStateData snapshot)
    {
        snapshot.DayContentLoading = false;
        snapshot.DayContentStatus = DayContentStatus.Idle;
        snapshot.DayContentErrorTitle = null;
        snapshot.DayContentErrorMessage = null;
        snapshot.DayContentErrorDetail = null;
        snapshot.Ui.DebugOpen = false;
        snapshot.Ui.SelectedCharacterId = null;
        snapshot.Ui.DiaryEnhanced = null;
        snapshot.Ui.EventEnhanced = null;
        snapshot.Ui.FreeTextJudgement = null;
        snapshot.Ui.ActiveOverlay = OverlayForPhase(snapshot.Phase);
        return snapshot;
    }

    private static GameOverlay OverlayForPhase(GamePhase phase) => phase switch
    {
        GamePhase.Diary => GameOverlay.Diary,
        GamePhase.Supply => GameOverlay.Supply,
        GamePhase.Expedition => GameOverlay.Expedition,
        GamePhase.Event => GameOverlay.Event,
        GamePhase.GameOver => GameOverlay.GameOver,
        GamePhase.TeacherSelect => GameOverlay.TeacherSelect,
        GamePhase.Study => GameOverlay.Study,
        _ => GameOverlay.Diary,
    };

    private bool CommitJson(string json)
    {
        RemoveIfExists(TempPath);

        using (var temp = Godot.FileAccess.Open(TempPath, Godot.FileAccess.ModeFlags.Write))
        {
            if (temp is null)
            {
                LastSaveError = $"无法打开临时存档文件：{TempPath}";
                return false;
            }

            temp.StoreString(json);
            temp.Flush();
        }

        var primaryExists = Godot.FileAccess.FileExists(SavePath);
        var backupExists = Godot.FileAccess.FileExists(BackupPath);

        if (primaryExists)
        {
            if (backupExists && !RemoveIfExists(BackupPath))
            {
                LastSaveError = "无法轮换旧备份存档。";
                RemoveIfExists(TempPath);
                return false;
            }

            var rotateError = DirAccess.RenameAbsolute(
                ProjectSettings.GlobalizePath(SavePath),
                ProjectSettings.GlobalizePath(BackupPath));
            if (rotateError != Error.Ok)
            {
                LastSaveError = $"无法创建存档备份：{rotateError}";
                RemoveIfExists(TempPath);
                return false;
            }
        }

        var replaceError = DirAccess.RenameAbsolute(
            ProjectSettings.GlobalizePath(TempPath),
            ProjectSettings.GlobalizePath(SavePath));
        if (replaceError == Error.Ok)
        {
            return true;
        }

        if (primaryExists && Godot.FileAccess.FileExists(BackupPath))
        {
            DirAccess.RenameAbsolute(
                ProjectSettings.GlobalizePath(BackupPath),
                ProjectSettings.GlobalizePath(SavePath));
        }

        LastSaveError = $"无法提交存档文件：{replaceError}";
        RemoveIfExists(TempPath);
        return false;
    }

    private bool TryReadSave(string path, out GameStateData? state, out string? error, out bool legacy)
    {
        state = null;
        error = null;
        legacy = false;

        if (!Godot.FileAccess.FileExists(path))
        {
            error = "文件不存在";
            return false;
        }

        try
        {
            string json;
            using (var file = Godot.FileAccess.Open(path, Godot.FileAccess.ModeFlags.Read))
            {
                if (file is null)
                {
                    error = "无法打开文件";
                    return false;
                }

                json = file.GetAsText();
            }

            if (string.IsNullOrWhiteSpace(json))
            {
                error = "文件为空";
                return false;
            }

            using var document = JsonDocument.Parse(json);
            var root = document.RootElement;
            if (!root.TryGetProperty("schemaVersion", out _))
            {
                state = JsonSerializer.Deserialize<GameStateData>(json, JsonOptions);
                if (!IsValidState(state))
                {
                    state = null;
                    error = "旧版存档结构无效";
                    return false;
                }

                legacy = true;
                state = NormalizeLoadedState(state!);
                return true;
            }

            var envelope = JsonSerializer.Deserialize<SaveEnvelope>(json, JsonOptions);
            if (envelope is null)
            {
                error = "存档包为空";
                return false;
            }

            if (envelope.Format != SaveFormat)
            {
                error = $"存档格式不匹配：{envelope.Format}";
                return false;
            }

            if (envelope.SchemaVersion > CurrentSchemaVersion)
            {
                error = $"存档版本 {envelope.SchemaVersion} 高于当前版本 {CurrentSchemaVersion}";
                return false;
            }

            var expectedChecksum = ComputeChecksum(envelope);
            if (!string.Equals(expectedChecksum, envelope.Checksum, StringComparison.OrdinalIgnoreCase))
            {
                error = "校验和不匹配，文件可能已损坏";
                return false;
            }

            if (envelope.SchemaVersion < CurrentSchemaVersion)
            {
                envelope = MigrateEnvelope(envelope);
            }

            if (!IsValidState(envelope.Game))
            {
                error = "游戏状态结构无效";
                return false;
            }

            state = NormalizeLoadedState(envelope.Game);
            return true;
        }
        catch (JsonException ex)
        {
            error = $"JSON 解析失败：{ex.Message}";
            return false;
        }
        catch (Exception ex)
        {
            error = $"读取失败：{ex.Message}";
            return false;
        }
    }

    private static GameStateData NormalizeLoadedState(GameStateData state)
    {
        state.Day = Math.Max(1, state.Day);
        state.Resources ??= new GlobalResources();
        state.Characters ??= new List<CharacterState>();
        state.StudyState ??= new StudySystemState();
        state.StudyState.Students ??= new Dictionary<string, StudentStudyState>();
        state.StudyState.ExamHistory ??= new List<ExamResult>();
        state.StudyState.Penalties ??= new List<ExamPenaltyState>();
        foreach (var student in state.StudyState.Students.Values)
        {
            student.ExamHistory ??= new List<ExamResult>();
        }
        state.Inventory ??= new InventoryState();
        state.Inventory.Items ??= new List<InventoryItem>();
        state.Pets ??= new List<PetState>();
        state.Endings ??= new Dictionary<string, int>();
        state.EndingLines ??= new List<EndingLineState>();
        if (state.Expedition is null)
            state.ExpeditionPrepared = false;
        state.Report ??= new DayReport { Day = state.Day };
        state.Report.Highlights ??= new List<string>();
        state.History ??= new List<EventHistory>();
        state.DayEventDebug ??= new DayEventDebug();
        state.Ui ??= new GameUiState();
        state.DayContentLoading = false;
        state.DayContentStatus = DayContentStatus.Idle;
        state.DayContentErrorTitle = null;
        state.DayContentErrorMessage = null;
        state.DayContentErrorDetail = null;
        state.Ui.DebugOpen = false;
        state.Ui.SelectedCharacterId = null;
        state.Ui.DiaryEnhanced = null;
        state.Ui.EventEnhanced = null;
        state.Ui.FreeTextJudgement = null;
        state.Ui.ActiveOverlay = OverlayForPhase(state.Phase);
        if (state.CurrentEvent is not null)
        {
            state.CurrentEvent.Tags ??= new List<string>();
            state.CurrentEvent.Choices ??= new List<EventChoice>();
            foreach (var choice in state.CurrentEvent.Choices)
            {
                choice.ResourceDelta ??= new Dictionary<string, int>();
                choice.CharacterEffects ??= new List<CharacterEffect>();
                choice.InventoryAdd ??= new List<string>();
                choice.InventoryRemove ??= new List<string>();
                choice.PetProgress ??= new Dictionary<string, int>();
                choice.EndingDelta ??= new Dictionary<string, int>();
            }
        }
        return state;
    }

    private static bool IsValidState(GameStateData? state)
    {
        if (state is null) return false;
        if (!Enum.IsDefined(state.Phase)) return false;
        if (!Enum.IsDefined(state.LlmMode)) return false;
        return state.Resources is not null
            && state.Characters is not null
            && state.StudyState is not null
            && state.Inventory is not null
            && state.Inventory.Items is not null
            && state.Pets is not null
            && state.Endings is not null
            && state.EndingLines is not null
            && state.Report is not null
            && state.History is not null
            && state.DayEventDebug is not null
            && state.Ui is not null
            && state.StudyState.Students is not null
            && state.StudyState.ExamHistory is not null
            && state.StudyState.Penalties is not null
            && state.StudyState.Students.Values.All(student => student is not null)
            && (state.CurrentEvent is null
                || (state.CurrentEvent.Tags is not null
                    && state.CurrentEvent.Choices is not null
                    && state.CurrentEvent.Choices.All(choice => choice is not null)));
    }

    private static SaveEnvelope MigrateEnvelope(SaveEnvelope envelope)
    {
        envelope.SchemaVersion = CurrentSchemaVersion;
        return envelope;
    }

    private void MigrateLegacySave(GameStateData state)
    {
        if (!SaveGame(state))
        {
            GD.PrintErr($"[SaveManager] legacy save loaded but migration write failed: {LastSaveError}");
        }
    }

    private void PromoteBackup()
    {
        RemoveIfExists(SavePath);
        var error = DirAccess.RenameAbsolute(
            ProjectSettings.GlobalizePath(BackupPath),
            ProjectSettings.GlobalizePath(SavePath));
        if (error != Error.Ok)
        {
            GD.PrintErr($"[SaveManager] failed to promote backup: {error}");
        }
    }

    private static string ComputeChecksum(SaveEnvelope envelope)
    {
        var existingChecksum = envelope.Checksum;
        envelope.Checksum = string.Empty;
        var unsignedJson = JsonSerializer.Serialize(envelope, JsonOptions);
        envelope.Checksum = existingChecksum;

        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(unsignedJson));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }

    private static bool RemoveIfExists(string path)
    {
        if (!Godot.FileAccess.FileExists(path)) return true;
        return DirAccess.RemoveAbsolute(ProjectSettings.GlobalizePath(path)) == Error.Ok;
    }
}

using Godot;
using DeepSea.Data;
using DeepSea.Engine;
using DeepSea.Types;

namespace DeepSea.Autoload;

public partial class GameState : Node
{
    public static GameState? Instance { get; private set; }

    [Signal] public delegate void StateChangedEventHandler();
    [Signal] public delegate void ScreenChangedEventHandler(string screen);
    [Signal] public delegate void LoadingFailedEventHandler(string title, string message, string detail);
    [Signal] public delegate void PhaseChangedEventHandler(GamePhase phase);
    [Signal] public delegate void ResourcesChangedEventHandler();
    [Signal] public delegate void CharacterSelectedEventHandler(string? id);
    [Signal] public delegate void OverlayOpenedEventHandler(GameOverlay overlay);

    public GameStateData? Game { get; set; }
    public string CurrentScreen { get; private set; } = "cover";
    public string? LoadingReason { get; private set; }
    public string? LoadingErrorTitle { get; private set; }
    public string? LoadingErrorMessage { get; private set; }
    public string? LoadingErrorDetail { get; private set; }
    public ActiveEvent? PendingDayEvent { get; private set; }
    public bool PendingDayEventConsumed { get; private set; }

    public bool HasPendingEvent => Game is not null
        && PendingDayEvent is not null
        && !PendingDayEventConsumed
        && Game.DayEventDebug.LastRequestedDay == Game.Day;

    private LLMService? _llm;
    private SaveManager? _save;
    private string? _lastFreeTextInput;
    private bool _lastFreeTextTriggerChain;

    public override void _Ready()
    {
        _llm = GetNode<LLMService?>("/root/LLMService");
        _save = GetNode<SaveManager?>("/root/SaveManager");
    }

    public override void _Notification(int what)
    {
        if (what == NotificationWMCloseRequest)
        {
            Persist();
        }
    }

    public void SetScreen(string screen)
    {
        CurrentScreen = screen;
        EmitSignal(SignalName.ScreenChanged, screen);
    }

    public void ShowCover()
    {
        Game = GameEngine.CreateInitialGame(LlmMode.Enabled);
        PendingDayEvent = null;
        PendingDayEventConsumed = false;
        SetScreen("cover");
    }

    private void StartLoading(string reason)
    {
        LoadingReason = reason;
        LoadingErrorTitle = null;
        LoadingErrorMessage = null;
        LoadingErrorDetail = null;
        SetScreen("loading");
    }

    private void SetLoadingError(string title, string message, string detail)
    {
        LoadingErrorTitle = title;
        LoadingErrorMessage = message;
        LoadingErrorDetail = detail;
        EmitSignal(SignalName.LoadingFailed, title, message, detail);
    }

    public void OpenOverlay(GameOverlay overlay)
    {
        if (Game is null) return;
        Game = GameEngine.CloneState(Game);
        Game.Ui.ActiveOverlay = overlay;
        if (overlay == GameOverlay.Diary) Game.Ui.HasUnreadDiary = false;
        Persist();
        EmitSignal(SignalName.StateChanged);
        EmitSignal(SignalName.OverlayOpened, (int)overlay);
    }

    public void CloseOverlay()
    {
        if (Game is null) return;
        Game = GameEngine.CloneState(Game);
        Game.Ui.ActiveOverlay = GameOverlay.None;
        Persist();
        EmitSignal(SignalName.StateChanged);
        EmitSignal(SignalName.OverlayOpened, (int)GameOverlay.None);
    }

    public void SelectCharacter(string? id)
    {
        if (Game is null) return;
        Game = GameEngine.CloneState(Game);
        Game.Ui.SelectedCharacterId = id;
        Persist();
        EmitSignal(SignalName.StateChanged);
        EmitSignal(SignalName.CharacterSelected, id ?? "");
    }

    public void ToggleDebug()
    {
        if (Game is null) return;
        Game = GameEngine.CloneState(Game);
        Game.Ui.DebugOpen = !Game.Ui.DebugOpen;
        Persist();
        EmitSignal(SignalName.StateChanged);
    }

    public bool SaveCurrentGame()
    {
        return Persist();
    }

    private bool Persist()
    {
        if (Game is null || _save is null) return false;
        var success = _save.SaveGame(Game);
        if (!success)
        {
            GD.PrintErr($"[GameState] save failed: {_save.LastSaveError}");
        }
        return success;
    }

    // === Debug helpers ===
    public GameStateData AdvanceDay()
    {
        var current = Game ?? GameEngine.CreateInitialGame(LlmMode.Enabled);
        Game = GameEngine.AdvanceDay(current);
        Persist();
        EmitSignal(SignalName.StateChanged);
        return Game;
    }

    public void ApplyScavengeResult(List<string> collectedIds)
    {
        if (Game is null) return;
        foreach (var id in collectedIds)
        {
            var item = Game.Inventory.Items.FirstOrDefault(i => i.Id == id);
            if (item is not null)
            {
                item.Owned = true;
                item.SourceLabel = "搜集获得";
                item.AcquiredDay = Game.Day;
            }
        }
        Persist();
        EmitSignal(SignalName.StateChanged);
    }

    public GameStateData OpenCurrentEvent()
    {
        Game ??= GameEngine.CreateInitialGame(LlmMode.Enabled);
        if (!EnterEventPhase()) return Game!;
        Persist();
        EmitSignal(SignalName.StateChanged);
        return Game;
    }

    public GameStateData ResolveCurrentEventChoice(string? choiceId = null)
    {
        var current = Game ?? GameEngine.CreateInitialGame(LlmMode.Enabled);
        var selectedId = choiceId ?? current.CurrentEvent?.Choices.FirstOrDefault(c => string.IsNullOrWhiteSpace(c.DisabledReason))?.Id;
        if (string.IsNullOrWhiteSpace(selectedId)) return current;
        Game = GameEngine.ResolveEventChoice(current, selectedId);
        Persist();
        EmitSignal(SignalName.StateChanged);
        return Game;
    }

    public override void _EnterTree() { Instance = this; }

    public override void _ExitTree()
    {
        if (ReferenceEquals(Instance, this)) Instance = null;
    }
}



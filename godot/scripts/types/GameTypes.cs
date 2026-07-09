namespace DeepSea.Types;

public enum GamePhase { Diary, Supply, Expedition, Event, GameOver }
public enum GameOverlay { None, Diary, Supply, Expedition, Event, GameOver, Bag }
public enum CharacterLocation { Home, Away, Dead, Mad }
public enum EventCategory { Hygiene, Trade, MapRelated, Pet, Danger, Character, Ending }
public enum InteractionType { None, YesNo, Select, ResourcePick }
public enum InventorySourceType { Initial, Event, Expedition }
public enum LlmMode { Disabled, Enabled }
public enum LoadoutStatus { Pending, Ready, Failed, Disabled }
public enum LlmProvider { DeepSeek, OpenAi, Unknown }

public sealed class GlobalResources
{
    public int Food { get; set; }
    public int Water { get; set; }
    public bool Medkit { get; set; }
}

public sealed class DayReport
{
    public int Day { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Summary { get; set; } = string.Empty;
    public List<string> Highlights { get; set; } = new();
}

public sealed class DayEventDebug
{
    public string Source { get; set; } = "idle";
    public string Status { get; set; } = "idle";
    public string? Reason { get; set; }
    public string? Detail { get; set; }
    public int Attempts { get; set; }
    public int? LastRequestedDay { get; set; }
    public string? EventTitle { get; set; }
    public string? InteractionType { get; set; }
}

public enum DayContentStatus { Idle, Pending, Success, Failed }

public sealed class EndingLineState
{
    public string Key { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Theme { get; set; } = string.Empty;
    public string FinalTitle { get; set; } = string.Empty;
    public string FinalNarrative { get; set; } = string.Empty;
    public bool Fixed { get; set; }
}

public sealed class GameUiState
{
    public GameOverlay ActiveOverlay { get; set; } = GameOverlay.Diary;
    public bool HasUnreadDiary { get; set; } = true;
    public string? SelectedCharacterId { get; set; }
    public bool DebugOpen { get; set; }
    public string? DiaryEnhanced { get; set; }
    public EnhancedEvent? EventEnhanced { get; set; }
    public FreeTextJudgement? FreeTextJudgement { get; set; }
}

public sealed class GameStateData
{
    public int Day { get; set; } = 1;
    public GamePhase Phase { get; set; } = GamePhase.Diary;
    public LlmMode LlmMode { get; set; } = LlmMode.Enabled;
    public bool ItemsGenerated { get; set; }
    public LoadoutStatus LoadoutStatus { get; set; } = LoadoutStatus.Pending;
    public string? LoadoutError { get; set; }
    public GlobalResources Resources { get; set; } = new();
    public List<CharacterState> Characters { get; set; } = new();
    public InventoryState Inventory { get; set; } = new();
    public List<PetState> Pets { get; set; } = new();
    public Dictionary<string, int> Endings { get; set; } = new();
    public List<EndingLineState> EndingLines { get; set; } = new();
    public bool ExpeditionPrepared { get; set; }
    public ExpeditionState? Expedition { get; set; }
    public DayReport Report { get; set; } = new();
    public List<EventHistory> History { get; set; } = new();
    public ActiveEvent? CurrentEvent { get; set; }
    public string? CurrentEnding { get; set; }
    public NarrativeChain? NarrativeChain { get; set; }
    public bool DayContentLoading { get; set; }
    public DayContentStatus DayContentStatus { get; set; } = DayContentStatus.Idle;
    public string? DayContentErrorTitle { get; set; }
    public string? DayContentErrorMessage { get; set; }
    public string? DayContentErrorDetail { get; set; }
    public DayEventDebug DayEventDebug { get; set; } = new();
    public GameUiState Ui { get; set; } = new();
}

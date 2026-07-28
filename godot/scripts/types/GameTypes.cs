namespace DeepSea.Types;

public enum GamePhase { Diary, Supply, Expedition, Event, GameOver, TeacherSelect, Study }
public enum GameOverlay { None, Diary, Supply, Expedition, Event, GameOver, Bag, TeacherSelect, Study }
public enum CharacterLocation { Home, Away, Dead, Mad }
public enum RoleType { Teacher, Student }
public enum TeacherType { Biology, Chinese }
public enum StudyAction { Study, Rest, Explore }
public enum ChineseClassBonus { None, Review, Mood }
public enum RemovalCause { None, Death, Exile, Sacrifice }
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

public sealed class StudyPlan
{
    public Dictionary<string, StudyAction> Actions { get; set; } = new();
    public Dictionary<string, int> Materials { get; set; } = new();
    public string? TutoringStudentId { get; set; }
    public ChineseClassBonus ChineseBonus { get; set; } = ChineseClassBonus.None;
}

public sealed class StudentStudyState
{
    public string CharacterId { get; set; } = string.Empty;
    public int ReviewProgress { get; set; }
    public int Fatigue { get; set; }
    public int Confidence { get; set; }
    public int ClassroomLockedUntilDay { get; set; }
    public StudyAction TodayAction { get; set; } = StudyAction.Study;
    public int TodayMaterials { get; set; }
    public bool TodayRoleBonusTriggered { get; set; }
    public List<ExamResult> ExamHistory { get; set; } = new();
}

public sealed class ExamStudentResult
{
    public string CharacterId { get; set; } = string.Empty;
    public int Score { get; set; }
    public bool Poor { get; set; }
    public bool ClassroomLocked { get; set; }
    public bool WaivedByTeacher { get; set; }
}

public sealed class ExamResult
{
    public int Day { get; set; }
    public bool IsWeekly { get; set; }
    public bool IsJoint { get; set; }
    public int TargetScore { get; set; }
    public int ClassAverage { get; set; }
    public bool ClassPoor { get; set; }
    public bool ExileRequired { get; set; }
    public string Reward { get; set; } = string.Empty;
    public List<ExamStudentResult> Students { get; set; } = new();
}

public sealed class ExamPenaltyState
{
    public string CharacterId { get; set; } = string.Empty;
    public int LockedUntilDay { get; set; }
    public string Reason { get; set; } = string.Empty;
}

public sealed class StudySystemState
{
    public Dictionary<string, StudentStudyState> Students { get; set; } = new();
    public List<ExamResult> ExamHistory { get; set; } = new();
    public List<ExamPenaltyState> Penalties { get; set; } = new();
    public int ConsecutivePoorClassWeeks { get; set; }
    public int LastResolvedDay { get; set; }
    public int ChineseWaiverWeekStartDay { get; set; }
    public bool ChineseWeeklyWaiverUsed { get; set; }
    public string? TodayTutoringStudentId { get; set; }
    public ChineseClassBonus ChineseBonus { get; set; } = ChineseClassBonus.None;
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
    public string? EventVariant { get; set; }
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
    public List<string> PendingSystemHighlights { get; set; } = new();
    public TeacherType? SelectedTeacherType { get; set; }
    public StudySystemState StudyState { get; set; } = new();
    public ExamResult? PendingExamResult { get; set; }
    public bool PendingExileRequired { get; set; }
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

using DeepSea.Data;
using DeepSea.Types;

namespace DeepSea.Engine;

public static partial class GameEngine
{
    internal static GameStateData CloneState(GameStateData state) => new()
    {
        Day = state.Day, Phase = state.Phase, LlmMode = state.LlmMode,
        ItemsGenerated = state.ItemsGenerated, LoadoutStatus = state.LoadoutStatus, LoadoutError = state.LoadoutError,
        Resources = new GlobalResources { Food = state.Resources.Food, Water = state.Resources.Water, Medkit = state.Resources.Medkit },
        Characters = state.Characters.Select(CloneCharacter).ToList(),
        PendingSystemHighlights = new List<string>(state.PendingSystemHighlights),
        SelectedTeacherType = state.SelectedTeacherType,
        StudyState = CloneStudyState(state.StudyState),
        PendingExamResult = CloneExamResult(state.PendingExamResult),
        PendingExileRequired = state.PendingExileRequired,
        Inventory = new InventoryState { Items = state.Inventory.Items.Select(CloneInventoryItem).ToList() },
        Pets = state.Pets.Select(p => new PetState
        {
            Id = p.Id, Name = p.Name, Description = p.Description, Adopted = p.Adopted, Lost = p.Lost, Progress = p.Progress,
        }).ToList(),
        Endings = state.Endings.ToDictionary(e => e.Key, e => e.Value),
        EndingLines = state.EndingLines.Select(CloneEndingLine).ToList(),
        ExpeditionPrepared = state.ExpeditionPrepared,
        Expedition = state.Expedition is null ? null : new ExpeditionState
        {
            Active = state.Expedition.Active, CharacterId = state.Expedition.CharacterId,
            ItemIds = new List<string>(state.Expedition.ItemIds), ReturnDay = state.Expedition.ReturnDay,
            RiskBonus = state.Expedition.RiskBonus, RewardBonus = state.Expedition.RewardBonus,
            ReviewRewardOnReturn = state.Expedition.ReviewRewardOnReturn,
            ItemFindAttempts = state.Expedition.ItemFindAttempts,
            BiologyFieldObservation = state.Expedition.BiologyFieldObservation,
        },
        Report = new DayReport { Day = state.Report.Day, Title = state.Report.Title, Summary = state.Report.Summary, Highlights = new List<string>(state.Report.Highlights) },
        History = state.History.Select(h => new EventHistory
        {
            Day = h.Day, EventId = h.EventId, Category = h.Category, InteractionType = h.InteractionType,
            Title = h.Title, ChoiceId = h.ChoiceId, Result = h.Result, InventoryConsumed = new List<string>(h.InventoryConsumed),
        }).ToList(),
        CurrentEvent = state.CurrentEvent is null ? null : new ActiveEvent
        {
            Id = state.CurrentEvent.Id, Title = state.CurrentEvent.Title, Description = state.CurrentEvent.Description,
            Category = state.CurrentEvent.Category, Variant = state.CurrentEvent.Variant, InteractionType = state.CurrentEvent.InteractionType,
            Tags = new List<string>(state.CurrentEvent.Tags),
            Choices = state.CurrentEvent.Choices.Select(CloneEventChoice).ToList(),
            Chain = CloneChainInfo(state.CurrentEvent.Chain),
        },
        CurrentEnding = state.CurrentEnding,
        NarrativeChain = CloneNarrativeChain(state.NarrativeChain),
        DayContentLoading = state.DayContentLoading,
        DayContentStatus = state.DayContentStatus,
        DayContentErrorTitle = state.DayContentErrorTitle,
        DayContentErrorMessage = state.DayContentErrorMessage,
        DayContentErrorDetail = state.DayContentErrorDetail,
        DayEventDebug = new DayEventDebug
        {
            Source = state.DayEventDebug.Source, Status = state.DayEventDebug.Status,
            Reason = state.DayEventDebug.Reason, Detail = state.DayEventDebug.Detail,
            Attempts = state.DayEventDebug.Attempts, LastRequestedDay = state.DayEventDebug.LastRequestedDay,
            EventTitle = state.DayEventDebug.EventTitle, InteractionType = state.DayEventDebug.InteractionType,
            EventVariant = state.DayEventDebug.EventVariant,
        },
        Ui = new GameUiState
        {
            ActiveOverlay = state.Ui.ActiveOverlay, HasUnreadDiary = state.Ui.HasUnreadDiary,
            SelectedCharacterId = state.Ui.SelectedCharacterId, DebugOpen = state.Ui.DebugOpen,
            DiaryEnhanced = state.Ui.DiaryEnhanced,
            EventEnhanced = CloneEnhancedEvent(state.Ui.EventEnhanced),
            FreeTextJudgement = CloneFreeTextJudgement(state.Ui.FreeTextJudgement),
        },
    };

    private static CharacterState CloneCharacter(CharacterState c) => new()
    {
        Id = c.Id, Name = c.Name, Title = c.Title, Quote = c.Quote, Ability = c.Ability,
        RoleType = c.RoleType, TeacherType = c.TeacherType, RemovalCause = c.RemovalCause,
        Health = c.Health, Hunger = c.Hunger, Thirst = c.Thirst, Mood = c.Mood, Sick = c.Sick,
        IsMutated = c.IsMutated, State = c.State,
    };

    private static StudySystemState CloneStudyState(StudySystemState? s) => s is null ? new StudySystemState() : new StudySystemState
    {
        Students = s.Students.ToDictionary(item => item.Key, item => CloneStudentStudyState(item.Value)),
        ExamHistory = s.ExamHistory.Select(CloneExamResult).Where(e => e is not null).Select(e => e!).ToList(),
        Penalties = s.Penalties.Select(p => new ExamPenaltyState
        {
            CharacterId = p.CharacterId,
            LockedUntilDay = p.LockedUntilDay,
            Reason = p.Reason,
        }).ToList(),
        ConsecutivePoorClassWeeks = s.ConsecutivePoorClassWeeks,
        LastResolvedDay = s.LastResolvedDay,
        ChineseWaiverWeekStartDay = s.ChineseWaiverWeekStartDay,
        ChineseWeeklyWaiverUsed = s.ChineseWeeklyWaiverUsed,
        TodayTutoringStudentId = s.TodayTutoringStudentId,
        ChineseBonus = s.ChineseBonus,
    };

    private static StudentStudyState CloneStudentStudyState(StudentStudyState s) => new()
    {
        CharacterId = s.CharacterId,
        ReviewProgress = s.ReviewProgress,
        Fatigue = s.Fatigue,
        Confidence = s.Confidence,
        ClassroomLockedUntilDay = s.ClassroomLockedUntilDay,
        TodayAction = s.TodayAction,
        TodayMaterials = s.TodayMaterials,
        TodayRoleBonusTriggered = s.TodayRoleBonusTriggered,
        ExamHistory = s.ExamHistory.Select(CloneExamResult).Where(e => e is not null).Select(e => e!).ToList(),
    };

    private static ExamResult? CloneExamResult(ExamResult? e) => e is null ? null : new ExamResult
    {
        Day = e.Day,
        IsWeekly = e.IsWeekly,
        IsJoint = e.IsJoint,
        TargetScore = e.TargetScore,
        ClassAverage = e.ClassAverage,
        ClassPoor = e.ClassPoor,
        ExileRequired = e.ExileRequired,
        Reward = e.Reward,
        Students = e.Students.Select(s => new ExamStudentResult
        {
            CharacterId = s.CharacterId,
            Score = s.Score,
            Poor = s.Poor,
            ClassroomLocked = s.ClassroomLocked,
            WaivedByTeacher = s.WaivedByTeacher,
        }).ToList(),
    };

    private static InventoryItem CloneInventoryItem(InventoryItem i) => new()
    {
        Id = i.Id, Name = i.Name, Owned = i.Owned, Kind = i.Kind,
        SourceType = i.SourceType, SourceLabel = i.SourceLabel, AcquiredDay = i.AcquiredDay,
        Usable = i.Usable, Damaged = i.Damaged, Consumed = i.Consumed,
        Unique = i.Unique, CarriedAway = i.CarriedAway,
    };

    private static EndingLineState CloneEndingLine(EndingLineState e) => new()
    {
        Key = e.Key, Name = e.Name, Theme = e.Theme,
        FinalTitle = e.FinalTitle, FinalNarrative = e.FinalNarrative,
        Fixed = e.Fixed,
    };

    private static EventChoice CloneEventChoice(EventChoice c) => new()
    {
        Id = c.Id, Label = c.Label, Result = c.Result,
        RequiredItem = c.RequiredItem, ConsumesResource = c.ConsumesResource, DisabledReason = c.DisabledReason,
        ResourceDelta = new Dictionary<string, int>(c.ResourceDelta),
        CharacterEffects = c.CharacterEffects.Select(e => new CharacterEffect
        {
            Target = e.Target, CharacterId = e.CharacterId,
            Health = e.Health, Hunger = e.Hunger, Thirst = e.Thirst, Sick = e.Sick, Mood = e.Mood, Mutated = e.Mutated,
        }).ToList(),
        InventoryAdd = new List<string>(c.InventoryAdd), InventoryRemove = new List<string>(c.InventoryRemove),
        PetProgress = new Dictionary<string, int>(c.PetProgress), EndingDelta = new Dictionary<string, int>(c.EndingDelta),
        SacrificePetId = c.SacrificePetId, SacrificeCharacterId = c.SacrificeCharacterId,
        IsChainCorrect = c.IsChainCorrect,
        ExpeditionDelta = c.ExpeditionDelta is null ? null : new ExpeditionDelta
        {
            RiskBonus = c.ExpeditionDelta.RiskBonus, RewardBonus = c.ExpeditionDelta.RewardBonus, ReturnDayDelta = c.ExpeditionDelta.ReturnDayDelta,
        },
    };

    private static ChainInfo? CloneChainInfo(ChainInfo? chain) => chain is null ? null : new ChainInfo
    {
        IsPartOfChain = chain.IsPartOfChain, ArcId = chain.ArcId, ArcTheme = chain.ArcTheme, TotalEventsInArc = chain.TotalEventsInArc,
    };

    private static NarrativeChain? CloneNarrativeChain(NarrativeChain? chain) => chain is null ? null : new NarrativeChain
    {
        Active = chain.Active, ArcId = chain.ArcId, DayStarted = chain.DayStarted,
        Theme = chain.Theme, CurrentDay = chain.CurrentDay, MaxDays = chain.MaxDays,
        EndingKey = chain.EndingKey, TriggeredByFreeText = chain.TriggeredByFreeText, PlayerInput = chain.PlayerInput,
    };

    private static EnhancedEvent? CloneEnhancedEvent(EnhancedEvent? e) => e is null ? null : new EnhancedEvent
    {
        Title = e.Title, Description = e.Description,
        Choices = e.Choices.Select(c => new EnhancedChoice { Label = c.Label, Result = c.Result }).ToList(),
    };

    private static FreeTextJudgement? CloneFreeTextJudgement(FreeTextJudgement? j) => j is null ? null : new FreeTextJudgement
    {
        Passed = j.Passed, Narrative = j.Narrative,
        ResourcePreserved = new ResourcePreservedState { Food = j.ResourcePreserved.Food, Water = j.ResourcePreserved.Water, Medkit = j.ResourcePreserved.Medkit },
        SideEffects = new FreeTextSideEffects
        {
            ResourceDelta = new Dictionary<string, int>(j.SideEffects.ResourceDelta),
            CharacterEffects = j.SideEffects.CharacterEffects.Select(e => new CharacterEffect
            {
                Target = e.Target, CharacterId = e.CharacterId,
                Health = e.Health, Hunger = e.Hunger, Thirst = e.Thirst, Sick = e.Sick, Mood = e.Mood,
            }).ToList(),
        },
        TriggersChain = j.TriggersChain,
        Chain = j.Chain is null ? null : new FreeTextChainInfo { ArcId = j.Chain.ArcId, Theme = j.Chain.Theme, MaxDays = j.Chain.MaxDays },
    };
}

namespace DeepSea.Types;

public sealed class EventChoice
{
    public string Id { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string Result { get; set; } = string.Empty;
    public string? RequiredItem { get; set; }
    public string? ConsumesResource { get; set; }
    public string? DisabledReason { get; set; }
    public bool? IsChainCorrect { get; set; }
    public Dictionary<string, int> ResourceDelta { get; set; } = new();
    public List<CharacterEffect> CharacterEffects { get; set; } = new();
    public List<string> InventoryAdd { get; set; } = new();
    public List<string> InventoryRemove { get; set; } = new();
    public Dictionary<string, int> PetProgress { get; set; } = new();
    public Dictionary<string, int> EndingDelta { get; set; } = new();
    public string? SacrificePetId { get; set; }
    public string? SacrificeCharacterId { get; set; }
    public ExpeditionDelta? ExpeditionDelta { get; set; }
}

public sealed class ActiveEvent
{
    public string Id { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public EventCategory Category { get; set; } = EventCategory.Danger;
    public string? Variant { get; set; }
    public InteractionType InteractionType { get; set; } = InteractionType.Select;
    public List<string> Tags { get; set; } = new();
    public List<EventChoice> Choices { get; set; } = new();
    public ChainInfo? Chain { get; set; }
}

public sealed class EventHistory
{
    public int Day { get; set; }
    public string EventId { get; set; } = string.Empty;
    public EventCategory Category { get; set; } = EventCategory.Danger;
    public InteractionType? InteractionType { get; set; }
    public string Title { get; set; } = string.Empty;
    public string ChoiceId { get; set; } = string.Empty;
    public string Result { get; set; } = string.Empty;
    public List<string> InventoryConsumed { get; set; } = new();
}

public sealed class ChainInfo
{
    public bool IsPartOfChain { get; set; }
    public string? ArcId { get; set; }
    public string? ArcTheme { get; set; }
    public int? TotalEventsInArc { get; set; }
}

public sealed class NarrativeChain
{
    public bool Active { get; set; }
    public string ArcId { get; set; } = string.Empty;
    public int DayStarted { get; set; }
    public string Theme { get; set; } = string.Empty;
    public int CurrentDay { get; set; }
    public int MaxDays { get; set; }
    public string? EndingKey { get; set; }
    public bool TriggeredByFreeText { get; set; }
    public string? PlayerInput { get; set; }
}

public sealed class FreeTextJudgement
{
    public bool Passed { get; set; }
    public string Narrative { get; set; } = string.Empty;
    public ResourcePreservedState ResourcePreserved { get; set; } = new();
    public FreeTextSideEffects SideEffects { get; set; } = new();
    public bool TriggersChain { get; set; }
    public FreeTextChainInfo? Chain { get; set; }
}

public sealed class FreeTextChainInfo
{
    public string ArcId { get; set; } = string.Empty;
    public string Theme { get; set; } = string.Empty;
    public int MaxDays { get; set; }
}

public sealed class EnhancedEvent
{
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public List<EnhancedChoice> Choices { get; set; } = new();
}

public sealed class EnhancedChoice
{
    public string Label { get; set; } = string.Empty;
    public string Result { get; set; } = string.Empty;
}

public sealed class SupplyChoice
{
    public bool Food { get; set; }
    public bool Water { get; set; }
    public bool Medkit { get; set; }
}

public sealed class ExpeditionPlan
{
    public bool Enabled { get; set; }
    public string? CharacterId { get; set; }
    public List<string> ItemIds { get; set; } = new();
    public bool BiologyFieldObservation { get; set; }
}

public sealed class ExpeditionState
{
    public bool Active { get; set; }
    public string CharacterId { get; set; } = string.Empty;
    public List<string> ItemIds { get; set; } = new();
    public int ReturnDay { get; set; }
    public double RiskBonus { get; set; }
    public int RewardBonus { get; set; }
    public int ReviewRewardOnReturn { get; set; }
    public int ItemFindAttempts { get; set; } = 1;
    public bool BiologyFieldObservation { get; set; }
}

public sealed class ExpeditionDelta
{
    public double? RiskBonus { get; set; }
    public int? RewardBonus { get; set; }
    public int? ReturnDayDelta { get; set; }
}

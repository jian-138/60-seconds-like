namespace DeepSea.Types;

public sealed class InventoryItem
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public bool Owned { get; set; }
    public string Kind { get; set; } = "random";
    public InventorySourceType SourceType { get; set; } = InventorySourceType.Initial;
    public string SourceLabel { get; set; } = "初始获得";
    public int? AcquiredDay { get; set; }
    public bool Usable { get; set; } = true;
    public bool Damaged { get; set; }
    public bool Consumed { get; set; }
    public bool Unique { get; set; } = true;
    public bool CarriedAway { get; set; }
}

public sealed class InventoryState
{
    public List<InventoryItem> Items { get; set; } = new();
}

public sealed class PetState
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public bool Adopted { get; set; }
    public bool Lost { get; set; }
    public int Progress { get; set; }
}

public sealed class ResourcePreservedState
{
    public bool Food { get; set; }
    public bool Water { get; set; }
    public bool Medkit { get; set; }
}

public sealed class FreeTextSideEffects
{
    public Dictionary<string, int> ResourceDelta { get; set; } = new();
    public List<CharacterEffect> CharacterEffects { get; set; } = new();
}

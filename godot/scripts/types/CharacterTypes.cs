namespace DeepSea.Types;

public sealed class CharacterState
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Quote { get; set; } = string.Empty;
    public string Ability { get; set; } = string.Empty;
    public int Health { get; set; }
    public int Hunger { get; set; }
    public int Thirst { get; set; }
    public int Mood { get; set; }
    public int Sick { get; set; }
    public CharacterLocation State { get; set; }
}

public sealed class CharacterEffect
{
    public string Target { get; set; } = "all_home";
    public string? CharacterId { get; set; }
    public int? Health { get; set; }
    public int? Hunger { get; set; }
    public int? Thirst { get; set; }
    public int? Sick { get; set; }
    public int? Mood { get; set; }
}

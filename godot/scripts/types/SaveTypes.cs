namespace DeepSea.Types;

public sealed class SaveEnvelope
{
    public string Format { get; set; } = "deepsea-save";
    public int SchemaVersion { get; set; } = 1;
    public string SaveId { get; set; } = "default";
    public long SavedAtUnixSeconds { get; set; }
    public string Checksum { get; set; } = string.Empty;
    public GameStateData Game { get; set; } = new();
}

public sealed class SaveResult
{
    public bool Success { get; init; }
    public string? Error { get; init; }

    public static SaveResult Ok() => new() { Success = true };

    public static SaveResult Failed(string error) => new()
    {
        Success = false,
        Error = error,
    };
}

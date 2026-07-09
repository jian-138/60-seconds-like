using System.Text.Json;
using Godot;
using DeepSea.Types;

namespace DeepSea.Autoload;

public partial class SaveManager : Node
{
    public static SaveManager? Instance { get; private set; }

    private const string SavePath = "user://deepsea-save.json";

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
    };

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

    public void SaveGame(GameStateData game)
    {
        var json = JsonSerializer.Serialize(game, JsonOptions);
        using var file = Godot.FileAccess.Open(SavePath, Godot.FileAccess.ModeFlags.Write);
        file.StoreString(json);
    }

    public GameStateData? LoadGame()
    {
        if (!Godot.FileAccess.FileExists(SavePath))
        {
            return null;
        }

        try
        {
            using var file = Godot.FileAccess.Open(SavePath, Godot.FileAccess.ModeFlags.Read);
            var json = file.GetAsText();
            return JsonSerializer.Deserialize<GameStateData>(json, JsonOptions);
        }
        catch
        {
            return null;
        }
    }

    public void ClearSave()
    {
        if (Godot.FileAccess.FileExists(SavePath))
        {
            DirAccess.RemoveAbsolute(ProjectSettings.GlobalizePath(SavePath));
        }
    }

    public bool HasSave() => Godot.FileAccess.FileExists(SavePath);

    public string GetSavePath()
    {
        return ProjectSettings.GlobalizePath(SavePath);
    }
}

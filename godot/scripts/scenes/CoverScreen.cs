using Godot;
using DeepSea.Autoload;

namespace DeepSea.Scenes;

public partial class CoverScreen : Control
{
    private Button _newGameBtn = null!;
    private Button _loadBtn = null!;
    private Button _resetBtn = null!;

    public override void _Ready()
    {
        _newGameBtn = GetNode<Button>("Panel/VBox/NewGameBtn");
        _loadBtn = GetNode<Button>("Panel/VBox/LoadBtn");
        _resetBtn = GetNode<Button>("Panel/VBox/ResetBtn");

        _newGameBtn.Pressed += OnNewGame;
        _loadBtn.Pressed += OnLoadGame;
        _resetBtn.Pressed += OnReset;
        GetNode<Button>("Panel/VBox/SettingsBtn").Disabled = true;

        var gs = GameState.Instance!;
        gs.ScreenChanged += OnScreenChanged;
        _loadBtn.Disabled = !(SaveManager.Instance?.HasSave() ?? false);
    }

    private void OnNewGame() => GameState.Instance!.StartNewGame();
    private void OnLoadGame() => GameState.Instance!.LoadFromSave();

    private void OnReset()
    {
        SaveManager.Instance?.ClearSave();
        GameState.Instance!.ShowCover();
    }

    private void OnScreenChanged(string screen)
    {
        if (screen == "loading")
            GetTree().CallDeferred("change_scene_to_file", "res://scenes/loading_screen.tscn");
        else if (screen == "main")
            GetTree().CallDeferred("change_scene_to_file", "res://scenes/main_game.tscn");
    }

    public override void _ExitTree()
    {
        if (GameState.Instance is { } gs) gs.ScreenChanged -= OnScreenChanged;
    }
}

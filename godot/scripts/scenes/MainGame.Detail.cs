using Godot;
using DeepSea.Autoload;
using DeepSea.Engine;
using DeepSea.Types;
using DeepSea.UI.Overlays;

namespace DeepSea.Scenes;

public partial class MainGame
{
    private void RefreshDetailPanel()
    {
        var game = GameState.Instance?.Game;
        if (game is null) { _detailPanel.Visible = false; return; }
        var id = game.Ui.SelectedCharacterId;
        if (string.IsNullOrWhiteSpace(id)) { _detailPanel.Visible = false; return; }
        var c = game.Characters.FirstOrDefault(ch => ch.Id == id);
        if (c is null) { _detailPanel.Visible = false; return; }

        _detailPanel.Visible = true;
        _detailName.Text = $"{c.Name} · {c.Title}";
        _detailStats.Text = string.Join("\n", new[]
        {
            $"[b]{c.Quote}[/b]", $"能力：{c.Ability}",
            $"健康 {c.Health}/6  饥饿 {c.Hunger}/6  口渴 {c.Thirst}/6",
            $"疾病 {c.Sick}/6  心态 {c.Mood}/3  {GameEngine.GetMoodText(c.Mood)}",
        });
    }

}


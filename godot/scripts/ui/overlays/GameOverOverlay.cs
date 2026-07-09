using Godot;
using DeepSea.Types;

namespace DeepSea.UI.Overlays;

public static class GameOverOverlay
{
    private const int EndingThreshold = 10;

    public static void Refresh(Control overlay, GameStateData game)
    {
        var vbox = overlay.GetNode<VBoxContainer>("GameOverVBox");
        overlay.GetNode<Label>("GameOverVBox/EndingTitle").Text = game.CurrentEnding ?? "游戏结束";
        overlay.GetNode<Label>("GameOverVBox/EndingSummary").Text = game.Report.Summary;
        overlay.GetNode<Label>("GameOverVBox/EndingStats").Text =
            $"幸存者 {game.Characters.Count(c => c.State != CharacterLocation.Dead)} / 第 {game.Day} 天";

        var existing = vbox.GetNodeOrNull<VBoxContainer>("EndingProgressBox");
        existing?.QueueFree();

        var progressBox = new VBoxContainer { Name = "EndingProgressBox" };
        progressBox.AddChild(new Label
        {
            Text = "结局进度",
            Modulate = new Color(0.7f, 0.9f, 1f),
        });

        foreach (var entry in game.Endings.OrderByDescending(e => e.Value))
        {
            var value = Math.Clamp(entry.Value, 0, EndingThreshold);
            progressBox.AddChild(new Label
            {
                Text = $"{GetEndingName(game, entry.Key)}: {value}/{EndingThreshold}",
            });
        }

        var buttonRow = vbox.GetNode<HBoxContainer>("EndingBtnRow");
        vbox.MoveChild(progressBox, Math.Max(0, buttonRow.GetIndex()));
    }

    private static string GetEndingName(GameStateData game, string key) =>
        game.EndingLines.FirstOrDefault(e => e.Key == key)?.Name
        ?? (key == "petTakeover" ? "宠物占领学校" : key);
}

using Godot;
using DeepSea.Types;

namespace DeepSea.UI.Overlays;

public static class DiaryOverlay
{
    public static void Refresh(Control overlay, GameStateData game)
    {
        overlay.GetNode<Label>("DiaryVBox/DiaryTitle").Text = game.Report.Title;
        overlay.GetNode<Label>("DiaryVBox/DiarySummary").Text = game.Ui.DiaryEnhanced ?? game.Report.Summary;
        var box = overlay.GetNode<VBoxContainer>("DiaryVBox/HighlightsBox");
        foreach (var c in box.GetChildren()) c.QueueFree();
        foreach (var h in game.Report.Highlights) box.AddChild(new Label { Text = h });
    }
}

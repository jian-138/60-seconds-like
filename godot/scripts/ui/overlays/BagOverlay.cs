using Godot;
using DeepSea.Types;

namespace DeepSea.UI.Overlays;

public static class BagOverlay
{
    public static void Refresh(Control overlay, GameStateData game)
    {
        var ownedBox = overlay.GetNode<VBoxContainer>("BagVBox/OwnedBox");
        var missingBox = overlay.GetNode<VBoxContainer>("BagVBox/MissingBox");
        foreach (var child in ownedBox.GetChildren()) child.QueueFree();
        foreach (var child in missingBox.GetChildren()) child.QueueFree();

        var ownedCount = 0;
        var unavailableCount = 0;
        var missingCount = 0;

        ownedBox.AddChild(BuildMutedLabel("已拥有，可使用"));
        missingBox.AddChild(BuildMutedLabel("不可用 / 未发现"));

        foreach (var item in game.Inventory.Items)
        {
            if (item.Owned)
            {
                ownedBox.AddChild(new Label { Text = $"{item.Name} - {item.SourceLabel}" });
                ownedCount++;
                continue;
            }

            if (IsUnavailable(item))
            {
                missingBox.AddChild(new Label { Text = $"[不可用] {item.Name} - {item.SourceLabel}" });
                unavailableCount++;
            }
            else
            {
                missingBox.AddChild(new Label { Text = $"[未发现] {item.Name} - {item.SourceLabel}" });
                missingCount++;
            }
        }

        if (ownedCount == 0) ownedBox.AddChild(BuildMutedLabel("书包里暂时没有可用道具。"));
        missingBox.AddChild(BuildMutedLabel($"不可用 {unavailableCount} / 未发现 {missingCount}"));
    }

    private static Label BuildMutedLabel(string text) => new()
    {
        Text = text,
        Modulate = new Color(0.7f, 0.8f, 0.9f),
    };

    private static bool IsUnavailable(InventoryItem item)
    {
        if (item.AcquiredDay is null) return false;
        var source = item.SourceLabel.ToLowerInvariant();
        return source.Contains("外出")
            || source.Contains("携带")
            || source.Contains("探索")
            || source.Contains("遗失")
            || source.Contains("消耗")
            || source.Contains("已用")
            || source.Contains("carried")
            || source.Contains("lost")
            || source.Contains("used");
    }
}

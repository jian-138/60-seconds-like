using Godot;
using DeepSea.Engine;
using DeepSea.Types;

namespace DeepSea.UI.Overlays;

public static class SupplyOverlay
{
    public static Dictionary<string, SupplyChoice> CollectSelections(Control overlay)
    {
        var result = new Dictionary<string, SupplyChoice>();
        var box = overlay.GetNode<VBoxContainer>("SupplyVBox/SupplyBox");
        foreach (var child in box.GetChildren())
        {
            if (child is not HBoxContainer row) continue;
            var id = (string?)row.GetMeta("charId");
            if (string.IsNullOrWhiteSpace(id)) continue;

            var foodBtn = row.GetNode<Button>("FoodBtn");
            var waterBtn = row.GetNode<Button>("WaterBtn");
            var medkitBtn = row.GetNode<Button>("MedkitBtn");
            result[id] = new SupplyChoice
            {
                Food = foodBtn.ButtonPressed,
                Water = waterBtn.ButtonPressed,
                Medkit = medkitBtn.ButtonPressed,
            };
        }
        return result;
    }

    public static void Refresh(Control overlay, GameStateData game)
    {
        var box = overlay.GetNode<VBoxContainer>("SupplyVBox/SupplyBox");
        foreach (var c in box.GetChildren()) c.QueueFree();

        // Resource inventory header
        var header = new HBoxContainer();
        header.AddChild(new Label
        {
            Text = $"库存：食物 ×{game.Resources.Food}  饮水 ×{game.Resources.Water}  医疗箱 {(game.Resources.Medkit ? "有" : "无")}",
        });
        box.AddChild(header);
        box.AddChild(new HSeparator());

        var homeChars = GameEngine.GetHomeCharacters(game).ToList();
        if (homeChars.Count == 0)
        {
            box.AddChild(new Label { Text = "没有可分配物资的角色。" });
            return;
        }

        foreach (var ch in homeChars)
        {
            var row = new HBoxContainer();
            row.SetMeta("charId", ch.Id);

            // Name + title
            row.AddChild(new Label
            {
                Text = $"{ch.Name}",
                CustomMinimumSize = new Vector2(80, 0),
            });
            row.AddChild(new Label
            {
                Text = $"[{GameEngine.GetCharacterConditionText(ch)}]",
                CustomMinimumSize = new Vector2(120, 0),
            });

            // Food toggle button
            var foodBtn = new Button
            {
                Name = "FoodBtn",
                Text = "食物",
                ToggleMode = true,
                CustomMinimumSize = new Vector2(74, 36),
                TooltipText = "分配 1 份食物",
            };
            foodBtn.Toggled += on => { foodBtn.Text = on ? "食物 ✓" : "食物"; };
            row.AddChild(foodBtn);

            // Water toggle button
            var waterBtn = new Button
            {
                Name = "WaterBtn",
                Text = "饮水",
                ToggleMode = true,
                CustomMinimumSize = new Vector2(78, 36),
                TooltipText = "分配 1 份饮水",
            };
            waterBtn.Toggled += on => { waterBtn.Text = on ? "饮水 ✓" : "饮水"; };
            row.AddChild(waterBtn);

            // Medkit toggle (disabled for mad chars)
            var medkitBtn = new Button
            {
                Name = "MedkitBtn",
                Text = "医疗箱",
                ToggleMode = true,
                Disabled = ch.State == CharacterLocation.Mad,
                CustomMinimumSize = new Vector2(86, 36),
                TooltipText = ch.State == CharacterLocation.Mad ? "精神失控角色无法使用医疗箱" : "分配医疗箱",
            };
            medkitBtn.Toggled += on => { medkitBtn.Text = on ? "医疗箱 ✓" : "医疗箱"; };
            row.AddChild(medkitBtn);

            box.AddChild(row);
        }

        box.AddChild(new HSeparator());
        box.AddChild(new Label
        {
            Text = "勾选要分配的资源，确认后进入探索阶段。",
        });
    }
}

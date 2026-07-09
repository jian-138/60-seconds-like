using Godot;
using DeepSea.Autoload;
using DeepSea.Types;

namespace DeepSea.UI.Overlays;

public static class ExpeditionOverlay
{
    public static void Refresh(Control overlay, GameStateData game)
    {
        var vbox = overlay.GetNode<VBoxContainer>("ExpeditionVBox");
        var info = vbox.GetNode<Label>("ExpeditionInfo");

        // Clear all dynamic children (keep ExpeditionTitle + ExpeditionInfo)
        var toRemove = new List<Node>();
        foreach (var child in vbox.GetChildren())
        {
            if (child.Name.ToString() is "ExpeditionTitle" or "ExpeditionInfo") continue;
            toRemove.Add(child);
        }
        foreach (var c in toRemove) c.QueueFree();

        var expedition = game.Expedition;
        var isLocked = expedition?.Active == true;

        if (isLocked)
        {
            info.Text = $"当前有角色在外探索中，预计第 {expedition!.ReturnDay} 天返回。探索通道暂时关闭。";
            vbox.AddChild(MakeBtnRow(("跳过探索", () => GameState.Instance?.SkipExpedition())));
            return;
        }

        if (!game.ExpeditionPrepared)
        {
            info.Text = "今天是否为明天的外出探索做准备？";
            vbox.AddChild(MakeBtnRow(
                ("是，准备", () => GameState.Instance?.SetExpeditionPreparation(true)),
                ("否，跳过", () => GameState.Instance?.SkipExpedition())));
            return;
        }

        info.Text = "昨天已经准备完毕，今天是否外出探索？";
        vbox.AddChild(MakeBtnRow(
            ("是，出发", () => ShowConfig(overlay, game)),
            ("否，跳过", () => GameState.Instance?.SkipExpedition())));
    }

    private static void ShowConfig(Control overlay, GameStateData game)
    {
        var vbox = overlay.GetNode<VBoxContainer>("ExpeditionVBox");
        var info = vbox.GetNode<Label>("ExpeditionInfo");

        var toRemove = new List<Node>();
        foreach (var child in vbox.GetChildren())
        {
            if (child.Name.ToString() is "ExpeditionTitle" or "ExpeditionInfo") continue;
            toRemove.Add(child);
        }
        foreach (var c in toRemove) c.QueueFree();
        foreach (var c in toRemove) c.QueueFree();

        info.Text = "配置探索队伍";

        string? selectedChar = null;
        var selectedItems = new HashSet<string>();
        Button? confirmBtn = null;

        // Character selection
        vbox.AddChild(new HSeparator());
        vbox.AddChild(new Label { Text = "选择探索者：" });
        var charBox = new HBoxContainer();
        var charBtns = new List<Button>();

        foreach (var ch in game.Characters.Where(c => c.State == CharacterLocation.Home))
        {
            var btn = new Button
            {
                Text = $"{ch.Name}\n({ch.Ability})",
                ToggleMode = true,
                CustomMinimumSize = new Vector2(120, 50),
            };
            btn.Toggled += isOn =>
            {
                if (isOn)
                {
                    selectedChar = ch.Id;
                    foreach (var b in charBtns) { if (b != btn) b.ButtonPressed = false; }
                    if (confirmBtn is not null) confirmBtn.Disabled = false;
                }
            };
            charBtns.Add(btn);
            charBox.AddChild(btn);
        }
        vbox.AddChild(charBox);

        // Item selection (0-2)
        var ownedItems = game.Inventory.Items.Where(i => i.Owned).ToList();
        if (ownedItems.Count > 0)
        {
            vbox.AddChild(new Label { Text = "携带道具（可选 0-2 件）：" });
            var itemBox = new HBoxContainer();
            foreach (var item in ownedItems)
            {
                var cb = new CheckBox { Text = item.Name };
                cb.Toggled += isOn =>
                {
                    if (isOn) selectedItems.Add(item.Id);
                    else selectedItems.Remove(item.Id);
                };
                itemBox.AddChild(cb);
            }
            vbox.AddChild(itemBox);
        }

        // Back + Confirm buttons
        var btnRow = new HBoxContainer();
        btnRow.AddChild(new Button { Text = "返回" });
        btnRow.GetChild<Button>(0).Pressed += () => Refresh(overlay, game);

        confirmBtn = new Button { Text = "确认出发", Disabled = true };
        confirmBtn.Pressed += () =>
        {
            GameState.Instance?.ConfirmExpedition(new ExpeditionPlan
            {
                Enabled = true,
                CharacterId = selectedChar,
                ItemIds = selectedItems.ToList(),
            });
        };
        btnRow.AddChild(confirmBtn);
        vbox.AddChild(btnRow);
    }

    private static HBoxContainer MakeBtnRow(params (string text, Action action)[] buttons)
    {
        var row = new HBoxContainer();
        foreach (var (text, action) in buttons)
        {
            var btn = new Button { Text = text };
            btn.Pressed += action;
            row.AddChild(btn);
        }
        return row;
    }
}

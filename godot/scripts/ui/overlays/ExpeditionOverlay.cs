using Godot;
using DeepSea.Autoload;
using DeepSea.Engine;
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

        if (game.ExpeditionPrepared)
        {
            var preparedName = expedition is null
                ? "探索队"
                : game.Characters.FirstOrDefault(c => c.Id == expedition.CharacterId)?.Name ?? "探索队";
            info.Text = $"{preparedName} 已完成今天的探索准备。事件结束进入第 {game.Day + 1} 天后才会出发。";
            vbox.AddChild(MakeBtnRow(("取消明日探索", () => GameState.Instance?.SkipExpedition())));
            return;
        }

        var explorers = game.Characters.Where(c => GameEngine.CanStudentExploreToday(game, c)).ToList();
        if (explorers.Count == 0)
        {
            info.Text = "今天没有学生在学习阶段选择探索，或可探索学生被禁足。";
            vbox.AddChild(MakeBtnRow(("跳过探索", () => GameState.Instance?.SkipExpedition())));
            return;
        }

        info.Text = "今天准备探索，事件结束后进入明天才会出发。可选择学习阶段标记为 Explore 的学生。";
        vbox.AddChild(MakeBtnRow(
            ("准备明日探索", () => ShowConfig(overlay, game)),
            ("跳过探索", () => GameState.Instance?.SkipExpedition())));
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

        info.Text = "准备明日探索队伍";

        string? selectedChar = null;
        var selectedItems = new HashSet<string>();
        var biologyFieldObservation = false;
        Button? confirmBtn = null;
        CheckBox? biologyCheck = null;

        // Character selection
        vbox.AddChild(new HSeparator());
        vbox.AddChild(new Label { Text = "选择明天的探索者：" });
        var charBox = new HBoxContainer();
        var charBtns = new List<Button>();

        foreach (var ch in game.Characters.Where(c => GameEngine.CanStudentExploreToday(game, c)))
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
                    if (biologyCheck is not null) biologyCheck.Disabled = false;
                    if (confirmBtn is not null) confirmBtn.Disabled = false;
                }
                else if (selectedChar == ch.Id)
                {
                    selectedChar = null;
                    if (biologyCheck is not null)
                    {
                        biologyCheck.ButtonPressed = false;
                        biologyCheck.Disabled = true;
                    }
                    if (confirmBtn is not null) confirmBtn.Disabled = true;
                }
            };
            charBtns.Add(btn);
            charBox.AddChild(btn);
        }
        vbox.AddChild(charBox);

        // Item selection (0-2)
        var ownedItems = game.Inventory.Items.Where(i => i.Owned && i.Usable && !i.Damaged && !i.Consumed && !i.CarriedAway).ToList();
        if (ownedItems.Count > 0)
        {
            vbox.AddChild(new Label { Text = "为明天准备携带道具（可选 0-2 件）：" });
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

        if (game.SelectedTeacherType == TeacherType.Biology)
        {
            biologyCheck = new CheckBox
            {
                Text = "顾迟：生物考察指导（降低风险，归来后增加观察收益）",
                Disabled = true,
            };
            biologyCheck.Toggled += on => biologyFieldObservation = on;
            vbox.AddChild(biologyCheck);
        }

        vbox.AddChild(new Label
        {
            Text = "确认后只完成准备；今天的事件结束后，探索者和道具才会在明天出发。",
            AutowrapMode = TextServer.AutowrapMode.WordSmart,
        });

        // Back + Confirm buttons
        var btnRow = new HBoxContainer();
        btnRow.AddChild(new Button { Text = "返回" });
        btnRow.GetChild<Button>(0).Pressed += () => Refresh(overlay, game);

        confirmBtn = new Button { Text = "确认准备（明天出发）", Disabled = true };
        confirmBtn.Pressed += () =>
        {
            GameState.Instance?.ConfirmExpedition(new ExpeditionPlan
            {
                Enabled = true,
                CharacterId = selectedChar,
                ItemIds = selectedItems.ToList(),
                BiologyFieldObservation = biologyFieldObservation,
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

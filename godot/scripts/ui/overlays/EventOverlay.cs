using Godot;
using DeepSea.Autoload;
using DeepSea.Types;

namespace DeepSea.UI.Overlays;

public static class EventOverlay
{
    public static void Refresh(Control overlay, GameStateData game)
    {
        var evt = game.CurrentEvent;
        var vbox = overlay.GetNode<VBoxContainer>("EventVBox");

        // Update static labels
        overlay.GetNode<Label>("EventVBox/EventCategory").Text = evt?.Category.ToString() ?? "";
        overlay.GetNode<Label>("EventVBox/EventTitle").Text = evt?.Title ?? "";
        overlay.GetNode<Label>("EventVBox/EventDesc").Text = evt?.Description ?? "";

        // Clear dynamic area (ChoicesBox + any free text children after it)
        var choicesBox = overlay.GetNode<VBoxContainer>("EventVBox/ChoicesBox");
        foreach (var c in choicesBox.GetChildren()) c.QueueFree();

        // Remove free text area if exists
        var freeTextArea = vbox.GetNodeOrNull<Control>("FreeTextArea");
        freeTextArea?.QueueFree();

        var judgementDisplay = vbox.GetNodeOrNull<Control>("JudgementDisplay");
        judgementDisplay?.QueueFree();

        if (evt is null) return;

        // Show existing free text judgement if any
        if (game.Ui.FreeTextJudgement is not null)
        {
            ShowJudgementResult(vbox, game, overlay);
            return;
        }

        switch (evt.InteractionType)
        {
            case InteractionType.None:
                ShowNoneInteraction(choicesBox, evt);
                break;
            case InteractionType.ResourcePick:
                ShowResourcePickInteraction(vbox, choicesBox, evt, game);
                break;
            default:
                ShowChoiceButtons(choicesBox, evt);
                break;
        }
    }

    public static void RefreshWaiting(Control overlay, GameStateData game)
    {
        var vbox = overlay.GetNode<VBoxContainer>("EventVBox");
        overlay.GetNode<Label>("EventVBox/EventCategory").Text = "事件";
        overlay.GetNode<Label>("EventVBox/EventTitle").Text = game.DayContentStatus == DayContentStatus.Failed
            ? "今日事件生成失败"
            : "今日事件生成中";
        overlay.GetNode<Label>("EventVBox/EventDesc").Text = game.DayContentStatus == DayContentStatus.Failed
            ? game.DayContentErrorMessage ?? "大模型暂时没有返回可用事件。"
            : "深海广播还在把今天的坏消息压缩成 JSON。你可以稍后再试。";

        var choicesBox = overlay.GetNode<VBoxContainer>("EventVBox/ChoicesBox");
        foreach (var c in choicesBox.GetChildren()) c.QueueFree();

        vbox.GetNodeOrNull<Control>("FreeTextArea")?.QueueFree();
        vbox.GetNodeOrNull<Control>("JudgementDisplay")?.QueueFree();

        var retryBtn = new Button
        {
            Text = game.DayContentStatus == DayContentStatus.Failed ? "重试生成今日事件" : "刷新事件状态",
            CustomMinimumSize = new Vector2(0, 40),
        };
        retryBtn.Pressed += () =>
        {
            if (game.DayContentStatus == DayContentStatus.Failed)
                GameState.Instance?.RetryDayEventPrefetch();
            else
                GameState.Instance?.OpenCurrentEvent();
        };
        choicesBox.AddChild(retryBtn);
    }

    private static void ShowNoneInteraction(VBoxContainer choicesBox, ActiveEvent evt)
    {
        var choice = evt.Choices.FirstOrDefault();
        if (choice is null) return;
        var btn = new Button
        {
            Text = string.IsNullOrWhiteSpace(choice.Label) ? "继续" : choice.Label,
            CustomMinimumSize = new Vector2(0, 40),
        };
        var id = choice.Id;
        btn.Pressed += () => GameState.Instance?.ResolveEvent(id);
        choicesBox.AddChild(btn);
    }

    private static void ShowChoiceButtons(VBoxContainer choicesBox, ActiveEvent evt)
    {
        for (var i = 0; i < evt.Choices.Count; i++)
        {
            var choice = evt.Choices[i];
            var label = evt.InteractionType == InteractionType.YesNo
                ? (i == 0 ? "是" : "否")
                : choice.Label;
            var btn = new Button
            {
                Text = choice.DisabledReason is not null
                    ? $"{label} ({choice.DisabledReason})" : label,
                Disabled = choice.DisabledReason is not null,
                CustomMinimumSize = new Vector2(0, 40),
            };
            var id = choice.Id;
            btn.Pressed += () => GameState.Instance?.ResolveEvent(id);
            choicesBox.AddChild(btn);
        }
    }

    private static void ShowResourcePickInteraction(VBoxContainer vbox, VBoxContainer choicesBox, ActiveEvent evt, GameStateData game)
    {
        // Quick resource buttons
        var resourceRow = new HBoxContainer();
        resourceRow.AddChild(new Label { Text = "资源方案：" });

        var foodBtn = new Button
        {
            Text = "消耗 1 份食物",
            Disabled = game.Resources.Food < 1,
            CustomMinimumSize = new Vector2(132, 40),
        };
        foodBtn.Pressed += () => GameState.Instance?.ResolveEvent(
            evt.Choices.FirstOrDefault(c => c.ConsumesResource == "food")?.Id ?? evt.Choices.First().Id);
        resourceRow.AddChild(foodBtn);

        var waterBtn = new Button
        {
            Text = "消耗 1 份饮水",
            Disabled = game.Resources.Water < 1,
            CustomMinimumSize = new Vector2(132, 40),
        };
        waterBtn.Pressed += () => GameState.Instance?.ResolveEvent(
            evt.Choices.FirstOrDefault(c => c.ConsumesResource == "water")?.Id ?? evt.Choices.First().Id);
        resourceRow.AddChild(waterBtn);

        if (game.Resources.Medkit)
        {
            var medkitBtn = new Button
            {
                Text = "消耗医疗箱",
                CustomMinimumSize = new Vector2(132, 40),
            };
            medkitBtn.Pressed += () => GameState.Instance?.ResolveEvent(
                evt.Choices.FirstOrDefault(c => c.ConsumesResource == "medkit")?.Id ?? evt.Choices.First().Id);
            resourceRow.AddChild(medkitBtn);
        }

        choicesBox.AddChild(resourceRow);

        // Also show standard choices
        ShowChoiceButtons(choicesBox, evt);

        // Free text area
        choicesBox.AddChild(new HSeparator());

        var ftArea = new VBoxContainer { Name = "FreeTextArea" };
        ftArea.AddChild(new Label { Text = "或者，写下你的方案（最多 50 字）：" });

        var textEdit = new TextEdit
        {
            CustomMinimumSize = new Vector2(0, 80),
            PlaceholderText = "描述你的解决方法...",
        };
        ftArea.AddChild(textEdit);

        var submitBtn = new Button { Text = "提交方案" };
        var loadingLabel = new Label
        {
            Text = "深海广播正在评估你的方案...",
            Visible = false,
        };
        ftArea.AddChild(submitBtn);
        ftArea.AddChild(loadingLabel);

        submitBtn.Pressed += () =>
        {
            var text = textEdit.Text.Trim();
            if (text.Length == 0) return;
            if (text.Length > 50) text = text[..50];
            submitBtn.Disabled = true;
            textEdit.Editable = false;
            loadingLabel.Visible = true;
            GameState.Instance?.SubmitFreeText(text);
        };

        vbox.AddChild(ftArea);
    }

    private static void ShowJudgementResult(VBoxContainer vbox, GameStateData game, Control overlay)
    {
        var j = game.Ui.FreeTextJudgement!;
        var display = new VBoxContainer { Name = "JudgementDisplay" };
        display.AddChild(new HSeparator());

        var resultLabel = new Label
        {
            Text = j.Passed ? "✓ 方案通过" : "✗ 方案未通过",
        };
        resultLabel.AddThemeColorOverride("font_color", j.Passed ? new Color(0.3f, 0.9f, 0.5f) : new Color(0.9f, 0.3f, 0.3f));
        display.AddChild(resultLabel);

        display.AddChild(new Label
        {
            Text = j.Narrative ?? "",
            AutowrapMode = TextServer.AutowrapMode.WordSmart,
        });

        // Resource preservation
        var rpLabel = new Label
        {
            Text = $"资源保留：食物 {(j.ResourcePreserved.Food ? "✓" : "✗")}  饮水 {(j.ResourcePreserved.Water ? "✓" : "✗")}  医疗箱 {(j.ResourcePreserved.Medkit ? "✓" : "✗")}",
        };
        display.AddChild(rpLabel);

        if (j.TriggersChain)
            display.AddChild(new Label { Text = "这个选择引发了连锁反应..." });

        var confirmBtn = new Button { Text = "确认" };
        confirmBtn.Pressed += () => GameState.Instance?.ConfirmFreeTextJudgement(j.Narrative ?? "继续");
        display.AddChild(confirmBtn);

        vbox.AddChild(display);
    }
}

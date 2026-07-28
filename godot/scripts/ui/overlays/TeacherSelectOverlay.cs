using Godot;
using DeepSea.Autoload;
using DeepSea.Types;

namespace DeepSea.UI.Overlays;

public static class TeacherSelectOverlay
{
    public static void Refresh(Control overlay, GameStateData game)
    {
        var vbox = overlay.GetNode<VBoxContainer>("TeacherSelectVBox");
        foreach (var child in vbox.GetChildren()) child.QueueFree();

        vbox.AddChild(new Label
        {
            Text = "选择本局老师",
            ThemeTypeVariation = "HeaderSmall",
            CustomMinimumSize = new Vector2(0, 36),
        });

        vbox.AddChild(new Label
        {
            Text = "选择一位老师带班。老师会改变学习资源和对应任务的处理方式。",
            AutowrapMode = TextServer.AutowrapMode.WordSmart,
            CustomMinimumSize = new Vector2(0, 60),
        });

        var bioBtn = new Button
        {
            Text = "顾迟｜生物老师兼班主任\n生物任务：提高生物、水源和食物事件的判断成功率",
            CustomMinimumSize = new Vector2(0, 64),
        };
        bioBtn.Pressed += () => GameState.Instance?.SelectTeacher((int)TeacherType.Biology);
        vbox.AddChild(bioBtn);

        var chineseBtn = new Button
        {
            Text = "韩知微｜语文老师\n语文任务：提高文字、广播和记录事件的线索识别率",
            CustomMinimumSize = new Vector2(0, 64),
        };
        chineseBtn.Pressed += () => GameState.Instance?.SelectTeacher((int)TeacherType.Chinese);
        vbox.AddChild(chineseBtn);

        if (game.SelectedTeacherType is not null)
        {
            vbox.AddChild(new Label
            {
                Text = $"已选择：{(game.SelectedTeacherType == TeacherType.Biology ? "顾迟" : "韩知微")}",
                AutowrapMode = TextServer.AutowrapMode.WordSmart,
            });
        }
    }
}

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
        var roleLine = c.RoleType == RoleType.Teacher
            ? $"身份：老师 / {c.TeacherType?.ToString() ?? "未选择"}"
            : "身份：学生";
        var studyLines = new List<string>();
        if (c.RoleType == RoleType.Student && game.StudyState.Students.TryGetValue(c.Id, out var study))
        {
            studyLines.Add($"复习 {study.ReviewProgress}/100  疲劳 {study.Fatigue}/10  信心 {study.Confidence}/5");
            if (study.ClassroomLockedUntilDay >= game.Day)
                studyLines.Add($"考试惩罚：禁探索至第 {study.ClassroomLockedUntilDay} 天");
        }
        if (c.State == CharacterLocation.Dead && c.RemovalCause != RemovalCause.None)
            studyLines.Add($"移除原因：{c.RemovalCause switch
            {
                RemovalCause.Exile => "放逐",
                RemovalCause.Sacrifice => "为解决海怪危机牺牲",
                _ => "死亡",
            }}");

        _detailStats.Text = string.Join("\n", new[]
        {
            $"[b]{c.Quote}[/b]", roleLine, $"能力：{c.Ability}",
            $"健康 {c.Health}/6  饥饿 {c.Hunger}/6  口渴 {c.Thirst}/6",
            $"疾病 {c.Sick}/6  心态 {c.Mood}/3  {GameEngine.GetMoodText(c.Mood)}",
        }.Concat(studyLines));
    }

}


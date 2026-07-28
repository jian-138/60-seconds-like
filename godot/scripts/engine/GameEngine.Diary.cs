using DeepSea.Data;
using DeepSea.Types;

namespace DeepSea.Engine;

public static partial class GameEngine
{
    public static GameStateData BuildDiaryReport(GameStateData state, EventHistory? previousHistory = null)
    {
        var next = CloneState(state);
        EnsureStudyState(next);
        var highlights = new List<string>(next.PendingSystemHighlights);
        next.PendingSystemHighlights.Clear();
        var summary = previousHistory?.Result ?? "窗外还是永恒黑海，广播还是按时响起。至少今天你们还在名单上。";

        if (ShouldApplyMetabolism(next.Day))
        {
            foreach (var character in next.Characters)
            {
                if (character.State == CharacterLocation.Dead) continue;
                character.Hunger -= 1;
                character.Thirst -= 1;
                NormalizeCharacter(character);
            }

            highlights.Add("今日基础代谢结算：所有存活角色饥饿和口渴各下降 1。");
        }

        if (previousHistory is not null) highlights.Add($"昨日事件：{previousHistory.Title}");

        if (next.PendingExamResult is not null)
        {
            var exam = next.PendingExamResult;
            var examType = exam.IsJoint ? "联考" : "周考";
            highlights.Add($"学习系统：第 {exam.Day} 天{examType}班级均分 {exam.ClassAverage}，目标 {exam.TargetScore}。");
            if (!string.IsNullOrWhiteSpace(exam.Reward)) highlights.Add(exam.Reward);
            if (exam.ExileRequired) highlights.Add("连续两周班级均分过差，必须放逐 1 名学生后才能继续。");
        }

        foreach (var line in BuildStudySummaryLines(next).Take(6))
            highlights.Add(line);

        foreach (var character in next.Characters)
        {
            if (character.State == CharacterLocation.Dead)
                highlights.Add($"{character.Name} 已无法继续坚持。");
            else if (character.Sick >= 4)
                highlights.Add($"{character.Name} 的病情正在明显恶化。");
            else if (character.State == CharacterLocation.Mad)
                highlights.Add($"{character.Name} 目前只剩本能反应。");
        }

        next = ResolveExpedition(next, highlights);
        next = StartPreparedExpedition(next, highlights);
        var aliveCount = next.Characters.Count(c => c.State != CharacterLocation.Dead);
        if (aliveCount == 0)
        {
            next.Phase = GamePhase.GameOver;
            next.CurrentEnding = "全员死亡";
            next.Report = new DayReport
            {
                Day = next.Day,
                Title = $"第 {next.Day} 天：广播终于安静了",
                Summary = "最后一盏灯灭了，海景第一高中正式成为真正的海景。",
                Highlights = highlights,
            };
            next.Ui.ActiveOverlay = GameOverlay.GameOver;
            next.Ui.HasUnreadDiary = false;
            next.Ui.DiaryEnhanced = null;
            next.Ui.EventEnhanced = null;
            return next;
        }

        next.Phase = GamePhase.Diary;
        next.Report = new DayReport
        {
            Day = next.Day,
            Title = $"第 {next.Day} 天：又撑过了一轮",
            Summary = summary,
            Highlights = highlights,
        };
        next.Ui.ActiveOverlay = GameOverlay.Diary;
        next.Ui.HasUnreadDiary = true;
        next.Ui.DiaryEnhanced = null;
        next.Ui.EventEnhanced = null;
        next.CurrentEvent = null;
        next.CurrentEnding = null;
        return next;
    }

    public static GameStateData AdvanceDay(GameStateData state)
    {
        var next = CloneState(state);
        next.Day += 1;
        next.CurrentEvent = null;
        return BuildDiaryReport(next, state.History.LastOrDefault());
    }

    private static bool ShouldApplyMetabolism(int day) =>
        GameBalance.MetabolismIntervalDays <= 1 || day % GameBalance.MetabolismIntervalDays == 0;
}

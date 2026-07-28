using DeepSea.Data;
using DeepSea.Types;

namespace DeepSea.Engine;

public static partial class GameEngine
{
    private const int MaxReviewProgress = 100;
    private const int MaxStudyFatigue = 10;
    private const int MaxConfidence = 5;

    public static GameStateData SelectTeacher(GameStateData state, TeacherType teacherType)
    {
        var next = CloneState(state);
        next.SelectedTeacherType = teacherType;
        next.Characters = BootstrapData.CreateCharactersForTeacher(teacherType);
        next.StudyState = BuildInitialStudyState(next);
        next.PendingExamResult = null;
        next.PendingExileRequired = false;
        next.Phase = GamePhase.Diary;
        next.Ui.ActiveOverlay = GameOverlay.Diary;
        next.Ui.HasUnreadDiary = true;
        next.Ui.SelectedCharacterId = null;
        next.Report = new DayReport
        {
            Day = next.Day,
            Title = "第 1 天：班级名单暂时成立",
            Summary = teacherType == TeacherType.Biology
                ? "顾迟接手了班级。生物任务更可靠，但每天可用的复习资料更紧。"
                : "韩知微接手了班级。语文任务更容易辨认线索，校内学习也更稳定。",
            Highlights = new List<string>
            {
                "本局启用 1 名老师 + 4 名学生。",
                "沈遥、马腾、林小渔和周默已加入班级，各自拥有一项明确任务。",
                $"今日学习流程：日记 -> 物资 -> 学习 -> 探索 -> 事件。",
            },
        };
        return next;
    }

    public static GameStateData ApplyStudyPlan(GameStateData state, StudyPlan plan)
    {
        var next = CloneState(state);
        EnsureStudyState(next);
        next.PendingExamResult = null;
        if (next.SelectedTeacherType is null || next.PendingExileRequired)
            return next;

        ResetChineseWaiverIfNeeded(next);

        var materialsRemaining = GetDailyStudyMaterials(next);
        var activeStudents = GetStudyEligibleStudents(next).ToList();
        var tutoringUsed = false;

        next.StudyState.TodayTutoringStudentId = null;
        next.StudyState.ChineseBonus = ChineseClassBonus.None;
        foreach (var study in next.StudyState.Students.Values)
            study.TodayRoleBonusTriggered = false;

        foreach (var character in activeStudents)
        {
            var study = next.StudyState.Students[character.Id];
            var action = plan.Actions.TryGetValue(character.Id, out var requestedAction)
                ? requestedAction
                : StudyAction.Study;

            if (action == StudyAction.Explore && !CanStudentExploreToday(next, character, requireTodayAction: false))
                action = StudyAction.Study;

            var materialPoints = plan.Materials.TryGetValue(character.Id, out var requestedMaterials)
                ? Math.Max(0, requestedMaterials)
                : 0;
            materialPoints = Math.Min(materialPoints, GameBalance.StudyMaxMaterialsPerStudent);
            materialPoints = Math.Min(materialPoints, materialsRemaining);
            if (action == StudyAction.Rest) materialPoints = 0;
            materialsRemaining -= materialPoints;

            study.TodayAction = action;
            study.TodayMaterials = materialPoints;

            switch (action)
            {
                case StudyAction.Study:
                {
                    var reviewGain = GameBalance.StudyBaseReview
                        + materialPoints * GameBalance.StudyMaterialReview;
                    if (character.Id == BootstrapData.ShenYaoId &&
                        Random.Shared.NextDouble() < GameBalance.ShenYaoStudyBonusChance)
                    {
                        reviewGain += GameBalance.ShenYaoStudyBonusProgress;
                        study.TodayRoleBonusTriggered = true;
                    }
                    study.ReviewProgress = ClampReview(study.ReviewProgress + reviewGain);
                    study.Fatigue = ClampFatigue(study.Fatigue + GameBalance.StudyFatigueGain);
                    break;
                }
                case StudyAction.Rest:
                    study.Fatigue = ClampFatigue(study.Fatigue - GameBalance.StudyRestFatigueRecovery);
                    character.Mood = ClampMood(character.Mood + GameBalance.StudyRestMoodGain);
                    break;
                case StudyAction.Explore:
                    study.ReviewProgress = ClampReview(study.ReviewProgress
                        + materialPoints * GameBalance.StudyExploreMaterialReview);
                    break;
            }
        }

        if (!string.IsNullOrWhiteSpace(plan.TutoringStudentId))
        {
            var target = activeStudents.FirstOrDefault(c => c.Id == plan.TutoringStudentId);
            if (target is not null && next.StudyState.Students.TryGetValue(target.Id, out var study))
            {
                study.ReviewProgress = ClampReview(study.ReviewProgress + GameBalance.StudyTutoringReview);
                study.Confidence = ClampConfidence(study.Confidence + GameBalance.StudyTutoringConfidence);
                study.Fatigue = ClampFatigue(study.Fatigue + GameBalance.StudyTutoringFatigue);
                next.StudyState.TodayTutoringStudentId = target.Id;
                tutoringUsed = true;
            }
        }

        if (!tutoringUsed) next.StudyState.TodayTutoringStudentId = null;

        ApplyTeacherStudyBonus(next, plan, activeStudents);

        next.StudyState.LastResolvedDay = next.Day;
        var exam = ResolveExamIfNeeded(next);
        if (exam is not null)
            next.PendingExamResult = exam;

        next.Characters.ForEach(NormalizeCharacter);
        return next;
    }

    public static GameStateData ApplyExile(GameStateData state, string studentId)
    {
        var next = CloneState(state);
        if (!next.PendingExileRequired) return next;

        var student = next.Characters.FirstOrDefault(c =>
            c.Id == studentId &&
            c.RoleType == RoleType.Student &&
            c.State != CharacterLocation.Dead);
        if (student is null) return next;

        student.State = CharacterLocation.Dead;
        student.Health = 0;
        student.Mood = 0;
        student.RemovalCause = RemovalCause.Exile;
        next.PendingExileRequired = false;

        if (next.Report.Highlights.All(h => !h.Contains(student.Name)))
            next.Report.Highlights.Add($"{student.Name} 被放逐离开学校；规则上等同死亡，不再参与学习、探索、事件或资源分配。");

        if (next.Characters.All(c => c.State == CharacterLocation.Dead))
            return BuildAllDeadGameOver(next);

        next.Phase = GamePhase.Expedition;
        next.Ui.ActiveOverlay = GameOverlay.Expedition;
        next.Ui.SelectedCharacterId = null;
        return next;
    }

    public static int GetDailyStudyMaterials(GameStateData state) => state.SelectedTeacherType switch
    {
        TeacherType.Biology => GameBalance.StudyDailyMaterialsBiology,
        TeacherType.Chinese => GameBalance.StudyDailyMaterialsChinese,
        _ => GameBalance.StudyDailyMaterialsDefault,
    };

    public static int GetExamTargetForDay(int day)
    {
        if (day <= 7) return GameBalance.StudyExamTargetDay7;
        if (day <= 14) return GameBalance.StudyExamTargetDay14;
        return GameBalance.StudyExamTargetDay21Plus;
    }

    public static bool CanStudentExploreToday(GameStateData state, CharacterState student, bool requireTodayAction = true)
    {
        if (student.RoleType != RoleType.Student || student.State != CharacterLocation.Home)
            return false;
        if (!state.StudyState.Students.TryGetValue(student.Id, out var study))
            return false;
        if (study.ClassroomLockedUntilDay >= state.Day)
            return false;
        return !requireTodayAction || study.TodayAction == StudyAction.Explore;
    }

    public static IEnumerable<string> BuildStudySummaryLines(GameStateData state)
    {
        if (state.SelectedTeacherType is null) yield break;
        yield return $"授课教师：{(state.SelectedTeacherType == TeacherType.Biology ? "顾迟" : "韩知微")}；今日资料点：{GetDailyStudyMaterials(state)}";
        foreach (var character in state.Characters.Where(c => c.RoleType == RoleType.Student))
        {
            if (!state.StudyState.Students.TryGetValue(character.Id, out var study)) continue;
            var lockText = study.ClassroomLockedUntilDay >= state.Day ? $"，禁探索至第 {study.ClassroomLockedUntilDay} 天" : "";
            var roleBonusText = study.TodayRoleBonusTriggered ? "，角色加成已触发" : "";
            yield return $"{character.Name}：复习 {study.ReviewProgress}/100，疲劳 {study.Fatigue}/10，信心 {study.Confidence}/5，今日 {study.TodayAction}{lockText}{roleBonusText}";
        }
    }

    private static StudySystemState BuildInitialStudyState(GameStateData state)
    {
        var study = new StudySystemState();
        foreach (var student in state.Characters.Where(c => c.RoleType == RoleType.Student))
        {
            study.Students[student.Id] = new StudentStudyState
            {
                CharacterId = student.Id,
                ReviewProgress = 0,
                Fatigue = 0,
                Confidence = 0,
                ClassroomLockedUntilDay = 0,
                TodayAction = StudyAction.Study,
                TodayMaterials = 0,
            };
        }
        return study;
    }

    private static void EnsureStudyState(GameStateData state)
    {
        state.StudyState ??= new StudySystemState();
        foreach (var student in state.Characters.Where(c => c.RoleType == RoleType.Student))
        {
            if (!state.StudyState.Students.ContainsKey(student.Id))
                state.StudyState.Students[student.Id] = new StudentStudyState { CharacterId = student.Id };
        }
    }

    private static IEnumerable<CharacterState> GetStudyEligibleStudents(GameStateData state) =>
        state.Characters.Where(c =>
            c.RoleType == RoleType.Student &&
            c.State != CharacterLocation.Dead &&
            c.State != CharacterLocation.Away);

    private static void ApplyTeacherStudyBonus(GameStateData next, StudyPlan plan, List<CharacterState> activeStudents)
    {
        if (next.SelectedTeacherType != TeacherType.Chinese)
            return;

        var bonus = plan.ChineseBonus == ChineseClassBonus.None ? ChineseClassBonus.Review : plan.ChineseBonus;
        next.StudyState.ChineseBonus = bonus;
        foreach (var student in activeStudents)
        {
            if (bonus == ChineseClassBonus.Review && next.StudyState.Students.TryGetValue(student.Id, out var study))
                study.ReviewProgress = ClampReview(study.ReviewProgress + GameBalance.StudyChineseClassReview);
            else if (bonus == ChineseClassBonus.Mood)
                student.Mood = ClampMood(student.Mood + GameBalance.StudyChineseClassMood);
        }
    }

    private static ExamResult? ResolveExamIfNeeded(GameStateData next)
    {
        if (next.Day % GameBalance.StudyExamIntervalDays != 0) return null;

        var target = GetExamTargetForDay(next.Day);
        var isJoint = next.Day % GameBalance.StudyJointExamIntervalDays == 0;
        var students = next.Characters
            .Where(c => c.RoleType == RoleType.Student && c.State != CharacterLocation.Dead)
            .ToList();

        if (students.Count == 0) return null;

        var results = new List<ExamStudentResult>();
        foreach (var character in students)
        {
            if (!next.StudyState.Students.TryGetValue(character.Id, out var study))
                continue;

            var score = CalculateExamScore(next, character, study);
            var poor = score < target - GameBalance.StudyPoorScoreBelowTargetBy;
            var waived = false;
            var locked = false;

            if (poor)
            {
                waived = TryUseChineseExamWaiver(next, score);
                if (!waived)
                {
                    locked = true;
                    study.ClassroomLockedUntilDay = Math.Max(
                        study.ClassroomLockedUntilDay,
                        next.Day + GameBalance.StudyClassroomLockDays);
                    next.StudyState.Penalties.Add(new ExamPenaltyState
                    {
                        CharacterId = character.Id,
                        LockedUntilDay = study.ClassroomLockedUntilDay,
                        Reason = $"第 {next.Day} 天周考过差",
                    });
                }
            }

            results.Add(new ExamStudentResult
            {
                CharacterId = character.Id,
                Score = score,
                Poor = poor,
                ClassroomLocked = locked,
                WaivedByTeacher = waived,
            });
        }

        if (results.Count == 0) return null;

        var classAverage = (int)Math.Round(results.Average(r => r.Score));
        var classPoor = classAverage < target - GameBalance.StudyClassPoorBelowTargetBy;
        next.StudyState.ConsecutivePoorClassWeeks = classPoor
            ? next.StudyState.ConsecutivePoorClassWeeks + 1
            : 0;

        var exam = new ExamResult
        {
            Day = next.Day,
            IsWeekly = true,
            IsJoint = isJoint,
            TargetScore = target,
            ClassAverage = classAverage,
            ClassPoor = classPoor,
            Students = results,
        };

        if (isJoint)
        {
            if (classAverage >= target)
                exam.Reward = ApplyJointExamReward(next);

            if (next.StudyState.ConsecutivePoorClassWeeks >= GameBalance.StudyConsecutivePoorWeeksForExile)
            {
                exam.ExileRequired = true;
                next.PendingExileRequired = true;
            }
        }

        next.StudyState.ExamHistory.Add(exam);
        foreach (var result in results)
        {
            if (next.StudyState.Students.TryGetValue(result.CharacterId, out var study))
                study.ExamHistory.Add(exam);
        }

        return exam;
    }

    private static int CalculateExamScore(GameStateData state, CharacterState character, StudentStudyState study)
    {
        var moodHealthModifier = 0;
        moodHealthModifier += character.Mood switch { >= 3 => 2, 2 => 0, 1 => -2, _ => -4 };
        moodHealthModifier += character.Health switch { >= 5 => 2, >= 3 => 0, >= 1 => -4, _ => -8 };
        var teacherModifier = state.SelectedTeacherType == TeacherType.Chinese ? 3 : 0;
        var fatiguePenalty = study.Fatigue * 2;
        var random = Random.Shared.Next(GameBalance.StudyScoreRandomMin, GameBalance.StudyScoreRandomMax + 1);
        return Math.Max(0, Math.Min(100,
            study.ReviewProgress +
            study.Confidence * 2 +
            moodHealthModifier +
            teacherModifier -
            fatiguePenalty +
            random));
    }

    private static bool TryUseChineseExamWaiver(GameStateData state, int score)
    {
        if (state.SelectedTeacherType != TeacherType.Chinese) return false;
        if (state.StudyState.ChineseWeeklyWaiverUsed) return false;
        if (score is < 45 or > 49) return false;
        state.StudyState.ChineseWeeklyWaiverUsed = true;
        return true;
    }

    private static string ApplyJointExamReward(GameStateData next)
    {
        var missing = next.Inventory.Items
            .Where(i => i.Kind == "random" && !i.Owned && !i.Consumed && !i.CarriedAway)
            .OrderBy(i => i.Name)
            .FirstOrDefault();
        if (missing is not null)
        {
            AddUniqueInventoryReward(next, next.Inventory.Items, missing.Name, $"第 {next.Day} 天联考奖励");
            return $"联考达标，获得随机物资：{missing.Name}";
        }

        if (next.Resources.Food <= next.Resources.Water)
        {
            next.Resources.Food = ClampResource(next.Resources.Food + GameBalance.StudyJointRewardFood);
            return $"联考达标，随机物资已无候选，转为 Food +{GameBalance.StudyJointRewardFood}";
        }

        next.Resources.Water = ClampResource(next.Resources.Water + GameBalance.StudyJointRewardWater);
        return $"联考达标，随机物资已无候选，转为 Water +{GameBalance.StudyJointRewardWater}";
    }

    private static void ResetChineseWaiverIfNeeded(GameStateData state)
    {
        var weekStart = ((state.Day - 1) / 7) * 7 + 1;
        if (state.StudyState.ChineseWaiverWeekStartDay == weekStart) return;
        state.StudyState.ChineseWaiverWeekStartDay = weekStart;
        state.StudyState.ChineseWeeklyWaiverUsed = false;
    }

    private static GameStateData BuildAllDeadGameOver(GameStateData state)
    {
        state.Phase = GamePhase.GameOver;
        state.CurrentEnding = "全员死亡";
        state.Report = new DayReport
        {
            Day = state.Day,
            Title = $"第 {state.Day} 天：广播终于安静了",
            Summary = "最后一盏灯灭了，海景第一高中正式成为真正的海景。",
            Highlights = new List<string> { "所有角色都已死亡或被放逐，固定失败结局触发。" },
        };
        state.Ui.ActiveOverlay = GameOverlay.GameOver;
        state.Ui.HasUnreadDiary = false;
        state.Ui.DiaryEnhanced = null;
        state.Ui.EventEnhanced = null;
        return state;
    }

    private static int ClampReview(int value) => Math.Max(0, Math.Min(MaxReviewProgress, value));
    private static int ClampFatigue(int value) => Math.Max(0, Math.Min(MaxStudyFatigue, value));
    private static int ClampConfidence(int value) => Math.Max(0, Math.Min(MaxConfidence, value));
}

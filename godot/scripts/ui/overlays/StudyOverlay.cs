using Godot;
using DeepSea.Autoload;
using DeepSea.Data;
using DeepSea.Engine;
using DeepSea.Types;

namespace DeepSea.UI.Overlays;

public static class StudyOverlay
{
    public static void Refresh(Control overlay, GameStateData game)
    {
        var vbox = overlay.GetNode<VBoxContainer>("StudyVBox");
        foreach (var child in vbox.GetChildren()) child.QueueFree();

        vbox.AddChild(new Label
        {
            Text = "学习安排",
            CustomMinimumSize = new Vector2(0, 34),
        });

        if (game.SelectedTeacherType is null)
        {
            vbox.AddChild(new Label { Text = "尚未选择老师，无法进入学习阶段。" });
            var teacherBtn = new Button { Text = "返回老师选择", CustomMinimumSize = new Vector2(0, 42) };
            teacherBtn.Pressed += () => GameState.Instance?.OpenOverlay(GameOverlay.TeacherSelect);
            vbox.AddChild(teacherBtn);
            return;
        }

        ShowLatestExam(vbox, game);

        if (game.PendingExileRequired)
        {
            ShowExileChoice(vbox, game);
            return;
        }

        var materialsTotal = GameEngine.GetDailyStudyMaterials(game);
        vbox.AddChild(new Label
        {
            Text = $"{(game.SelectedTeacherType == TeacherType.Biology ? "顾迟" : "韩知微")}｜今日复习资料点：{materialsTotal}（每名学生最多 {GameBalance.StudyMaxMaterialsPerStudent} 点）",
            AutowrapMode = TextServer.AutowrapMode.WordSmart,
        });

        var plan = new StudyPlan();
        var tutoringChecks = new List<CheckBox>();
        var students = game.Characters
            .Where(c => c.RoleType == RoleType.Student && c.State != CharacterLocation.Dead && c.State != CharacterLocation.Away)
            .ToList();

        foreach (var student in students)
        {
            if (!game.StudyState.Students.TryGetValue(student.Id, out var study))
                continue;

            plan.Actions[student.Id] = StudyAction.Study;
            plan.Materials[student.Id] = 0;

            var row = new HBoxContainer { CustomMinimumSize = new Vector2(0, 46) };
            row.AddChild(new Label
            {
                Text = $"{student.Name}\n复习 {study.ReviewProgress}/100 疲劳 {study.Fatigue}/10 信心 {study.Confidence}/5"
                    + (study.TodayRoleBonusTriggered ? "\n角色加成已触发" : ""),
                CustomMinimumSize = new Vector2(210, 42),
            });

            var action = new OptionButton { CustomMinimumSize = new Vector2(112, 38) };
            action.AddItem("Study", (int)StudyAction.Study);
            action.AddItem("Rest", (int)StudyAction.Rest);
            action.AddItem("Explore", (int)StudyAction.Explore);
            var locked = study.ClassroomLockedUntilDay >= game.Day;
            if (locked) action.SetItemDisabled(2, true);
            action.ItemSelected += index =>
            {
                var id = action.GetItemId((int)index);
                plan.Actions[student.Id] = (StudyAction)id;
            };
            row.AddChild(action);

            var materials = new SpinBox
            {
                MinValue = 0,
                MaxValue = GameBalance.StudyMaxMaterialsPerStudent,
                Step = 1,
                CustomMinimumSize = new Vector2(72, 38),
            };
            materials.ValueChanged += value => plan.Materials[student.Id] = (int)value;
            row.AddChild(materials);

            var tutoring = new CheckBox { Text = "一对一", CustomMinimumSize = new Vector2(86, 38) };
            tutoring.Toggled += on =>
            {
                if (!on)
                {
                    if (plan.TutoringStudentId == student.Id) plan.TutoringStudentId = null;
                    return;
                }
                plan.TutoringStudentId = student.Id;
                foreach (var cb in tutoringChecks) if (cb != tutoring) cb.ButtonPressed = false;
            };
            tutoringChecks.Add(tutoring);
            row.AddChild(tutoring);

            if (locked)
            {
                row.AddChild(new Label
                {
                    Text = $"禁探索至第 {study.ClassroomLockedUntilDay} 天",
                    CustomMinimumSize = new Vector2(140, 38),
                });
            }

            vbox.AddChild(row);
        }

        if (game.SelectedTeacherType == TeacherType.Chinese)
        {
            var bonusRow = new HBoxContainer();
            bonusRow.AddChild(new Label { Text = "语文老师班务加成", CustomMinimumSize = new Vector2(150, 34) });
            var bonus = new OptionButton { CustomMinimumSize = new Vector2(160, 34) };
            bonus.AddItem("全班 +2 复习", (int)ChineseClassBonus.Review);
            bonus.AddItem("全班 +1 心态", (int)ChineseClassBonus.Mood);
            plan.ChineseBonus = ChineseClassBonus.Review;
            bonus.ItemSelected += index => plan.ChineseBonus = (ChineseClassBonus)bonus.GetItemId((int)index);
            bonusRow.AddChild(bonus);
            vbox.AddChild(bonusRow);
        }

        if (game.SelectedTeacherType == TeacherType.Biology)
        {
            vbox.AddChild(new Label
            {
                Text = "顾迟的生物考察在探索页安排：今天准备，明天出发。",
                AutowrapMode = TextServer.AutowrapMode.WordSmart,
            });
        }

        if (students.Count == 0)
            vbox.AddChild(new Label { Text = "今天没有可学习的学生。" });

        var confirm = new Button { Text = "确认学习安排，进入探索", CustomMinimumSize = new Vector2(0, 44) };
        confirm.Pressed += () => GameState.Instance?.ConfirmStudy(plan);
        vbox.AddChild(confirm);
    }

    private static void ShowLatestExam(VBoxContainer vbox, GameStateData game)
    {
        var exam = game.PendingExamResult;
        if (exam is null) return;

        var examType = exam.IsJoint ? "联考" : "周考";
        vbox.AddChild(new Label
        {
            Text = $"第 {exam.Day} 天{examType}：班级均分 {exam.ClassAverage} / 目标 {exam.TargetScore}",
            AutowrapMode = TextServer.AutowrapMode.WordSmart,
        });
        foreach (var result in exam.Students)
        {
            var character = game.Characters.FirstOrDefault(c => c.Id == result.CharacterId);
            var lockText = result.WaivedByTeacher ? "（语文老师豁免禁探索）"
                : result.ClassroomLocked ? "（下周禁探索）"
                : "";
            vbox.AddChild(new Label { Text = $"{character?.Name ?? result.CharacterId}: {result.Score}{lockText}" });
        }
        if (!string.IsNullOrWhiteSpace(exam.Reward))
            vbox.AddChild(new Label { Text = exam.Reward });
    }

    private static void ShowExileChoice(VBoxContainer vbox, GameStateData game)
    {
        vbox.AddChild(new Label
        {
            Text = "连续两周班级均分过差。必须放逐 1 名学生；规则上等同死亡。",
            AutowrapMode = TextServer.AutowrapMode.WordSmart,
            CustomMinimumSize = new Vector2(0, 60),
        });

        foreach (var student in game.Characters.Where(c => c.RoleType == RoleType.Student && c.State != CharacterLocation.Dead))
        {
            var btn = new Button
            {
                Text = $"放逐 {student.Name}",
                CustomMinimumSize = new Vector2(0, 42),
            };
            var id = student.Id;
            btn.Pressed += () => GameState.Instance?.ResolveExile(id);
            vbox.AddChild(btn);
        }
    }
}

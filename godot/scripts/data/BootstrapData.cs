using System.Text.RegularExpressions;
using DeepSea.Types;

namespace DeepSea.Data;

public static class BootstrapData
{
    public const string ShenYaoId = "student_1";
    public const string MaTengId = "student_2";
    public const string LinXiaoYuId = "student_3";
    public const string ZhouMoId = "student_4";

    public static readonly IReadOnlyList<string> FixedItems = new[] { "高考试卷" };
    public static readonly IReadOnlyList<string> RandomStoryKeys = new[] { "story_1", "story_2", "story_3", "story_4" };
    public const string PetTakeoverEndingKey = "petTakeover";

    public static List<EndingLineState> BuildDefaultEndingLines()
    {
        var lines = new List<EndingLineState>
        {
            new()
            {
                Key = PetTakeoverEndingKey,
                Name = "宠物占领学校",
                Theme = "宠物与深海生物逐步接管校园秩序",
                FinalTitle = "《宠物占领学校》",
                FinalNarrative = "广播里传来一声不属于人类的嚎叫。深海生物听懂了点名，整栋教学楼像是在等待新校长发言。",
                Fixed = true,
            },
        };

        var defaults = new[]
        {
            ("准考证打捞计划", "准考证被海流卷进旧考场，教务处坚持没有准考证就不能获救。"),
            ("深海模拟考", "广播每天更新一套深海模拟题，分数线像水压一样往所有人身上压。"),
            ("监考老师醒来", "失踪的监考老师在走廊尽头点名，谁也不知道缺考会被记到哪里。"),
            ("志愿填报黑箱", "教务系统还在开放志愿填报，第一志愿似乎通向海面，第二志愿通向更深处。"),
        };

        for (var i = 0; i < RandomStoryKeys.Count; i++)
        {
            var (name, theme) = defaults[i];
            lines.Add(new EndingLineState
            {
                Key = RandomStoryKeys[i],
                Name = name,
                Theme = theme,
                FinalTitle = $"《{name}》",
                FinalNarrative = $"{theme} 当最后一枚印章落下，海景第一高中终于承认这条故事线赢了。",
                Fixed = false,
            });
        }

        return lines;
    }

    public static ActiveEvent BuildFixedDay1Event(TeacherType? teacherType = null)
    {
        var teacherName = teacherType switch
        {
            TeacherType.Biology => "顾迟",
            TeacherType.Chinese => "韩知微",
            _ => "值班老师",
        };

        return new ActiveEvent
        {
            Id = "day1_intro",
            Category = EventCategory.Character,
            InteractionType = InteractionType.None,
            Title = "海平面上升一万米，但是学校没说放假",
            Description = "2077 年 9 月 1 日。海景第一高中沉入太平洋 3872 米深处已经七天了。"
                + "按理说你们早该死了，但教学楼的防水层还在撑着，广播系统依旧准时响起。"
                + "窗外是永恒的黑海，教务处仍在播报值日安排，仿佛高考真的还会举行。"
                + $"{teacherName}把讲义放在讲台上，沈遥已经翻开了被水泡皱的错题本。"
                + "马腾在门口活动肩膀，林小渔检查广播，周默清点书包里的物资。",
            Tags = new List<string> { "广播", "第一天", "世界观" },
            Choices = new List<EventChoice>
            {
                new()
                {
                    Id = "continue",
                    Label = "按各自任务开始行动",
                    Result = "沈遥开始学习，马腾检查探索路线，林小渔调试广播，周默清点资源。"
                        + "只要每个人还知道自己该做什么，这所学校就还没有彻底沉下去。",
                },
            },
        };
    }

    public static ActiveEvent BuildPetTakeoverEndingTemplate(EndingLineState line)
    {
        return new ActiveEvent
        {
            Id = "ending_pet_takeover",
            Category = EventCategory.Ending,
            InteractionType = InteractionType.YesNo,
            Title = string.IsNullOrWhiteSpace(line.FinalTitle) ? "广播里传来一声不属于人类的嚎叫" : line.FinalTitle,
            Description = string.IsNullOrWhiteSpace(line.FinalNarrative)
                ? "深海广播频道突然被宠物接管，整栋楼像是在等待新的校长发言。"
                : line.FinalNarrative,
            Tags = new List<string> { "结局", "宠物", "广播" },
            Choices = new List<EventChoice>
            {
                new()
                {
                    Id = "embrace",
                    Label = "让它继续",
                    Result = "深海生物被声音召来，校舍像变成了另一种王国。",
                },
                new()
                {
                    Id = "resist",
                    Label = "最后一次点人类的名",
                    Result = "你拔掉了广播线，但外面的生物群似乎还是听到了。",
                },
            },
        };
    }

    public static List<CharacterState> CreateInitialCharacters() => CreateStudentPlaceholders();

    public static List<CharacterState> CreateCharactersForTeacher(TeacherType teacherType)
    {
        var characters = new List<CharacterState> { CreateTeacherPlaceholder(teacherType) };
        characters.AddRange(CreateStudentPlaceholders());
        return characters;
    }

    private static CharacterState CreateTeacherPlaceholder(TeacherType teacherType)
    {
        var id = teacherType == TeacherType.Biology ? "teacher_biology" : "teacher_chinese";
        var isBiology = teacherType == TeacherType.Biology;
        return new CharacterState
        {
            Id = id,
            Name = isBiology ? "顾迟" : "韩知微",
            Title = isBiology ? "生物老师兼班主任" : "语文老师",
            Quote = isBiology ? "别碰。先看它怎么呼吸。" : "先把话写下来，谁说的以后再查。",
            Ability = isBiology
                ? "生物任务：提高生物、水源和食物事件的判断成功率。"
                : "语文任务：提高文字、广播和记录事件的线索识别率。",
            RoleType = RoleType.Teacher,
            TeacherType = teacherType,
            Health = 6,
            Hunger = 6,
            Thirst = 6,
            Mood = 3,
            Sick = 0,
            State = CharacterLocation.Home,
        };
    }

    private static List<CharacterState> CreateStudentPlaceholders() => new[]
    {
        new CharacterState
        {
            Id = ShenYaoId,
            Name = "沈遥",
            Title = "学习委员",
            Quote = "总得知道，我们现在还不会什么。",
            Ability = "学习任务：75% 概率使学术进度额外增加 1。",
            RoleType = RoleType.Student,
            TeacherType = null,
            Health = 6,
            Hunger = 6,
            Thirst = 6,
            Mood = 3,
            Sick = 0,
            State = CharacterLocation.Home,
        },
        new CharacterState
        {
            Id = MaTengId,
            Name = "马腾",
            Title = "体育生",
            Quote = "以前收保护费，现在收罐头。本质上都是资源配置。",
            Ability = "探索任务：50% 概率使本次探索物资收获增加 50%。",
            RoleType = RoleType.Student,
            TeacherType = null,
            Health = 6,
            Hunger = 6,
            Thirst = 6,
            Mood = 3,
            Sick = 0,
            State = CharacterLocation.Home,
        },
        new CharacterState
        {
            Id = LinXiaoYuId,
            Name = "林小渔",
            Title = "广播站站长",
            Quote = "你怎么知道没有人？",
            Ability = "信息任务：提高广播、监听和外界线索的质量。",
            RoleType = RoleType.Student,
            TeacherType = null,
            Health = 6,
            Hunger = 6,
            Thirst = 6,
            Mood = 3,
            Sick = 0,
            State = CharacterLocation.Home,
        },
        new CharacterState
        {
            Id = ZhouMoId,
            Name = "周默",
            Title = "透明人",
            Quote = "太多了。你想要什么？",
            Ability = "资源任务：分配给周默的资源有 25% 概率实际不消耗。",
            RoleType = RoleType.Student,
            TeacherType = null,
            Health = 6,
            Hunger = 6,
            Thirst = 6,
            Mood = 3,
            Sick = 0,
            State = CharacterLocation.Home,
        },
    }.ToList();

    public static List<PetState> CreateInitialPets() => new()
    {
        new() { Id = "deep_dog", Name = "中华田园犬", Description = "一只在深海校舍里坚持保留陆地血统的中华田园犬，危急时会扑向海怪。", Adopted = false, Lost = false, Progress = 0 },
        new() { Id = "pet_pending", Name = "走廊尽头的影子", Description = "某个尚未靠近的陪伴者正绕着教学楼缓慢巡游，像是在等你们先撑过今天。", Adopted = false, Progress = 0 },
    };

    public static InventoryItem BuildInventoryItem(
        string name,
        bool owned = true,
        string kind = "random",
        InventorySourceType sourceType = InventorySourceType.Initial,
        string sourceLabel = "初始获得",
        int? acquiredDay = 1)
    {
        return new InventoryItem
        {
            Id = ToItemId(name),
            Name = name,
            Owned = owned,
            Kind = kind,
            SourceType = sourceType,
            SourceLabel = sourceLabel,
            AcquiredDay = acquiredDay,
            Usable = owned,
            Damaged = false,
            Consumed = false,
            Unique = true,
            CarriedAway = false,
        };
    }

    private static string ToItemId(string name)
    {
        var noSpaces = Regex.Replace(name, "\\s+", string.Empty);
        var sanitized = Regex.Replace(noSpaces, "[^\\w\\u4e00-\\u9fa5]", string.Empty);
        return $"item_{sanitized.ToLowerInvariant()}";
    }
}

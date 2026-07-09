using System.Text.RegularExpressions;
using DeepSea.Types;

namespace DeepSea.Data;

public static class BootstrapData
{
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
            ("深海广播改造计划", "广播系统开始用不属于学校的频率重写校规。"),
            ("食堂阿姨的海底王国", "食堂窗口后面的灯越来越亮，像有人在给整片海排队打饭。"),
            ("旧实验楼上浮事故", "旧实验楼里有东西每天上浮一点，连带着所有人的希望也有点跑偏。"),
            ("转校申请无限循环", "一份转校申请在各个办公室间流转，印章越来越多，出口越来越像传说。"),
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

    public static ActiveEvent BuildFixedDay1Event()
    {
        return new ActiveEvent
        {
            Id = "day1_intro",
            Category = EventCategory.Character,
            InteractionType = InteractionType.None,
            Title = "海平面上升一万米，但是学校没说放假",
            Description = "2077 年 9 月 1 日。海景第一高中沉入太平洋 3872 米深处已经七天了。"
                + "按理说你们早该死了，但教学楼的防水层还在撑着，广播系统依旧准时响起。"
                + "窗外是永恒的黑海，教务处仍在播报值日安排，仿佛高考真的还会举行。",
            Tags = new List<string> { "广播", "第一天", "世界观" },
            Choices = new List<EventChoice>
            {
                new()
                {
                    Id = "continue",
                    Label = "拿起粉笔开始值日",
                    Result = "你擦掉了黑板右下角的盐渍。只要值日表还在更新，这所学校就还没沉。",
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

    public static List<CharacterState> CreateInitialCharacters() => new()
    {
        new() { Id = "laoma", Name = "马建国", Title = "数学老师", Quote = "海水淹到三楼了？先把这道导数做完。", Ability = "高考意志：默认不会因为普通事件陷入低落", Health = 6, Hunger = 6, Thirst = 6, Mood = 3, Sick = 0, State = CharacterLocation.Home },
        new() { Id = "meili", Name = "刘美丽", Title = "英语老师", Quote = "到处都是水，作业照样交。", Ability = "四六级之魂：交易与沟通事件更稳定", Health = 6, Hunger = 6, Thirst = 6, Mood = 3, Sick = 0, State = CharacterLocation.Home },
        new() { Id = "tiezhu", Name = "王铁柱", Title = "体育生", Quote = "只要游得够快，海平面就追不上我。", Ability = "野外生存：外出探索回报更高", Health = 6, Hunger = 6, Thirst = 6, Mood = 3, Sick = 0, State = CharacterLocation.Home },
        new() { Id = "xiaoyu", Name = "赵小鱼", Title = "网瘾少女", Quote = "世界毁灭可以，WiFi 不能没。", Ability = "互联网直觉：特殊事件和结局线更容易跳出", Health = 6, Hunger = 6, Thirst = 6, Mood = 3, Sick = 0, State = CharacterLocation.Home },
    };

    public static List<PetState> CreateInitialPets() => new()
    {
        new() { Id = "deep_dog", Name = "深海狗大黄", Description = "一只不知怎么出现在深海校舍的狗，鳃在耳后若隐若现，对食堂阿姨格外忠诚。", Adopted = false, Progress = 0 },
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

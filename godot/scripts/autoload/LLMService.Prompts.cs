using System.Text.Json;
using DeepSea.Data;
using DeepSea.Types;

namespace DeepSea.Autoload;

public partial class LLMService
{
    private List<ChatMessage> BuildDayEventMessages(GameStateData state, NarrativeChain? chainContext, bool compact)
    {
        var inventory = state.Inventory.Items.Where(i => i.Owned).Select(i => i.Name).Take(compact ? 4 : 8).ToList();
        var homeCharacters = state.Characters
            .Where(c => c.State == CharacterLocation.Home || c.State == CharacterLocation.Mad)
            .Select(c => new
            {
                c.Id,
                c.Name,
                c.Title,
                c.Health,
                c.Hunger,
                c.Thirst,
                c.Mood,
                c.Sick,
                state = c.State.ToString(),
            });

        var userPayload = new
        {
            day = state.Day,
            resources = new { food = state.Resources.Food, water = state.Resources.Water, medkit = state.Resources.Medkit },
            endingLines = state.EndingLines.Select(e => new
            {
                e.Key,
                e.Name,
                e.Theme,
                progress = state.Endings.TryGetValue(e.Key, out var p) ? p : 0,
            }),
            inventory,
            characters = homeCharacters,
            expedition = state.Expedition is null ? null : new
            {
                active = state.Expedition.Active,
                characterId = state.Expedition.CharacterId,
                returnDay = state.Expedition.ReturnDay,
            },
            chain = chainContext is null ? null : new
            {
                chainContext.ArcId,
                chainContext.Theme,
                chainContext.CurrentDay,
                chainContext.MaxDays,
            },
            required_schema = new
            {
                title = "中文标题，60字以内",
                description = "中文事件描述，400字以内",
                category = "HYGIENE | TRADE | MAP_RELATED | PET | DANGER | CHARACTER | ENDING",
                interactionType = "NONE | YES_NO | SELECT | RESOURCE_PICK",
                tags = new[] { "中文短标签" },
                choices = new[]
                {
                    new
                    {
                        id = "stable_id",
                        label = "中文按钮文本",
                        result = "中文结果描述",
                        requiredItem = "可选：已有道具中文名",
                        consumesResource = "optional: food | water | medkit",
                        resourceDelta = new { food = 0, water = 0 },
                        endingDelta = state.EndingLines.ToDictionary(e => e.Key, _ => 0),
                    },
                },
            },
            hard_rules = new[]
            {
                "只返回一个 JSON object，不要 markdown，不要解释。",
                "JSON key 保持英文；title、description、tags、label、result 等玩家可见文本必须是中文。",
                "NONE 必须 exactly 1 choice。",
                "YES_NO 必须 exactly 2 choices。",
                "RESOURCE_PICK 必须 exactly 3 choices，consumesResource 分别为 food、water、medkit。",
                "SELECT 可以有 2 到 4 个 choices。",
                "不要发明新的资源 key。",
                "endingDelta 只能使用 payload.endingLines 中列出的 key；不要输出 vacation、cancelExam、transfer、detention 等旧固定结局 key。",
                $"ENDING 或推进 endingDelta 的事件必须满足主题要求：{GameBalance.EndingThemeRequirement}。示例：{GameBalance.EndingThemeExamples}。",
                "风格：深海高中、抽象黑色幽默，但底层有明确生存压力。",
            },
        };

        var system = compact
            ? "你是深海校园生存游戏的事件作者。只输出合法 JSON。JSON key 用英文，所有玩家可见文本必须为中文，保持简洁。"
            : "你是深海校园生存游戏的事件作者。只输出合法 JSON，不要 markdown。规则和数值由本地代码结算；你只生成中文语义内容。JSON key 用英文，所有玩家可见 value 必须为中文。";

        return new List<ChatMessage>
        {
            new("system", system),
            new("user", JsonSerializer.Serialize(userPayload)),
        };
    }

    private List<ChatMessage> BuildLoadoutMessages(bool compact)
    {
        var system = compact
            ? "为深海校园生存游戏生成开局内容。只输出合法 JSON。JSON key 用英文，所有玩家可见文本必须为中文。"
            : "为深海校园生存游戏生成开局内容。只输出合法 JSON，不要 markdown，不要解释。JSON key 用英文，所有玩家可见文本必须为中文。";

        return new List<ChatMessage>
        {
            new("system", system),
            new("user", JsonSerializer.Serialize(new
            {
                world = "2077年，海景第一高中沉入海面下3872米，但教学楼仍在运行。",
                required_schema = new
                {
                    items = new[] { "发光拖鞋", "防水收音机", "储物柜钥匙", "海压计", "潜水头盔", "裂纹保温杯", "备用电池", "荧光粉笔", "防水校牌", "广播室旋钮" },
                    pet = new { id = "optional_id", name = "中文宠物名", description = "中文宠物描述，50字以内" },
                    storylines = new[]
                    {
                        new
                        {
                            name = "中文故事线名，8字以内",
                            theme = "中文牵引方向，40字以内",
                            finalTitle = "中文结局标题",
                            finalNarrative = "中文最终结局叙事，120字以内",
                        },
                    },
                },
                constraints = new[]
                {
                    $"返回 exactly {GameBalance.InitialGeneratedItemPoolSize} 个唯一中文道具名，本地代码会抽取 {GameBalance.InitialOwnedItemMin}-{GameBalance.InitialOwnedItemMax} 个作为初始获得物资。",
                    "道具必须是学校/深海相关工具、仪器、样本、装饰、钥匙、灯具、广播设备、头盔等。",
                    "道具不得是食物、饮料、医疗包、药物、高考试卷或活体宠物。",
                    "生成 exactly 1 个随机宠物，宠物名和描述必须是中文。",
                    "生成 exactly 4 条随机故事线结局；不要使用固定旧结局名：终于放假、高考取消、永久留校、转学成功。",
                    $"故事线必须满足主题要求：{GameBalance.EndingThemeRequirement}。示例：{GameBalance.EndingThemeExamples}；预计 {GameBalance.TargetEndingDayMin}-{GameBalance.TargetEndingDayMax} 天抵达结局。",
                    "故事线必须是深海校园风格，适合被每日事件逐步牵引到 10/10。",
                    "不要输出英文道具名，不要输出拼音。",
                },
            })),
        };
    }

    private List<ChatMessage> BuildFreeTextMessages(ActiveEvent activeEvent, string playerInput, GameStateData state, bool triggerChain, bool compact)
    {
        var characters = state.Characters
            .Where(c => c.State != CharacterLocation.Dead)
            .Select(c => new { c.Id, c.Name, c.Title, c.Health, c.Hunger, c.Thirst, c.Mood, c.Sick, state = c.State.ToString() });

        return new List<ChatMessage>
        {
            new("system", compact
                ? "裁定玩家的自由文本方案。只输出合法 JSON。JSON key 用英文，玩家可见文本必须为中文。"
                : "裁定玩家在深海校园生存事件中的自由文本方案。只输出合法 JSON，不要 markdown。JSON key 用英文，narrative 等玩家可见文本必须为中文。"),
            new("user", JsonSerializer.Serialize(new
            {
                day = state.Day,
                eventTitle = activeEvent.Title,
                eventDescription = activeEvent.Description,
                interactionType = activeEvent.InteractionType.ToString(),
                playerInput,
                triggerChain,
                resources = new { food = state.Resources.Food, water = state.Resources.Water, medkit = state.Resources.Medkit },
                characters,
                required_schema = new
                {
                    passed = true,
                    narrative = "中文裁定叙事，300字以内",
                    resourcePreserved = new { food = true, water = true, medkit = true },
                    sideEffects = new
                    {
                        resourceDelta = new { food = 0, water = 0 },
                        characterEffects = Array.Empty<object>(),
                    },
                    triggersChain = false,
                    chain = new { arcId = "arc_id", theme = "中文短主题", maxDays = 2 },
                },
            })),
        };
    }
}

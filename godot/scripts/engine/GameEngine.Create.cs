using DeepSea.Data;
using DeepSea.Types;

namespace DeepSea.Engine;

public static partial class GameEngine
{
    public static GameStateData CreateInitialGame(LlmMode mode)
    {
        var state = new GameStateData
        {
            Day = 1,
            Phase = GamePhase.Diary,
            LlmMode = mode,
            ItemsGenerated = false,
            LoadoutStatus = mode == LlmMode.Enabled ? LoadoutStatus.Pending : LoadoutStatus.Disabled,
            LoadoutError = null,
            Resources = new GlobalResources { Food = 6, Water = 5, Medkit = true },
            Characters = BootstrapData.CreateInitialCharacters(),
            Inventory = new InventoryState
            {
                Items = new List<InventoryItem>
                {
                    BootstrapData.BuildInventoryItem("高考试卷", owned: true, kind: "fixed"),
                    BootstrapData.BuildInventoryItem("医疗箱", owned: true, kind: "medical"),
                },
            },
            Pets = BootstrapData.CreateInitialPets(),
            EndingLines = BootstrapData.BuildDefaultEndingLines(),
            Endings = BootstrapData.BuildDefaultEndingLines().ToDictionary(e => e.Key, _ => 0),
            ExpeditionPrepared = false,
            Expedition = null,
            History = new List<EventHistory>(),
            CurrentEvent = null,
            CurrentEnding = null,
            NarrativeChain = null,
            DayContentLoading = false,
            DayContentStatus = DayContentStatus.Idle,
            DayContentErrorTitle = null,
            DayContentErrorMessage = null,
            DayContentErrorDetail = null,
            DayEventDebug = new DayEventDebug(),
            Ui = new GameUiState
            {
                ActiveOverlay = GameOverlay.Diary,
                HasUnreadDiary = true,
                SelectedCharacterId = null,
                DebugOpen = false,
                DiaryEnhanced = null,
                EventEnhanced = null,
                FreeTextJudgement = null,
            },
        };

        state.Report = BuildInitialReport(state);
        return state;
    }

    private static DayReport BuildInitialReport(GameStateData state)
    {
        var randomItems = state.Inventory.Items
            .Where(item => item.Kind == "random" && item.Owned)
            .Take(3).Select(item => item.Name);
        var fixedOwned = string.Join("、", state.Inventory.Items.Where(i => i.Kind != "random" && i.Owned).Select(i => i.Name));
        var examples = string.Join("、", randomItems);

        return new GameStateData
        {
            Report = new DayReport
            {
                Day = state.Day,
                Title = "第 1 天：海景第一高中仍在营业",
                Summary = "广播还能响，窗外只有海。你们决定先在教学楼里撑过第一轮混乱。",
                Highlights = new List<string>
                {
                    $"初始库存：{FormatResourceStock("food", state.Resources.Food)}，{FormatResourceStock("water", state.Resources.Water)}",
                    $"固定道具：{fixedOwned}",
                    $"随机道具示例：{(string.IsNullOrWhiteSpace(examples) ? "今天的物资还在海雾里慢慢浮现" : examples)}",
                },
            }
        }.Report;
    }
}

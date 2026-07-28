using DeepSea.Data;
using DeepSea.Types;

namespace DeepSea.Engine;

public static partial class GameEngine
{
    public static GameStateData CreateInitialGame(LlmMode mode)
    {
        var endingLines = BootstrapData.BuildDefaultEndingLines();
        var state = new GameStateData
        {
            Day = 1,
            Phase = GamePhase.TeacherSelect,
            LlmMode = mode,
            ItemsGenerated = false,
            LoadoutStatus = mode == LlmMode.Enabled ? LoadoutStatus.Pending : LoadoutStatus.Disabled,
            LoadoutError = null,
            Resources = new GlobalResources { Food = 6, Water = 5, Medkit = true },
            Characters = new List<CharacterState>(),
            PendingSystemHighlights = new List<string>(),
            SelectedTeacherType = null,
            StudyState = new StudySystemState(),
            PendingExamResult = null,
            PendingExileRequired = false,
            Inventory = new InventoryState
            {
                Items = new List<InventoryItem>
                {
                    BootstrapData.BuildInventoryItem("高考试卷", owned: true, kind: "fixed"),
                    BootstrapData.BuildInventoryItem("医疗箱", owned: true, kind: "medical"),
                },
            },
            Pets = BootstrapData.CreateInitialPets(),
            EndingLines = endingLines,
            Endings = endingLines.ToDictionary(e => e.Key, _ => 0),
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
                ActiveOverlay = GameOverlay.TeacherSelect,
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
                Title = "第 1 天：先决定谁来带班",
                Summary = "广播还能响，窗外只有海。正式开始前，需要先选择本局老师类型。",
                Highlights = new List<string>
                {
                    $"初始库存：{FormatResourceStock("food", state.Resources.Food)}，{FormatResourceStock("water", state.Resources.Water)}",
                    $"固定道具：{fixedOwned}",
                    $"随机道具示例：{(string.IsNullOrWhiteSpace(examples) ? "今天的物资还在海雾里慢慢浮现" : examples)}",
                    "本局角色将在老师选择后启用：1 名老师 + 4 名学生。每个人都有明确的任务和能力。",
                },
            }
        }.Report;
    }
}

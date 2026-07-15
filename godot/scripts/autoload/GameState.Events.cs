using Godot;
using DeepSea.Data;
using DeepSea.Engine;
using DeepSea.Types;

namespace DeepSea.Autoload;

public partial class GameState
{
    public void ResolveEvent(string choiceId)
    {
        if (Game is null) return;
        var next = GameEngine.ResolveEventChoice(Game, choiceId);
        GD.Print($"[GameState] ResolveEvent choice={choiceId} day={next.Day} phase={next.Phase}");

        if (next.Phase == GamePhase.GameOver)
        {
            Game = next;
            Persist();
            EmitSignal(SignalName.StateChanged);
            EmitSignal(SignalName.PhaseChanged, (int)GamePhase.GameOver);
            return;
        }

        Game = next;
        Persist();
        StartDayEventPrefetch(Game);
        GD.Print($"[GameState] ResolveEvent → main, prefetching LLM day {next.Day}");
        SetScreen("main");
        EmitSignal(SignalName.StateChanged);
        EmitSignal(SignalName.PhaseChanged, (int)Game.Phase);
        EmitSignal(SignalName.OverlayOpened, (int)Game.Ui.ActiveOverlay);
    }

    private bool EnterEventPhase()
    {
        if (Game is null) return false;

        if (!HasPendingEvent)
        {
            var fixedEvent = GameEngine.PickEventForState(Game);
            if (fixedEvent is not null)
            {
                Game.CurrentEvent = fixedEvent;
                Game.Phase = GamePhase.Event;
                Game.Ui.ActiveOverlay = GameOverlay.Event;
                return true;
            }
        }

        if (HasPendingEvent)
        {
            PendingDayEventConsumed = true;
            Game.CurrentEvent = PrepareActiveEvent(PendingDayEvent!, Game);
        }
        else
        {
            if (Game.DayContentStatus == DayContentStatus.Failed)
            {
                Game.CurrentEvent = null;
                Game.Phase = GamePhase.Event;
                Game.Ui.ActiveOverlay = GameOverlay.Event;
                return true;
            }

            StartDayEventPrefetch(Game);
            Game.CurrentEvent = null;
            Game.Phase = GamePhase.Event;
            Game.Ui.ActiveOverlay = GameOverlay.Event;
            return true;
        }

        if (Game.CurrentEvent is null)
        {
            SetLoadingError("事件缺失",
                $"第 {Game.Day} 天：无可用事件。LLM 未生成事件且已移除静态兜底。",
                "请确保 DeepSeek API Key 有效、网络正常后重试。");
            return false;
        }

        Game.Phase = GamePhase.Event;
        Game.Ui.ActiveOverlay = GameOverlay.Event;
        return true;
    }

    private async Task<(ActiveEvent Event, DayEventDebug Debug)> GenerateDayEvent(GameStateData state)
    {
        if (_llm is null) throw new InvalidOperationException("LLMService is not available.");
        if (state.LlmMode != LlmMode.Enabled)
            throw new LLMService.LlmGenerationException("llm_disabled", "Current game requires LLM mode.");
        return await _llm.GenerateDayEvent(state);
    }

    private void StartDayEventPrefetch(GameStateData state, bool force = false)
    {
        if (_llm is null || state.LlmMode != LlmMode.Enabled) return;
        if (!force && HasPendingEvent && Game?.DayEventDebug.LastRequestedDay == state.Day) return;
        if (!force && Game?.DayContentStatus == DayContentStatus.Pending && Game.DayEventDebug.LastRequestedDay == state.Day) return;
        if (state.Phase == GamePhase.GameOver) return;

        var day = state.Day;
        var snapshot = GameEngine.CloneState(state);
        PendingDayEvent = null;
        PendingDayEventConsumed = false;

        if (Game is not null)
        {
            Game.DayContentLoading = true;
            Game.DayContentStatus = DayContentStatus.Pending;
            Game.DayContentErrorTitle = null;
            Game.DayContentErrorMessage = null;
            Game.DayContentErrorDetail = null;
            Game.DayEventDebug = new DayEventDebug
            {
                Source = "llm",
                Status = "pending",
                Attempts = force ? Game.DayEventDebug.Attempts + 1 : Math.Max(1, Game.DayEventDebug.Attempts),
                LastRequestedDay = day,
            };
            Persist();
            EmitSignal(SignalName.StateChanged);
        }

        _ = PrefetchDayEventAsync(snapshot, day);
    }

    private async Task PrefetchDayEventAsync(GameStateData snapshot, int day)
    {
        try
        {
            var (evt, debug) = await GenerateDayEvent(snapshot);
            if (Game is null || Game.Day != day)
            {
                GD.Print($"[GameState] 忽略过期事件 day={day}, current={Game?.Day}");
                return;
            }

            PendingDayEvent = evt;
            PendingDayEventConsumed = false;
            Game.DayContentLoading = false;
            Game.DayContentStatus = DayContentStatus.Success;
            Game.DayContentErrorTitle = null;
            Game.DayContentErrorMessage = null;
            Game.DayContentErrorDetail = null;
            Game.DayEventDebug = debug;
            Persist();
            GD.Print($"[GameState] LLM day {day} 事件后台生成成功: {evt.Title}");
            EmitSignal(SignalName.StateChanged);
        }
        catch (Exception ex)
        {
            if (Game is null || Game.Day != day) return;
            PendingDayEvent = null;
            PendingDayEventConsumed = false;
            Game.DayContentLoading = false;
            Game.DayContentStatus = DayContentStatus.Failed;
            Game.DayContentErrorTitle = $"第 {day} 天事件生成失败";
            Game.DayContentErrorMessage = ex.Message;
            Game.DayContentErrorDetail = ex.ToString();
            Game.DayEventDebug = new DayEventDebug
            {
                Source = "llm",
                Status = "failed",
                Reason = ex.GetType().Name,
                Detail = ex.Message,
                Attempts = Math.Max(1, Game.DayEventDebug.Attempts),
                LastRequestedDay = day,
            };
            Persist();
            GD.PrintErr($"[GameState] LLM 第 {day} 天事件后台生成失败: {ex.Message}");
            EmitSignal(SignalName.StateChanged);
        }
    }

    public void RetryDayEventPrefetch()
    {
        if (Game is null) return;
        StartDayEventPrefetch(Game, force: true);
    }

    private static ActiveEvent PrepareActiveEvent(ActiveEvent e, GameStateData state)
    {
        PrepareTradeChoices(e, state);
        foreach (var choice in e.Choices) choice.DisabledReason ??= GetChoiceDisabledReason(state, choice);
        return e;
    }

    private static void PrepareTradeChoices(ActiveEvent e, GameStateData state)
    {
        if (e.Category != EventCategory.Trade) return;

        var candidates = GameEngine.GetTradeCandidates(state).Take(3).ToList();
        if (candidates.Count == 0)
        {
            foreach (var choice in e.Choices)
            {
                if (choice.ConsumesResource == "trade_item" || !string.IsNullOrWhiteSpace(choice.RequiredItem))
                    choice.DisabledReason = "没有可交易物";
            }
            return;
        }

        var tradeChoice = e.Choices.FirstOrDefault(c => c.ConsumesResource == "trade_item")
            ?? e.Choices.FirstOrDefault(c => c.InventoryRemove.Count > 0)
            ?? e.Choices.FirstOrDefault();
        if (tradeChoice is null) return;

        tradeChoice.ConsumesResource = "trade_item";
        tradeChoice.RequiredItem = null;
        if (!tradeChoice.ResourceDelta.ContainsKey("food") && !tradeChoice.ResourceDelta.ContainsKey("water"))
        {
            tradeChoice.ResourceDelta["food"] = 1;
            tradeChoice.ResourceDelta["water"] = 1;
        }
        tradeChoice.Label = $"交易：拿出 {candidates[0].Name}";
        tradeChoice.Result = string.IsNullOrWhiteSpace(tradeChoice.Result)
            ? $"你用 {candidates[0].Name} 换回了一点能撑下去的物资。"
            : tradeChoice.Result;
    }

    private void ApplyLoadout(GameStateData state, List<string> items, PetState pet, List<EndingLineState> endingLines)
    {
        state.EndingLines = endingLines.Count > 0 ? endingLines : BootstrapData.BuildDefaultEndingLines();
        state.Endings = state.EndingLines.ToDictionary(e => e.Key, e => state.Endings.TryGetValue(e.Key, out var current) ? current : 0);
        state.ItemsGenerated = true;
        state.LoadoutStatus = LoadoutStatus.Ready;
        var ownedTarget = Random.Shared.Next(
            Math.Min(GameBalance.InitialOwnedItemMin, items.Count),
            Math.Min(GameBalance.InitialOwnedItemMax, items.Count) + 1);
        var shuffledItems = items.OrderBy(_ => Random.Shared.Next()).ToList();
        for (var i = 0; i < shuffledItems.Count; i++)
        {
            var itemName = shuffledItems[i];
            var owned = i < ownedTarget;
            state.Inventory.Items.Add(BootstrapData.BuildInventoryItem(itemName, owned,
                sourceLabel: owned ? "初始获得" : "尚未获得", acquiredDay: owned ? 1 : null));
        }
        if (state.Pets.Count > 1) state.Pets[1] = pet;
    }

    private static string? GetChoiceDisabledReason(GameStateData state, EventChoice choice)
    {
        var owned = state.Inventory.Items.Where(i => i.Owned).Select(i => i.Name).ToHashSet();
        if (!string.IsNullOrWhiteSpace(choice.RequiredItem) && !owned.Contains(choice.RequiredItem)) return $"缺少 {choice.RequiredItem}";
        if (choice.ConsumesResource == "food" && state.Resources.Food < 1) return "食物不足";
        if (choice.ConsumesResource == "water" && state.Resources.Water < 1) return "饮水不足";
        if (choice.ConsumesResource == "medkit" && !state.Resources.Medkit) return "医疗箱不足";
        if (choice.ConsumesResource == "trade_item" && !GameEngine.GetTradeCandidates(state).Any()) return "没有可交易物";
        return null;
    }

}



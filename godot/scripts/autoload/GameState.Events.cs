using Godot;
using DeepSea.Data;
using DeepSea.Engine;
using DeepSea.Types;

namespace DeepSea.Autoload;

public partial class GameState
{
    public async void ResolveEvent(string choiceId)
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

        await PrepareNextDayAndEnterAsync(next);
    }

    private bool EnterEventPhase()
    {
        if (Game is null) return false;
        if (Game.SelectedTeacherType is null)
        {
            Game.Phase = GamePhase.TeacherSelect;
            Game.Ui.ActiveOverlay = GameOverlay.TeacherSelect;
            return true;
        }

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
            Game.CurrentEvent = GameEngine.PrepareEventForState(Game, PendingDayEvent!);
        }
        else
        {
            if (Game.DayContentStatus == DayContentStatus.Failed)
            {
                SetLoadingError(
                    Game.DayContentErrorTitle ?? $"第 {Game.Day} 天事件生成失败",
                    Game.DayContentErrorMessage ?? "当天事件尚未生成成功。",
                    Game.DayContentErrorDetail ?? "请在 loading 页面重试事件生成。");
                return false;
            }

            SetLoadingError(
                "事件尚未准备完成",
                $"第 {Game.Day} 天事件还没有生成完成，不能进入事件阶段。",
                "请等待当天事件生成成功后再继续。");
            return false;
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

    private async Task<bool> PrepareNextDayAndEnterAsync(GameStateData next)
    {
        Game = next;
        PendingDayEvent = null;
        PendingDayEventConsumed = false;
        Persist();
        StartLoading("day_transition");

        var ready = await EnsureDayEventReadyAsync(Game);
        if (!ready || Game is null) return false;

        SetScreen("main");
        EmitSignal(SignalName.StateChanged);
        EmitSignal(SignalName.PhaseChanged, (int)Game.Phase);
        EmitSignal(SignalName.OverlayOpened, (int)Game.Ui.ActiveOverlay);
        GD.Print($"[GameState] day {Game.Day} event ready; entering main");
        return true;
    }

    private async Task<bool> EnsureDayEventReadyAsync(GameStateData state, bool force = false)
    {
        if (_llm is null || state.LlmMode != LlmMode.Enabled)
        {
            SetLoadingError("事件生成不可用", "LLMService 未准备好，无法生成当天事件。", "请检查 Godot 自动加载配置后重试。");
            return false;
        }

        if (state.SelectedTeacherType is null)
            return true;

        if (!force && HasPendingEvent && Game?.DayEventDebug.LastRequestedDay == state.Day)
            return true;

        var day = state.Day;
        var scheduledVariant = !GameEngine.ShouldForceEndingEvent(state) &&
            GameEngine.ShouldTriggerSeaMonsterCrisis(state)
            ? "SEA_MONSTER"
            : null;
        var snapshot = GameEngine.CloneState(state);
        snapshot.DayEventDebug.EventVariant = scheduledVariant;
        PendingDayEvent = null;
        PendingDayEventConsumed = false;

        state.DayContentLoading = true;
        state.DayContentStatus = DayContentStatus.Pending;
        state.DayContentErrorTitle = null;
        state.DayContentErrorMessage = null;
        state.DayContentErrorDetail = null;
        state.DayEventDebug = new DayEventDebug
        {
            Source = "llm",
            Status = "pending",
            Attempts = force ? state.DayEventDebug.Attempts + 1 : Math.Max(1, state.DayEventDebug.Attempts),
            LastRequestedDay = day,
            EventVariant = scheduledVariant,
        };
        Persist();
        EmitSignal(SignalName.StateChanged);

        try
        {
            var (evt, debug) = await GenerateDayEvent(snapshot);
            if (Game is null || Game.Day != day)
            {
                GD.Print($"[GameState] 忽略过期事件 day={day}, current={Game?.Day}");
                return false;
            }

            if (scheduledVariant == "SEA_MONSTER")
            {
                evt.Category = EventCategory.Danger;
                evt.Variant = scheduledVariant;
            }
            debug.EventVariant = scheduledVariant;
            PendingDayEvent = evt;
            PendingDayEventConsumed = false;
            Game.DayContentLoading = false;
            Game.DayContentStatus = DayContentStatus.Success;
            Game.DayContentErrorTitle = null;
            Game.DayContentErrorMessage = null;
            Game.DayContentErrorDetail = null;
            Game.DayEventDebug = debug;
            Persist();
            GD.Print($"[GameState] LLM day {day} 事件生成成功: {evt.Title}");
            EmitSignal(SignalName.StateChanged);
            return true;
        }
        catch (Exception ex)
        {
            if (Game is null || Game.Day != day) return false;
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
            GD.PrintErr($"[GameState] LLM 第 {day} 天事件生成失败: {ex.Message}");
            SetLoadingError(Game.DayContentErrorTitle, Game.DayContentErrorMessage, Game.DayContentErrorDetail);
            EmitSignal(SignalName.StateChanged);
            return false;
        }
    }

    public async void RetryDayEventPrefetch()
    {
        if (Game is null) return;
        StartLoading("day_transition");
        await EnsureDayEventReadyAsync(Game, force: true);
        if (Game is null || Game.DayContentStatus != DayContentStatus.Success || !HasPendingEvent) return;

        SetScreen("main");
        EmitSignal(SignalName.StateChanged);
        EmitSignal(SignalName.PhaseChanged, (int)Game.Phase);
        EmitSignal(SignalName.OverlayOpened, (int)Game.Ui.ActiveOverlay);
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

}



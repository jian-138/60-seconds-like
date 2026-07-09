using Godot;
using DeepSea.Engine;
using DeepSea.Types;

namespace DeepSea.Autoload;

public partial class GameState
{
    public async void StartNewGame()
    {
        var baseGame = GameEngine.CreateInitialGame(LlmMode.Enabled);
        Game = baseGame;
        PendingDayEvent = null;
        PendingDayEventConsumed = false;
        StartLoading("new_game");

        try
        {
            if (_llm is null) throw new InvalidOperationException("LLMService is not available.");
            var loadoutTask = _llm.GenerateInitialLoadout();
            var eventTask = GenerateDayEvent(baseGame);
            await Task.WhenAll(loadoutTask, eventTask);

            var (items, pet, endingLines) = loadoutTask.Result;
            ApplyLoadout(baseGame, items, pet, endingLines);

            var (dayEvent, debug) = eventTask.Result;
            PendingDayEvent = dayEvent;
            PendingDayEventConsumed = false;

            var readyGame = GameEngine.CloneState(baseGame);
            readyGame.DayContentLoading = false;
            readyGame.DayContentStatus = DayContentStatus.Success;
            readyGame.DayEventDebug = debug;
            Game = readyGame;
            Persist();
            SetScreen("main");
        }
        catch (Exception ex)
        {
            SetLoadingError("新游戏初始化失败", ex.Message, ex.ToString());
        }
    }

    public async void RetryLoading()
    {
        var reason = LoadingReason;
        if (reason == "new_game")
        {
            StartNewGame();
            return;
        }

        if (reason == "load_save")
        {
            LoadFromSave();
            return;
        }

        if (reason == "day_transition")
        {
            if (Game is null) return;
            SetScreen("main");
            RetryDayEventPrefetch();
            return;
        }

        if (reason == "free_text")
        {
            if (string.IsNullOrWhiteSpace(_lastFreeTextInput))
            {
                SetLoadingError("无法重试自由文本", "没有记录上一次自由文本输入。", "请回到事件界面重新提交方案。");
                return;
            }

            await SubmitFreeTextInternal(_lastFreeTextInput, _lastFreeTextTriggerChain);
        }
    }

    public void LoadFromSave()
    {
        var saved = _save?.LoadGame();
        if (saved is null) return;

        Game = saved;
        PendingDayEvent = null;
        PendingDayEventConsumed = false;

        if (saved.Phase == GamePhase.GameOver ||
            (saved.Phase == GamePhase.Event && saved.CurrentEvent is not null))
        {
            SetScreen("main");
            return;
        }

        SetScreen("main");
        if (saved.Phase == GamePhase.Event)
        {
            if (!EnterEventPhase()) return;
        }
        else
        {
            StartDayEventPrefetch(saved);
        }
        Persist();
    }

    public void Restart()
    {
        _save?.ClearSave();
        ShowCover();
    }

}


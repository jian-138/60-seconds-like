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
            var (items, pet, endingLines) = await _llm.GenerateInitialLoadout();
            ApplyLoadout(baseGame, items, pet, endingLines);

            PendingDayEvent = null;
            PendingDayEventConsumed = false;

            var readyGame = GameEngine.CloneState(baseGame);
            readyGame.DayContentLoading = false;
            readyGame.DayContentStatus = DayContentStatus.Idle;
            readyGame.DayEventDebug = new DayEventDebug
            {
                Source = "local",
                Status = "day1_fixed_intro",
                Attempts = 0,
                LastRequestedDay = baseGame.Day,
                EventTitle = "Day 1 固定开场事件",
                InteractionType = "NONE",
            };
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

    public async void LoadFromSave()
    {
        StartLoading("load_save");
        var saved = _save?.LoadGame();
        if (saved is null)
        {
            SetLoadingError(
                "读取存档失败",
                _save?.LastLoadError ?? "没有找到可用存档。",
                "存档没有被删除。请检查备份文件或回到封面重置后重新开始。");
            return;
        }

        Game = saved;
        PendingDayEvent = null;
        PendingDayEventConsumed = false;

        if (saved.SelectedTeacherType is null)
        {
            saved.Phase = GamePhase.TeacherSelect;
            saved.Ui.ActiveOverlay = GameOverlay.TeacherSelect;
            SetScreen("main");
            Persist();
            return;
        }

        if (saved.Phase == GamePhase.GameOver ||
            (saved.Phase == GamePhase.Event && saved.CurrentEvent is not null))
        {
            SetScreen("main");
            return;
        }

        await PrepareNextDayAndEnterAsync(saved);
    }

    public void Restart()
    {
        _save?.ClearSave();
        ShowCover();
    }

}


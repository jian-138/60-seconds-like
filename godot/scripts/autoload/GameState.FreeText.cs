using Godot;
using DeepSea.Engine;
using DeepSea.Types;

namespace DeepSea.Autoload;

public partial class GameState
{
    public async void SubmitFreeText(string text)
    {
        if (Game?.CurrentEvent is null || _llm is null) return;
        var triggerChain = new Random().NextDouble() < 0.5;
        _lastFreeTextInput = text;
        _lastFreeTextTriggerChain = triggerChain;
        await SubmitFreeTextInternal(text, triggerChain);
    }

    private async Task SubmitFreeTextInternal(string text, bool triggerChain)
    {
        if (Game?.CurrentEvent is null || _llm is null) return;
        StartLoading("free_text");

        try
        {
            var judgement = await _llm.JudgeFreeText(Game.CurrentEvent, text, Game, triggerChain);
            Game = GameEngine.CloneState(Game);
            Game.Ui.FreeTextJudgement = judgement;
            Persist();
            SetScreen("main");
            EmitSignal(SignalName.StateChanged);
        }
        catch (Exception ex) { SetLoadingError("自由文本裁定失败", ex.Message, ex.ToString()); }
    }

    public void ConfirmFreeTextJudgement(string text)
    {
        if (Game is null) return;
        Game = GameEngine.ResolveFreeTextJudgement(Game, text);
        Persist();

        if (Game.Phase == GamePhase.GameOver) { EmitSignal(SignalName.StateChanged); return; }
        StartDayEventPrefetch(Game);
        SetScreen("main");
        EmitSignal(SignalName.StateChanged);
        EmitSignal(SignalName.PhaseChanged, (int)Game.Phase);
        EmitSignal(SignalName.OverlayOpened, (int)Game.Ui.ActiveOverlay);
    }

}


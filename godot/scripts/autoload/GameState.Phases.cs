using Godot;
using DeepSea.Engine;
using DeepSea.Types;

namespace DeepSea.Autoload;

public partial class GameState
{
    public void GoToSupply()
    {
        if (Game is null) return;
        Game = GameEngine.CloneState(Game);
        Game.Phase = GamePhase.Supply;
        Game.Ui.ActiveOverlay = GameOverlay.Supply;
        Game.Ui.HasUnreadDiary = false;
        Game.Ui.DiaryEnhanced = null;
        Game.Ui.SelectedCharacterId = null;
        Persist();
        EmitSignal(SignalName.StateChanged);
        EmitSignal(SignalName.PhaseChanged, (int)Game.Phase);
        EmitSignal(SignalName.OverlayOpened, (int)Game.Ui.ActiveOverlay);
    }

    public void ConfirmSupply(Dictionary<string, SupplyChoice> selection)
    {
        if (Game is null) return;
        Game = GameEngine.ApplySupplySelection(Game, selection);
        Game.Phase = GamePhase.Expedition;
        Game.Ui.ActiveOverlay = GameOverlay.Expedition;
        Game.Ui.SelectedCharacterId = null;
        Persist();
        EmitSignal(SignalName.StateChanged);
        EmitSignal(SignalName.PhaseChanged, (int)Game.Phase);
        EmitSignal(SignalName.OverlayOpened, (int)Game.Ui.ActiveOverlay);
        EmitSignal(SignalName.ResourcesChanged);
    }

    public void SetExpeditionPreparation(bool prepare)
    {
        if (Game is null) return;
        Game = GameEngine.CloneState(Game);
        Game.ExpeditionPrepared = prepare;
        Game.Ui.SelectedCharacterId = null;
        Persist();
        if (!EnterEventPhase()) return;
        EmitSignal(SignalName.StateChanged);
        EmitSignal(SignalName.PhaseChanged, (int)Game.Phase);
        EmitSignal(SignalName.OverlayOpened, (int)Game.Ui.ActiveOverlay);
    }

    public void SkipExpedition()
    {
        if (Game is null) return;
        Game = GameEngine.CloneState(Game);
        Game.ExpeditionPrepared = false;
        Game.Ui.SelectedCharacterId = null;
        Persist();
        if (!EnterEventPhase()) return;
        EmitSignal(SignalName.StateChanged);
        EmitSignal(SignalName.PhaseChanged, (int)Game.Phase);
        EmitSignal(SignalName.OverlayOpened, (int)Game.Ui.ActiveOverlay);
    }

    public void ConfirmExpedition(ExpeditionPlan plan)
    {
        if (Game is null) return;
        Game = GameEngine.ApplyExpeditionPlan(Game, plan);
        Persist();
        if (!EnterEventPhase()) return;
        EmitSignal(SignalName.StateChanged);
        EmitSignal(SignalName.PhaseChanged, (int)Game.Phase);
        EmitSignal(SignalName.OverlayOpened, (int)Game.Ui.ActiveOverlay);
        EmitSignal(SignalName.ResourcesChanged);
    }

}


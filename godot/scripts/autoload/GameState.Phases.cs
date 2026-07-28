using Godot;
using DeepSea.Engine;
using DeepSea.Types;

namespace DeepSea.Autoload;

public partial class GameState
{
    public void SelectTeacher(int teacherType)
    {
        if (Game is null) return;
        Game = GameEngine.SelectTeacher(Game, (TeacherType)teacherType);
        PendingDayEvent = null;
        PendingDayEventConsumed = false;
        Persist();
        EmitSignal(SignalName.StateChanged);
        EmitSignal(SignalName.PhaseChanged, (int)Game.Phase);
        EmitSignal(SignalName.OverlayOpened, (int)Game.Ui.ActiveOverlay);
    }

    public void GoToSupply()
    {
        if (Game is null) return;
        if (Game.SelectedTeacherType is null)
        {
            Game = GameEngine.CloneState(Game);
            Game.Phase = GamePhase.TeacherSelect;
            Game.Ui.ActiveOverlay = GameOverlay.TeacherSelect;
            Persist();
            EmitSignal(SignalName.StateChanged);
            EmitSignal(SignalName.PhaseChanged, (int)Game.Phase);
            EmitSignal(SignalName.OverlayOpened, (int)Game.Ui.ActiveOverlay);
            return;
        }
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
        Game.Phase = GamePhase.Study;
        Game.Ui.ActiveOverlay = GameOverlay.Study;
        Game.Ui.SelectedCharacterId = null;
        Persist();
        EmitSignal(SignalName.StateChanged);
        EmitSignal(SignalName.PhaseChanged, (int)Game.Phase);
        EmitSignal(SignalName.OverlayOpened, (int)Game.Ui.ActiveOverlay);
        EmitSignal(SignalName.ResourcesChanged);
    }

    public void ConfirmStudy(StudyPlan plan)
    {
        if (Game is null) return;
        Game = GameEngine.ApplyStudyPlan(Game, plan);
        if (Game.PendingExileRequired)
        {
            Game.Phase = GamePhase.Study;
            Game.Ui.ActiveOverlay = GameOverlay.Study;
        }
        else
        {
            Game.Phase = GamePhase.Expedition;
            Game.Ui.ActiveOverlay = GameOverlay.Expedition;
        }
        Game.Ui.SelectedCharacterId = null;
        Persist();
        EmitSignal(SignalName.StateChanged);
        EmitSignal(SignalName.PhaseChanged, (int)Game.Phase);
        EmitSignal(SignalName.OverlayOpened, (int)Game.Ui.ActiveOverlay);
        EmitSignal(SignalName.ResourcesChanged);
    }

    public void ResolveExile(string studentId)
    {
        if (Game is null) return;
        Game = GameEngine.ApplyExile(Game, studentId);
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
        if (Game.Expedition?.Active != true)
            Game.Expedition = null;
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


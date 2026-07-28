using Godot;
using DeepSea.Autoload;
using DeepSea.Engine;
using DeepSea.Types;
using DeepSea.UI.Overlays;

namespace DeepSea.Scenes;

public partial class MainGame
{
    private void RefreshOverlay()
    {
        var game = GameState.Instance?.Game;
        var active = game?.Ui.ActiveOverlay ?? GameOverlay.None;
        var has = active != GameOverlay.None;
        _overlayMask.Visible = has;
        _overlayTeacherSelect.Visible = active == GameOverlay.TeacherSelect;
        _overlayDiary.Visible = active == GameOverlay.Diary;
        _overlayBag.Visible = active == GameOverlay.Bag;
        _overlaySupply.Visible = active == GameOverlay.Supply;
        _overlayStudy.Visible = active == GameOverlay.Study;
        _overlayExpedition.Visible = active == GameOverlay.Expedition;
        _overlayEvent.Visible = active == GameOverlay.Event;
        _overlayGameOver.Visible = active == GameOverlay.GameOver;
        if (game is null) return;

        switch (active)
        {
            case GameOverlay.TeacherSelect: TeacherSelectOverlay.Refresh(_overlayTeacherSelect, game); break;
            case GameOverlay.Diary: DiaryOverlay.Refresh(_overlayDiary, game); break;
            case GameOverlay.Bag: BagOverlay.Refresh(_overlayBag, game); break;
            case GameOverlay.Supply: SupplyOverlay.Refresh(_overlaySupply, game); break;
            case GameOverlay.Study: StudyOverlay.Refresh(_overlayStudy, game); break;
            case GameOverlay.Expedition: ExpeditionOverlay.Refresh(_overlayExpedition, game); break;
            case GameOverlay.Event:
                if (game.CurrentEvent is null)
                    EventOverlay.RefreshWaiting(_overlayEvent, game);
                else
                    EventOverlay.Refresh(_overlayEvent, game);
                break;
            case GameOverlay.GameOver: GameOverOverlay.Refresh(_overlayGameOver, game); break;
        }
    }

}


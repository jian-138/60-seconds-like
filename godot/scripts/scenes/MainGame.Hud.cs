using Godot;
using DeepSea.Autoload;
using DeepSea.Engine;
using DeepSea.Types;
using DeepSea.UI.Overlays;

namespace DeepSea.Scenes;

public partial class MainGame
{
    private void RefreshAll()
    {
        var game = GameState.Instance?.Game;
        if (game is null) return;

        _dayLabel.Text = $"第 {game.Day} 天";
        RefreshResources();
        RefreshPhaseBar(game.Phase);
        _loadoutLabel.Text = game.LoadoutStatus == LoadoutStatus.Ready ? "物资已就绪" : "等待物资";
        _eventDebugLabel.Text = game.SelectedTeacherType is null
            ? "事件：等待老师选择"
            : game.DayEventDebug.Status == "success"
            ? $"事件：大模型已生成 · {game.DayEventDebug.InteractionType ?? "?"}" : "事件：等待大模型";

        RefreshCharacterCards(game);
        RefreshDetailPanel();
        RefreshPets(game);
        _diaryBtn.Modulate = game.Ui.HasUnreadDiary ? Colors.White : new Color(0.5f, 0.5f, 0.5f);

        var debugPanel = GetNode<Control>("DebugPanel");
        debugPanel.Visible = game.Ui.DebugOpen;
        if (game.Ui.DebugOpen)
            debugPanel.GetNode<RichTextLabel>("DebugVBox/DebugText").Text = GameEngine.BuildDebugSnapshot(game);
    }

    private void RefreshResources()
    {
        var game = GameState.Instance?.Game;
        if (game is null) return;
        _foodLabel.Text = GameEngine.FormatResourceStock("food", game.Resources.Food);
        _waterLabel.Text = GameEngine.FormatResourceStock("water", game.Resources.Water);
        _medkitLabel.Text = game.Resources.Medkit ? "医疗箱：可用" : "医疗箱：已用";
        var todayExplorers = game.Characters.Count(c => GameEngine.CanStudentExploreToday(game, c));
        _expeditionLabel.Text = game.Expedition?.Active == true
            ? $"探索：第 {game.Expedition.ReturnDay} 天返回"
            : game.ExpeditionPrepared
            ? $"探索：第 {game.Day + 1} 天出发"
            : game.Phase == GamePhase.Expedition ? $"探索：可准备 {todayExplorers} 人" : "探索：等待学习安排";
    }

    private void RefreshPhaseBar(GamePhase phase)
    {
        var phases = new[] { GamePhase.TeacherSelect, GamePhase.Diary, GamePhase.Supply, GamePhase.Study, GamePhase.Expedition, GamePhase.Event };
        var names = new[] { "老师", "日记", "分配", "学习", "探索", "事件" };
        while (_phaseBar.GetChildCount() < phases.Length)
            _phaseBar.AddChild(new Label());
        for (var i = 0; i < _phaseBar.GetChildCount() && i < phases.Length; i++)
        {
            var label = _phaseBar.GetChild<Label>(i);
            label.Text = names[i];
            label.Modulate = phase == phases[i] ? Colors.Cyan : new Color(0.4f, 0.4f, 0.4f);
        }
    }

}


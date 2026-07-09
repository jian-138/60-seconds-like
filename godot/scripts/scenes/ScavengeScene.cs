using System.Collections.Generic;
using System.Linq;
using Godot;
using DeepSea.Autoload;
using DeepSea.Data;

namespace DeepSea.Scenes;

public partial class ScavengeScene : Node2D
{
    [Export] public float TimeLimit = 60f;

    private float _remaining;
    private readonly HashSet<string> _collected = new();
    private int _totalItems;
    private bool _complete;

    private Label _timerLabel = null!;
    private ProgressBar _progressBar = null!;
    private Label _countLabel = null!;
    private Godot.Timer _timer = null!;

    public override void _Ready()
    {
        _timerLabel = GetNode<Label>("CanvasLayer/HUD/TimerLabel");
        _progressBar = GetNode<ProgressBar>("CanvasLayer/HUD/ProgressBar");
        _countLabel = GetNode<Label>("CanvasLayer/HUD/CountLabel");
        _timer = GetNode<Godot.Timer>("Timer");

        _remaining = TimeLimit;
        _timer.Timeout += OnTimerTimeout;

        // Count collectible items in scene
        _totalItems = this.GetChildren().OfType<CollectibleItem>().Count();
        if (_totalItems == 0)
        {
            // Fallback: count all Area2D children that have ItemId set
            _totalItems = this.GetChildren().OfType<Area2D>()
                .Count(a => !string.IsNullOrWhiteSpace((string?)a.Get("ItemId")));
        }

        UpdateHud();
    }

    public override void _Process(double delta)
    {
        if (_complete) return;
        _remaining -= (float)delta;
        _progressBar.Value = _remaining / TimeLimit;
        _timerLabel.Text = $"剩余 {(int)_remaining}s";
        if (_remaining <= 0) CompleteScavenge();
    }

    public void OnItemCollected(string itemId)
    {
        if (_complete) return;
        _collected.Add(itemId);
        UpdateHud();
        if (_collected.Count >= _totalItems) CompleteScavenge();
    }

    private void UpdateHud()
    {
        _countLabel.Text = $"{_collected.Count}/{_totalItems} 物品";
    }

    private void OnTimerTimeout()
    {
        CompleteScavenge();
    }

    private void CompleteScavenge()
    {
        if (_complete) return;
        _complete = true;

        var gs = GameState.Instance;
        if (gs is not null)
            gs.ApplyScavengeResult(_collected.ToList());

        GetTree().CallDeferred("change_scene_to_file", "res://scenes/main_game.tscn");
    }
}

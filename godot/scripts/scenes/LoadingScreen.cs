using Godot;
using DeepSea.Autoload;

namespace DeepSea.Scenes;

public partial class LoadingScreen : Control
{
    private Label _statusLabel = null!;
    private Label _timerLabel = null!;
    private Control _errorPanel = null!;
    private Label _errorTitle = null!;
    private Label _errorMessage = null!;
    private RichTextLabel _errorDetail = null!;
    private Button _retryBtn = null!;
    private Button _coverBtn = null!;
    private Control _slowWarning = null!;

    private float _startTime;
    private bool _canProceed;

    private static readonly string[] LoadingMessages =
    {
        "正在请求大模型...", "正在与广播系统建立连接...", "正在修复 JSON...",
        "海流正在推送今日事件...", "正在等待食堂阿姨确认库存...", "模型输出格式校验中...",
    };

    public override void _Ready()
    {
        _statusLabel = GetNode<Label>("Panel/VBox/StatusLabel");
        _timerLabel = GetNode<Label>("Panel/VBox/TimerLabel");
        _errorPanel = GetNode<Control>("Panel/VBox/ErrorPanel");
        _errorTitle = _errorPanel.GetNode<Label>("ErrorVBox/ErrorTitle");
        _errorMessage = _errorPanel.GetNode<Label>("ErrorVBox/ErrorMessage");
        _errorDetail = _errorPanel.GetNode<RichTextLabel>("ErrorVBox/ErrorDetail");
        _retryBtn = _errorPanel.GetNode<Button>("ErrorVBox/BtnRow/RetryBtn");
        _coverBtn = _errorPanel.GetNode<Button>("ErrorVBox/BtnRow/CoverBtn");
        _slowWarning = GetNode<Control>("Panel/VBox/SlowWarning");

        _retryBtn.Pressed += OnRetry;
        _coverBtn.Pressed += OnCover;

        _startTime = Time.GetTicksMsec() / 1000f;

        var gs = GameState.Instance!;
        gs.ScreenChanged += OnScreenChanged;
        gs.LoadingFailed += OnLoadingFailed;

        _statusLabel.Text = LoadingMessages[new Random().Next(LoadingMessages.Length)];

        GetTree().CreateTimer(0.8f).Timeout += () => _canProceed = true;
        GetTree().CreateTimer(30f).Timeout += () => _slowWarning.Visible = true;
        GetTree().CreateTimer(0.5f).Timeout += UpdateTimer;
    }

    public override void _Process(double delta)
    {
        if (_canProceed && GameState.Instance?.CurrentScreen == "main")
            GetTree().CallDeferred("change_scene_to_file", "res://scenes/main_game.tscn");
    }

    private void UpdateTimer()
    {
        if (!IsInsideTree()) return;
        var elapsed = Time.GetTicksMsec() / 1000f - _startTime;
        _timerLabel.Text = $"已等待 {elapsed:F1}s";
        GetTree().CreateTimer(0.5f).Timeout += UpdateTimer;
    }

    private void OnLoadingFailed(string title, string message, string detail)
    {
        _errorPanel.Visible = true;
        _retryBtn.Disabled = false;
        _errorTitle.Text = title;
        _errorMessage.Text = BuildFriendlyError(message, detail);
        _errorDetail.Text = detail;
    }

    private static string BuildFriendlyError(string message, string detail)
    {
        var combined = $"{message}\n{detail}".ToLowerInvariant();
        if (combined.Contains("timeout")) return "请求超时，可重试。";
        if (combined.Contains("json") || combined.Contains("parse")) return "模型输出格式不可修复，请重试。";
        return message;
    }

    private void OnRetry()
    {
        _startTime = Time.GetTicksMsec() / 1000f;
        _errorPanel.Visible = false;
        _slowWarning.Visible = false;
        _retryBtn.Disabled = true;
        _statusLabel.Text = "正在重试大模型请求...";
        var gs = GameState.Instance!;
        gs.RetryLoading();
    }

    private void OnCover() => GameState.Instance!.ShowCover();

    private void OnScreenChanged(string screen)
    {
        if (screen == "cover")
            GetTree().CallDeferred("change_scene_to_file", "res://scenes/cover_screen.tscn");
    }

    public override void _ExitTree()
    {
        if (GameState.Instance is { } gs)
        {
            gs.ScreenChanged -= OnScreenChanged;
            gs.LoadingFailed -= OnLoadingFailed;
        }
    }
}

using Godot;
using DeepSea.Autoload;
using DeepSea.Engine;
using DeepSea.Types;
using DeepSea.UI.Overlays;

namespace DeepSea.Scenes;

public partial class MainGame : Control
{
    private Label _dayLabel = null!, _foodLabel = null!, _waterLabel = null!, _medkitLabel = null!, _expeditionLabel = null!;
    private Label _loadoutLabel = null!, _eventDebugLabel = null!;
    private HBoxContainer _phaseBar = null!;
    private Button _coverBtn = null!;
    private HBoxContainer _characterRow = null!;
    private Control _detailPanel = null!;
    private Label _detailName = null!;
    private RichTextLabel _detailStats = null!;
    private HBoxContainer _petRow = null!;
    private Control _overlayMask = null!;
    private Control _overlayDiary = null!, _overlayBag = null!, _overlaySupply = null!, _overlayExpedition = null!, _overlayEvent = null!, _overlayGameOver = null!;
    private Button _diaryBtn = null!;
    private readonly Dictionary<string, Texture2D> _portraitTextures = new();

    public override void _Ready()
    {
        // HUD
        var hudBar = GetNode<PanelContainer>("HudBar");
        var hudVBox = hudBar.GetNode<VBoxContainer>("HudVBox");
        var topRow = hudVBox.GetNode<HBoxContainer>("TopRow");
        var titleVBox = topRow.GetNode<VBoxContainer>("TitleVBox");
        _dayLabel = titleVBox.GetNode<Label>("DayLabel");
        var resBox = topRow.GetNode<HBoxContainer>("Resources");
        _foodLabel = resBox.GetNode<Label>("FoodLabel");
        _waterLabel = resBox.GetNode<Label>("WaterLabel");
        _medkitLabel = resBox.GetNode<Label>("MedkitLabel");
        _expeditionLabel = resBox.GetNode<Label>("ExpeditionLabel");

        var bottomRow = hudVBox.GetNode<HBoxContainer>("BottomRow");
        _phaseBar = bottomRow.GetNode<HBoxContainer>("PhaseBar");
        _loadoutLabel = bottomRow.GetNode<Label>("LoadoutLabel");
        _eventDebugLabel = bottomRow.GetNode<Label>("EventDebugLabel");
        _coverBtn = bottomRow.GetNode<Button>("CoverBtn");
        bottomRow.GetNode<Button>("DebugBtn").Pressed += () => GameState.Instance?.ToggleDebug();

        _coverBtn.Pressed += () => GameState.Instance?.ShowCover();

        // Character row
        _characterRow = GetNode<HBoxContainer>("CharacterRow");

        // Detail panel
        _detailPanel = GetNode<Control>("DetailPanel");
        _detailName = _detailPanel.GetNode<Label>("DetailVBox/NameLabel");
        _detailStats = _detailPanel.GetNode<RichTextLabel>("DetailVBox/StatsLabel");
        _detailPanel.GetNode<Button>("DetailVBox/CloseBtn").Pressed += () => GameState.Instance?.SelectCharacter(null);

        // Footer
        var footer = GetNode<HBoxContainer>("Footer");
        footer.GetNode<Button>("BagBtn").Pressed += () => GameState.Instance?.OpenOverlay(GameOverlay.Bag);
        _petRow = footer.GetNode<HBoxContainer>("PetRow");

        // Overlays
        _overlayMask = GetNode<Control>("OverlayMask");
        _overlayDiary = _overlayMask.GetNode<Control>("DiaryOverlay");
        _overlayBag = _overlayMask.GetNode<Control>("BagOverlay");
        _overlaySupply = _overlayMask.GetNode<Control>("SupplyOverlay");
        _overlayExpedition = _overlayMask.GetNode<Control>("ExpeditionOverlay");
        _overlayEvent = _overlayMask.GetNode<Control>("EventOverlay");
        _overlayGameOver = _overlayMask.GetNode<Control>("GameOverOverlay");

        // Overlay close buttons
        _overlayDiary.GetNode<Button>("DiaryVBox/BtnRow/DiaryCloseBtn").Pressed += () => GameState.Instance?.CloseOverlay();
        _overlayBag.GetNode<Button>("BagVBox/BagCloseBtn").Pressed += () => GameState.Instance?.CloseOverlay();

        // Diary continue
        _overlayDiary.GetNode<Button>("DiaryVBox/BtnRow/ContinueBtn").Pressed += () => GameState.Instance?.GoToSupply();

        // Supply confirm — collect selections from supply overlay UI
        _overlaySupply.GetNode<Button>("SupplyVBox/SupplyConfirmBtn").Pressed += () =>
            GameState.Instance?.ConfirmSupply(SupplyOverlay.CollectSelections(_overlaySupply));

        // Expedition buttons handled dynamically by ExpeditionOverlay.Refresh()

        // GameOver buttons
        _overlayGameOver.GetNode<Button>("GameOverVBox/EndingBtnRow/RestartBtn").Pressed += () => GameState.Instance?.StartNewGame();
        _overlayGameOver.GetNode<Button>("GameOverVBox/EndingBtnRow/CoverBtn").Pressed += () => GameState.Instance?.ShowCover();

        // Diary corner
        _diaryBtn = GetNode<Button>("DiaryCornerBtn");
        _diaryBtn.Pressed += () => GameState.Instance?.OpenOverlay(GameOverlay.Diary);

        LoadPortraitTextures();

        var gs = GameState.Instance!;
        gs.StateChanged += RefreshAll;
        gs.StateChanged += RefreshOverlay;
        gs.PhaseChanged += phase => RefreshPhaseBar((GamePhase)(int)phase);
        gs.ResourcesChanged += RefreshResources;
        gs.OverlayOpened += _ => RefreshOverlay();
        gs.CharacterSelected += _ => RefreshDetailPanel();
        gs.ScreenChanged += s =>
        {
            if (s == "cover")
                GetTree().CallDeferred("change_scene_to_file", "res://scenes/cover_screen.tscn");
            else if (s == "loading")
                GetTree().CallDeferred("change_scene_to_file", "res://scenes/loading_screen.tscn");
        };

        RefreshAll();
        RefreshOverlay();
    }

    public override void _ExitTree()
    {
        if (GameState.Instance is { } gs)
        {
            gs.StateChanged -= RefreshAll;
            gs.StateChanged -= RefreshOverlay;
        }
    }
}


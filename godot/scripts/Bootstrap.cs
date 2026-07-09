using Godot;
using DeepSea.Autoload;
using DeepSea.Engine;
using DeepSea.Types;

namespace DeepSea;

public partial class Bootstrap : Control
{
    private RichTextLabel _summaryNode = null!;
    private Label _statusNode = null!;
    private LineEdit _freeTextInput = null!;

    public override void _Ready()
    {
        _summaryNode = GetNode<RichTextLabel>("Summary");
        _statusNode = GetNode<Label>("Status");
        _freeTextInput = GetNode<LineEdit>("FreeTextInput");

        GetNode<Button>("Actions/NewGameButton").Pressed += HandleNewGame;
        GetNode<Button>("Actions/LoadButton").Pressed += HandleLoad;
        GetNode<Button>("Actions/SaveButton").Pressed += HandleSave;
        GetNode<Button>("Actions/LlmLoadoutButton").Pressed += HandleLlmLoadout;
        GetNode<Button>("Actions/SupplyButton").Pressed += HandleSupply;
        GetNode<Button>("Actions/ExpeditionButton").Pressed += HandleExpedition;
        GetNode<Button>("Actions/EventButton").Pressed += HandleEvent;
        GetNode<Button>("Actions/ResolveButton").Pressed += HandleResolve;
        GetNode<Button>("Actions/FreeTextEventButton").Pressed += HandleFreeTextEvent;
        GetNode<Button>("Actions/PreviewFreeTextButton").Pressed += HandlePreviewFreeText;
        GetNode<Button>("Actions/ConfirmFreeTextButton").Pressed += HandleConfirmFreeText;
        GetNode<Button>("Actions/AdvanceDayButton").Pressed += HandleAdvance;

        var gs = GameState.Instance!;
        gs.StateChanged += () => RefreshView("状态已更新");
        gs.ScreenChanged += s => _statusNode.Text = $"Screen: {s}";
        if (gs.Game is null) gs.Game = GameEngine.CreateInitialGame(LlmMode.Enabled);
        RefreshView("Godot 调试面板已启动");
    }

    private void HandleNewGame() { GameState.Instance!.StartNewGame(); _statusNode.Text = "正在创建新游戏..."; }
    private void HandleLoad() { GameState.Instance!.LoadFromSave(); _statusNode.Text = "正在读档..."; }

    private void HandleSave()
    {
        var gs = GameState.Instance!;
        if (gs.Game is not null) SaveManager.Instance?.SaveGame(gs.Game);
        RefreshView("已保存");
    }

    private async void HandleLlmLoadout()
    {
        try
        {
            var (items, pet, _) = await (LLMService.Instance?.GenerateInitialLoadout()
                ?? Task.FromResult((new List<string>(), new PetState(), new List<EndingLineState>())));
            RefreshView($"LLM 开局：{string.Join("、", items.Take(3))} / 宠物 {pet.Name}");
        }
        catch (Exception e) { RefreshView($"LLM 失败：{e.Message}"); }
    }

    private void HandleSupply()
    {
        var gs = GameState.Instance!;
        var game = gs.Game ?? GameEngine.CreateInitialGame(LlmMode.Enabled);
        var sel = new Dictionary<string, SupplyChoice>();
        foreach (var c in GetHome(game)) sel[c.Id] = new SupplyChoice { Food = game.Resources.Food > 0, Water = game.Resources.Water > 0, Medkit = game.Resources.Medkit && c.Sick >= 2 && c.State != CharacterLocation.Mad };
        gs.Game = GameEngine.ApplySupplySelection(game, sel);
        gs.Game.Phase = GamePhase.Supply; gs.Game.Ui.ActiveOverlay = GameOverlay.Supply;
        gs.EmitSignal(GameState.SignalName.StateChanged);
        RefreshView("已分配物资");
    }

    private void HandleExpedition()
    {
        var gs = GameState.Instance!;
        var game = gs.Game ?? GameEngine.CreateInitialGame(LlmMode.Enabled);
        var candidate = GetHome(game).FirstOrDefault(c => c.Id == "tiezhu") ?? GetHome(game).FirstOrDefault();
        gs.Game = GameEngine.ApplyExpeditionPlan(game, new ExpeditionPlan { Enabled = candidate is not null, CharacterId = candidate?.Id, ItemIds = game.Inventory.Items.Where(i => i.Owned).Take(2).Select(i => i.Id).ToList() });
        gs.Game.Phase = GamePhase.Expedition; gs.Game.Ui.ActiveOverlay = GameOverlay.Expedition;
        gs.EmitSignal(GameState.SignalName.StateChanged);
        RefreshView("已派探索");
    }

    private void HandleEvent() { GameState.Instance!.OpenCurrentEvent(); RefreshView("已打开事件"); }
    private void HandleResolve() { GameState.Instance!.ResolveCurrentEventChoice(); RefreshView("已执行选项"); }

    private void HandleFreeTextEvent()
    {
        var gs = GameState.Instance!;
        var game = gs.Game ?? GameEngine.CreateInitialGame(LlmMode.Enabled);
        game.CurrentEvent = new ActiveEvent { Id = $"ft_{game.Day}", Title = "广播要求你用一句话稳定全校", Description = "资源紧张，广播室只给你 50 个字。", Category = EventCategory.Character, InteractionType = InteractionType.ResourcePick, Tags = new List<string> { "自由文本", "广播" }, Choices = new List<EventChoice>() };
        game.Phase = GamePhase.Event; game.Ui.ActiveOverlay = GameOverlay.Event; game.Ui.FreeTextJudgement = null;
        gs.Game = game;
        gs.EmitSignal(GameState.SignalName.StateChanged);
        RefreshView("自由文本事件已打开");
    }

    private void HandlePreviewFreeText()
    {
        var gs = GameState.Instance!;
        var game = gs.Game ?? GameEngine.CreateInitialGame(LlmMode.Enabled);
        var input = _freeTextInput.Text; var has = !string.IsNullOrWhiteSpace(input.Trim());
        game.Ui.FreeTextJudgement = new FreeTextJudgement { Passed = has, Narrative = has ? $"你对广播说：{input.Trim()}。混乱退后了一步。" : "你沉默了，只剩下电流声。", ResourcePreserved = new ResourcePreservedState { Food = true, Water = true, Medkit = true }, SideEffects = new FreeTextSideEffects { ResourceDelta = new Dictionary<string, int> { ["food"] = has ? 0 : -1 }, CharacterEffects = new List<CharacterEffect> { new() { Target = "all_home", Mood = has ? 1 : -1 } } }, TriggersChain = input.Contains("广播"), Chain = input.Contains("广播") ? new FreeTextChainInfo { ArcId = "broadcast", Theme = "广播觉醒", MaxDays = 3 } : null };
        gs.Game = game;
        gs.EmitSignal(GameState.SignalName.StateChanged);
        RefreshView("已生成示例裁定");
    }

    private void HandleConfirmFreeText()
    {
        var gs = GameState.Instance!;
        if (gs.Game is not null) { gs.Game = GameEngine.ResolveFreeTextJudgement(gs.Game, _freeTextInput.Text); gs.EmitSignal(GameState.SignalName.StateChanged); }
        RefreshView("已确认裁定并推进");
    }

    private void HandleAdvance() { GameState.Instance!.AdvanceDay(); RefreshView("已推进一天"); }

    private static List<CharacterState> GetHome(GameStateData g) => GameEngine.GetHomeCharacters(g);

    private void RefreshView(string status)
    {
        _statusNode.Text = status;
        var game = GameState.Instance?.Game;
        if (game is null) { _summaryNode.Text = "[b]无状态[/b]\n点击「新建游戏」。"; return; }

        var chars = string.Join("\n", game.Characters.Select(c => $"- {c.Name}/{c.Title} HP{c.Health} M{c.Mood} [{c.State}]"));
        var inv = string.Join("、", game.Inventory.Items.Where(i => i.Owned).Select(i => i.Name));
        var pets = string.Join("、", game.Pets.Select(p => p.Name));
        var llm = LLMService.Instance?.GetStatusSummary() ?? "?";
        var hl = game.Report.Highlights.Count == 0 ? "无" : string.Join("\n", game.Report.Highlights.Select(h => $"- {h}"));
        var ev = game.CurrentEvent is null ? "无事件" : $"[b]{game.CurrentEvent.Title}[/b]\n{game.CurrentEvent.Description}\n选项：{string.Join(" / ", game.CurrentEvent.Choices.Select(c => string.IsNullOrWhiteSpace(c.DisabledReason) ? c.Label : $"{c.Label}({c.DisabledReason})"))}";
        var hist = game.History.Count == 0 ? "无" : string.Join("\n", game.History.TakeLast(3).Select(h => $"- D{h.Day} {h.Title} → {h.Result}"));

        _summaryNode.Text = string.Join("\n\n", new[] { $"[b]Day {game.Day}[/b] Phase={game.Phase} Screen={GameState.Instance!.CurrentScreen}", $"[b]资源[/b] F{game.Resources.Food} W{game.Resources.Water} Mkt{(game.Resources.Medkit ? "有" : "无")}", $"[b]角色[/b]\n{chars}", $"[b]道具[/b]\n{inv}", $"[b]宠物[/b]\n{pets}", $"[b]日报[/b]\n{game.Report.Summary}\n{hl}", $"[b]事件[/b]\n{ev}", $"[b]历史[/b]\n{hist}", $"[b]服务[/b]\nLLM={llm}" });
    }
}

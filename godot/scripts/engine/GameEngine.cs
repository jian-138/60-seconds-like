using DeepSea.Data;
using DeepSea.Types;

namespace DeepSea.Engine;

public static partial class GameEngine
{
    private const int MaxStat = 6;
    private const int MaxMood = 3;
    private const int MaxResource = 10;
    private const int PetThreshold = 100;
    private const int ResourcePortionsPerPack = 3;
    private const int EndingThreshold = 10;

    public static int ClampStat(int v) => Math.Max(0, Math.Min(MaxStat, v));
    public static int ClampMood(int v) => Math.Max(0, Math.Min(MaxMood, v));
    public static int ClampResource(int v) => Math.Max(0, Math.Min(MaxResource, v));
    public static int ClampEnding(int v) => Math.Max(0, Math.Min(EndingThreshold, v));

    public static string FormatResourceStock(string resource, int amount)
    {
        var packLabel = resource == "food" ? "罐" : "瓶";
        var displayLabel = resource == "food" ? "食物" : "饮水";
        var packCount = (int)Math.Ceiling(amount / (double)ResourcePortionsPerPack);
        return $"{displayLabel} {amount} 份{(packCount > 0 ? $"（约 {packCount} {packLabel}）" : "")}";
    }

    public static string GetMoodText(int mood) => mood switch { >= 3 => "心态稳定", 2 => "情绪低落", 1 => "濒临崩溃", _ => "精神失控" };

    public static string GetCharacterConditionText(CharacterState c)
    {
        var h = c.Hunger >= 5 ? "状态良好" : c.Hunger >= 3 ? "有些饿了" : c.Hunger >= 1 ? "非常饥饿" : "濒危";
        var t = c.Thirst >= 5 ? "水分稳定" : c.Thirst >= 3 ? "开始缺水" : c.Thirst >= 1 ? "严重缺水" : "濒危";
        var he = c.Sick >= 4 ? "感染严重" : c.Health >= 5 ? "身体稳定" : "状态不佳";
        return string.Join(" / ", new[] { h, t, GetMoodText(c.Mood), he });
    }

    public static List<CharacterState> GetLivingCharacters(GameStateData s) =>
        s.Characters.Where(c => c.State != CharacterLocation.Dead).Select(CloneCharacter).ToList();

    public static List<CharacterState> GetHomeCharacters(GameStateData s) =>
        s.Characters.Where(c => c.State == CharacterLocation.Home || c.State == CharacterLocation.Mad).Select(CloneCharacter).ToList();

    public static List<string> GetInventoryItems(GameStateData s) =>
        s.Inventory.Items.Where(IsItemAvailable).Select(i => i.Name).ToList();

    public static List<InventoryItem> GetResourcePickItemCandidates(GameStateData s) =>
        s.Inventory.Items
            .Where(IsItemAvailable)
            .Where(i => i.Kind is "random" or "fixed" or "medical")
            .OrderBy(i => i.Kind == "random" ? 0 : i.Kind == "medical" ? 1 : 2)
            .ThenBy(i => i.AcquiredDay ?? 0)
            .ThenBy(i => i.Name)
            .ToList();

    public static List<InventoryItem> GetInventoryRewardCandidates(GameStateData s) =>
        s.Inventory.Items
            .Where(i => !i.Owned && i.Kind == "random" && !i.Consumed && !i.CarriedAway)
            .OrderBy(i => i.AcquiredDay ?? int.MaxValue)
            .ThenBy(i => i.Name)
            .ToList();

    public static List<InventoryItem> GetTradeCandidates(GameStateData s) =>
        s.Inventory.Items
            .Where(IsItemAvailable)
            .Where(i => i.Kind is not ("fixed" or "medical"))
            .OrderBy(i => i.AcquiredDay ?? 0)
            .ThenBy(i => i.Name)
            .ToList();

    public static List<InventoryItem> GetSpecialItemCandidates(GameStateData s) =>
        s.Inventory.Items
            .Where(IsItemAvailable)
            .Where(i => i.Kind == "random")
            .OrderBy(i => i.AcquiredDay ?? 0)
            .ThenBy(i => i.Name)
            .ToList();

    public static double GetSeaMonsterCrisisChance(int day)
    {
        if (day < GameBalance.SeaMonsterStartDay) return 0;
        var periods = (day - GameBalance.SeaMonsterStartDay) / GameBalance.SeaMonsterChancePeriodDays;
        return Math.Min(1, GameBalance.SeaMonsterBaseChance + periods * GameBalance.SeaMonsterChanceStep);
    }

    public static bool ShouldTriggerSeaMonsterCrisis(GameStateData state) =>
        state.Day >= GameBalance.SeaMonsterStartDay &&
        Random.Shared.NextDouble() < GetSeaMonsterCrisisChance(state.Day);

    public static string BuildDebugSnapshot(GameStateData state)
    {
        var snap = new { day = state.Day, phase = state.Phase.ToString(), teacher = state.SelectedTeacherType?.ToString(), resources = state.Resources, study = state.StudyState, pendingExam = state.PendingExamResult, pendingExile = state.PendingExileRequired, expedition = state.Expedition, endings = state.Endings, inventory = state.Inventory.Items, characters = state.Characters.Select(c => new { id = c.Id, name = c.Name, role = c.RoleType.ToString(), teacherType = c.TeacherType?.ToString(), state = c.State.ToString(), removalCause = c.RemovalCause.ToString(), health = c.Health, hunger = c.Hunger, thirst = c.Thirst, sick = c.Sick, mood = c.Mood }), pets = state.Pets, lastHistory = state.History.TakeLast(3), dayEventDebug = state.DayEventDebug, narrativeChain = state.NarrativeChain };
        return System.Text.Json.JsonSerializer.Serialize(snap, new System.Text.Json.JsonSerializerOptions { WriteIndented = true });
    }

    private static void NormalizeCharacter(CharacterState c)
    {
        c.Health = ClampStat(c.Health); c.Hunger = ClampStat(c.Hunger); c.Thirst = ClampStat(c.Thirst); c.Sick = ClampStat(c.Sick); c.Mood = ClampMood(c.Mood);
        if (c.Health <= 0 || c.Hunger <= 0 || c.Thirst <= 0 || c.Sick >= MaxStat)
        {
            c.Health = 0;
            c.State = CharacterLocation.Dead;
            c.Mood = 0;
            if (c.RemovalCause == RemovalCause.None) c.RemovalCause = RemovalCause.Death;
            return;
        }
        if (c.State != CharacterLocation.Away) c.State = c.Mood > 0 ? CharacterLocation.Home : CharacterLocation.Mad;
    }

    private static void ApplyCharacterEffect(List<CharacterState> characters, CharacterEffect effect)
    {
        var targets = effect.Target switch
        {
            "all_home" => characters.Where(c => c.State == CharacterLocation.Home || c.State == CharacterLocation.Mad).ToList(),
            "specific" => characters.Where(c => c.Id == effect.CharacterId).ToList(),
            _ => characters.Where(c => c.State == CharacterLocation.Home || c.State == CharacterLocation.Mad).Take(1).ToList(),
        };
        foreach (var t in targets)
        {
            t.Health = ClampStat(t.Health + (effect.Health ?? 0)); t.Hunger = ClampStat(t.Hunger + (effect.Hunger ?? 0)); t.Thirst = ClampStat(t.Thirst + (effect.Thirst ?? 0)); t.Sick = ClampStat(t.Sick + (effect.Sick ?? 0));
            if (effect.Mood.HasValue) t.Mood = ClampMood(t.Mood + effect.Mood.Value);
            if (effect.Mutated.HasValue) t.IsMutated = effect.Mutated.Value;
        }
    }

    private static void ApplyInventoryChanges(GameStateData state, List<InventoryItem> items, List<string> add, List<string> remove)
    {
        foreach (var n in remove)
            SetInventoryOwnership(items, n, false, "已消耗", state.Day, consumed: true);

        foreach (var n in add)
            AddUniqueInventoryReward(state, items, n, $"第 {state.Day} 天事件获得");
    }

    private static void AddUniqueInventoryReward(GameStateData state, List<InventoryItem> items, string name, string sourceLabel)
    {
        var existing = items.FirstOrDefault(i => i.Name == name);
        if (existing is not null && existing.Unique && !existing.Consumed)
        {
            if (state.Resources.Food <= state.Resources.Water)
                state.Resources.Food = ClampResource(state.Resources.Food + 1);
            else
                state.Resources.Water = ClampResource(state.Resources.Water + 1);
            return;
        }

        SetInventoryOwnership(items, name, true, sourceLabel, state.Day);
    }

    private static void SetInventoryOwnership(
        List<InventoryItem> items,
        string name,
        bool owned,
        string? sourceLabel = null,
        int? acquiredDay = null,
        bool damaged = false,
        bool consumed = false,
        bool carriedAway = false)
    {
        var f = items.FirstOrDefault(i => i.Name == name);
        if (f is not null)
        {
            f.Owned = owned;
            f.Usable = owned && !damaged && !consumed && !carriedAway;
            f.Damaged = damaged;
            f.Consumed = consumed;
            f.CarriedAway = carriedAway;
            if (!string.IsNullOrWhiteSpace(sourceLabel)) f.SourceLabel = sourceLabel;
            if (acquiredDay.HasValue) f.AcquiredDay = acquiredDay;
            return;
        }

        var item = BootstrapData.BuildInventoryItem(name, owned, name == "高考试卷" ? "fixed" : name == "医疗箱" ? "medical" : "random", sourceLabel: sourceLabel ?? (owned ? "初始获得" : "尚未获得"), acquiredDay: acquiredDay);
        item.Usable = owned && !damaged && !consumed && !carriedAway;
        item.Damaged = damaged;
        item.Consumed = consumed;
        item.CarriedAway = carriedAway;
        items.Add(item);
    }

    private static bool IsItemAvailable(InventoryItem item) =>
        item.Owned && item.Usable && !item.Damaged && !item.Consumed && !item.CarriedAway;

    private static bool IsMedicalItemName(string name) => name is "医疗箱" or "医疗包";

    private static string? GetChoiceDisabledReason(GameStateData s, EventChoice choice)
    {
        var o = s.Inventory.Items.Where(IsItemAvailable).Select(i => i.Name).ToHashSet();
        if (!string.IsNullOrWhiteSpace(choice.RequiredItem) && !o.Contains(choice.RequiredItem)) return $"缺少 {choice.RequiredItem}";
        var missingRemovedItem = choice.InventoryRemove.FirstOrDefault(name => !o.Contains(name));
        if (!string.IsNullOrWhiteSpace(missingRemovedItem)) return $"缺少 {missingRemovedItem}";
        if (choice.ConsumesResource == "food" && s.Resources.Food < 1) return "食物不足";
        if (choice.ConsumesResource == "water" && s.Resources.Water < 1) return "饮水不足";
        if (choice.ConsumesResource == "medkit" && !s.Resources.Medkit) return "医疗箱不足";
        if (choice.ConsumesResource == "trade_item" && !GetTradeCandidates(s).Any()) return "没有可交易物";
        return null;
    }
}

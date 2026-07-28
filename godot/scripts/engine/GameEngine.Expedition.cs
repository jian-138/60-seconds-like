using DeepSea.Data;
using DeepSea.Types;

namespace DeepSea.Engine;

public static partial class GameEngine
{
    public static GameStateData ApplyExpeditionPlan(GameStateData state, ExpeditionPlan plan)
    {
        if (state.Expedition?.Active == true || state.ExpeditionPrepared) return state;

        var next = CloneState(state);
        next.ExpeditionPrepared = false;
        next.Expedition = null;

        if (!plan.Enabled || string.IsNullOrWhiteSpace(plan.CharacterId)) return next;

        EnsureStudyState(next);
        var explorer = next.Characters.FirstOrDefault(c => c.Id == plan.CharacterId);
        if (explorer is null || !CanStudentExploreToday(next, explorer)) return next;

        var carriedItems = plan.ItemIds
            .Take(2)
            .Select(id => next.Inventory.Items.FirstOrDefault(i => i.Id == id && IsItemAvailable(i)))
            .Where(i => i is not null)
            .Select(i => i!)
            .ToList();

        next.Expedition = new ExpeditionState
        {
            Active = false,
            CharacterId = explorer.Id,
            ItemIds = carriedItems.Select(i => i.Id).ToList(),
            BiologyFieldObservation = next.SelectedTeacherType == TeacherType.Biology && plan.BiologyFieldObservation,
        };
        next.ExpeditionPrepared = true;
        return next;
    }

    public static GameStateData StartPreparedExpedition(GameStateData state, List<string> highlights)
    {
        if (!state.ExpeditionPrepared || state.Expedition is null || state.Expedition.Active)
            return state;

        var next = CloneState(state);
        var prepared = next.Expedition!;
        var explorer = next.Characters.FirstOrDefault(c => c.Id == prepared.CharacterId);
        if (explorer is null || explorer.RoleType != RoleType.Student || explorer.State != CharacterLocation.Home)
        {
            next.ExpeditionPrepared = false;
            next.Expedition = null;
            highlights.Add("原定探索者已经无法出发，昨天的探索准备作废。");
            return next;
        }

        var carriedItems = prepared.ItemIds
            .Take(2)
            .Select(id => next.Inventory.Items.FirstOrDefault(i => i.Id == id && IsItemAvailable(i)))
            .Where(i => i is not null)
            .Select(i => i!)
            .ToList();

        foreach (var item in carriedItems)
            SetInventoryOwnership(next.Inventory.Items, item.Name, false, "外出携带中", next.Day, carriedAway: true);

        var hasBiologyFieldObservation =
            next.SelectedTeacherType == TeacherType.Biology && prepared.BiologyFieldObservation;

        explorer.State = CharacterLocation.Away;
        prepared.Active = true;
        prepared.ItemIds = carriedItems.Select(i => i.Id).ToList();
        prepared.ReturnDay = next.Day + 4;
        prepared.RiskBonus = hasBiologyFieldObservation ? GameBalance.StudyBiologyRiskBonus : 0;
        prepared.RewardBonus = (hasBiologyFieldObservation ? GameBalance.StudyBiologyRewardBonus : 0) + carriedItems.Count;
        prepared.ReviewRewardOnReturn = hasBiologyFieldObservation ? GameBalance.StudyBiologyFieldReview : 0;
        prepared.ItemFindAttempts = hasBiologyFieldObservation ? 2 : 1;
        next.ExpeditionPrepared = false;

        highlights.Add($"{explorer.Name} 按照昨天的安排出发探索，预计第 {prepared.ReturnDay} 天返回。");
        if (hasBiologyFieldObservation)
            highlights.Add("顾迟的生物考察指导已生效：本次探索风险降低，归来后会带回额外观察记录。");
        return next;
    }

    private static GameStateData ResolveExpedition(GameStateData state, List<string> highlights)
    {
        if (state.Expedition is null || !state.Expedition.Active || state.Expedition.ReturnDay > state.Day)
            return state;

        var next = CloneState(state);
        var explorer = next.Characters.FirstOrDefault(c => c.Id == state.Expedition.CharacterId);
        next.Expedition = null;
        if (explorer is null) return next;

        var riskRoll = Random.Shared.NextDouble() + state.Expedition.RiskBonus;
        if (riskRoll > 0.92)
        {
            explorer.State = CharacterLocation.Dead;
            explorer.Health = 0;
            if (explorer.RemovalCause == RemovalCause.None) explorer.RemovalCause = RemovalCause.Death;
            MarkExpeditionItemsLost(next.Inventory.Items, state.Expedition.ItemIds, state.Day);
            highlights.Add($"{explorer.Name} 的探索没有返回，走廊尽头只剩下一串气泡。");
            return next;
        }

        explorer.State = explorer.Mood > 0 ? CharacterLocation.Home : CharacterLocation.Mad;
        EnsureStudyState(next);
        var reviewRewardOnReturn = Math.Max(0, state.Expedition.ReviewRewardOnReturn);
        var hadBiologyFieldObservation = reviewRewardOnReturn > 0;
        var baseRewardBonus = (hadBiologyFieldObservation ? GameBalance.StudyBiologyRewardBonus : 0) + state.Expedition.ItemIds.Count;
        var eventRewardBonus = Math.Max(0, state.Expedition.RewardBonus - baseRewardBonus);
        var foodGain = Random.Shared.Next(
                GameBalance.ExpeditionFoodMin,
                GameBalance.ExpeditionFoodMax + 1)
            + (hadBiologyFieldObservation ? GameBalance.StudyBiologyRewardBonus : 0)
            + eventRewardBonus;
        var waterGain = Random.Shared.Next(
                GameBalance.ExpeditionWaterMin,
                GameBalance.ExpeditionWaterMax + 1)
            + (hadBiologyFieldObservation ? GameBalance.StudyBiologyRewardBonus : 0)
            + eventRewardBonus;
        var maTengBonusTriggered =
            explorer.Id == BootstrapData.MaTengId &&
            Random.Shared.NextDouble() < GameBalance.MaTengExpeditionBonusChance;
        if (maTengBonusTriggered)
        {
            foodGain = (int)Math.Ceiling(foodGain * GameBalance.MaTengExpeditionRewardMultiplier);
            waterGain = (int)Math.Ceiling(waterGain * GameBalance.MaTengExpeditionRewardMultiplier);
            highlights.Add($"{explorer.Name} 的探索任务触发额外收获，本次物资增加 50%。");
        }
        next.Resources.Food = ClampResource(next.Resources.Food + foodGain);
        next.Resources.Water = ClampResource(next.Resources.Water + waterGain);
        ReturnExpeditionItems(next.Inventory.Items, state.Expedition.ItemIds, state.Day);
        var findAttempts = Math.Max(1, state.Expedition.ItemFindAttempts);
        for (var attempt = 0; attempt < findAttempts; attempt++)
            MaybeAddExpeditionItem(next, highlights);
        if (hadBiologyFieldObservation)
        {
            if (next.StudyState.Students.TryGetValue(explorer.Id, out var study))
                study.ReviewProgress = Math.Min(100, study.ReviewProgress + reviewRewardOnReturn);
            highlights.Add($"{explorer.Name} 完成了生物考察，复习进度额外增加。");
        }
        highlights.Add($"{explorer.Name} 带回了 {FormatResourceStock("food", foodGain)}，{FormatResourceStock("water", waterGain)}。");
        return next;
    }

    private static void ReturnExpeditionItems(List<InventoryItem> items, List<string> itemIds, int day)
    {
        foreach (var id in itemIds)
        {
            var item = items.FirstOrDefault(i => i.Id == id);
            if (item is null) continue;
            item.Owned = true;
            item.Usable = !item.Damaged && !item.Consumed;
            item.CarriedAway = false;
            item.SourceLabel = "探索归还";
            item.AcquiredDay = day;
        }
    }

    private static void MarkExpeditionItemsLost(List<InventoryItem> items, List<string> itemIds, int day)
    {
        foreach (var id in itemIds)
        {
            var item = items.FirstOrDefault(i => i.Id == id);
            if (item is null) continue;
            item.Owned = false;
            item.Usable = false;
            item.CarriedAway = false;
            item.Consumed = true;
            item.SourceLabel = "探索遗失";
            item.AcquiredDay = day;
        }
    }

    private static void MaybeAddExpeditionItem(GameStateData next, List<string> highlights)
    {
        var missing = next.Inventory.Items
            .Where(i => i.Kind == "random" && !i.Owned && !i.Consumed && !i.CarriedAway)
            .OrderBy(_ => Random.Shared.Next())
            .FirstOrDefault();
        if (missing is null) return;
        AddUniqueInventoryReward(next, next.Inventory.Items, missing.Name, $"第 {next.Day} 天探索获得");
        highlights.Add($"探索队还带回了「{missing.Name}」。");
    }
}

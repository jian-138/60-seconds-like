using DeepSea.Data;
using DeepSea.Types;

namespace DeepSea.Engine;

public static partial class GameEngine
{
    public static GameStateData ApplyExpeditionPlan(GameStateData state, ExpeditionPlan plan)
    {
        if (state.Expedition?.Active == true) return state;

        var next = CloneState(state);
        next.ExpeditionPrepared = false;
        next.Expedition = null;

        if (!plan.Enabled || string.IsNullOrWhiteSpace(plan.CharacterId)) return next;

        var explorer = next.Characters.FirstOrDefault(c => c.Id == plan.CharacterId);
        if (explorer is null || explorer.State != CharacterLocation.Home) return next;

        explorer.State = CharacterLocation.Away;
        var carriedItems = plan.ItemIds
            .Take(2)
            .Select(id => next.Inventory.Items.FirstOrDefault(i => i.Id == id && IsItemAvailable(i)))
            .Where(i => i is not null)
            .Select(i => i!)
            .ToList();

        foreach (var item in carriedItems)
            SetInventoryOwnership(next.Inventory.Items, item.Name, false, "外出携带中", state.Day, carriedAway: true);

        next.Expedition = new ExpeditionState
        {
            Active = true,
            CharacterId = explorer.Id,
            ItemIds = carriedItems.Select(i => i.Id).ToList(),
            ReturnDay = state.Day + 4,
            RiskBonus = explorer.Id == "tiezhu" ? -0.1 : 0,
            RewardBonus = (explorer.Id == "tiezhu" ? 1 : 0) + carriedItems.Count,
        };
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
            MarkExpeditionItemsLost(next.Inventory.Items, state.Expedition.ItemIds, state.Day);
            highlights.Add($"{explorer.Name} 的探索没有返回，走廊尽头只剩下一串气泡。");
            return next;
        }

        explorer.State = explorer.Mood > 0 ? CharacterLocation.Home : CharacterLocation.Mad;
        var isTiezhu = explorer.Id == "tiezhu";
        var baseRewardBonus = (isTiezhu ? 1 : 0) + state.Expedition.ItemIds.Count;
        var eventRewardBonus = Math.Max(0, state.Expedition.RewardBonus - baseRewardBonus);
        var foodGain = Random.Shared.Next(
                GameBalance.ExpeditionFoodMin,
                GameBalance.ExpeditionFoodMax + 1)
            + (isTiezhu ? GameBalance.TiezhuExpeditionFoodBonus : 0)
            + eventRewardBonus;
        var waterGain = Random.Shared.Next(
                GameBalance.ExpeditionWaterMin,
                GameBalance.ExpeditionWaterMax + 1)
            + (isTiezhu ? GameBalance.TiezhuExpeditionWaterBonus : 0)
            + eventRewardBonus;
        next.Resources.Food = ClampResource(next.Resources.Food + foodGain);
        next.Resources.Water = ClampResource(next.Resources.Water + waterGain);
        ReturnExpeditionItems(next.Inventory.Items, state.Expedition.ItemIds, state.Day);
        MaybeAddExpeditionItem(next, highlights);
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

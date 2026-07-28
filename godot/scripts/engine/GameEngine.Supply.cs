using DeepSea.Data;
using DeepSea.Types;

namespace DeepSea.Engine;

public static partial class GameEngine
{
    public static GameStateData ApplySupplySelection(GameStateData state, Dictionary<string, SupplyChoice> selection)
    {
        var next = CloneState(state);
        foreach (var character in next.Characters)
        {
            if (character.State == CharacterLocation.Dead || character.State == CharacterLocation.Away) continue;
            if (!selection.TryGetValue(character.Id, out var current)) continue;

            if (current.Food && next.Resources.Food > 0)
            {
                var preserveFood = character.Id == BootstrapData.ZhouMoId &&
                    Random.Shared.NextDouble() < GameBalance.ZhouMoSupplyPreserveChance;
                if (!preserveFood) next.Resources.Food -= 1;
                else next.PendingSystemHighlights.Add("周默的资源任务触发：这份食物分配后仍然留在库存里。");
                character.Hunger = ClampStat(character.Hunger + 2);
                character.Sick = ClampStat(character.Sick - 1);
            }

            if (current.Water && next.Resources.Water > 0)
            {
                var preserveWater = character.Id == BootstrapData.ZhouMoId &&
                    Random.Shared.NextDouble() < GameBalance.ZhouMoSupplyPreserveChance;
                if (!preserveWater) next.Resources.Water -= 1;
                else next.PendingSystemHighlights.Add("周默的资源任务触发：这份饮水分配后仍然留在库存里。");
                character.Thirst = ClampStat(character.Thirst + 2);
            }

            if (current.Medkit && next.Resources.Medkit && character.State != CharacterLocation.Mad)
            {
                var preserveMedkit = character.Id == BootstrapData.ZhouMoId &&
                    Random.Shared.NextDouble() < GameBalance.ZhouMoSupplyPreserveChance;
                if (!preserveMedkit)
                {
                    next.Resources.Medkit = false;
                    SetInventoryOwnership(next.Inventory.Items, "医疗箱", false, "已消耗", state.Day, consumed: true);
                }
                else next.PendingSystemHighlights.Add("周默的资源任务触发：医疗箱完成分配后仍然可用。");
                character.Sick = 0;
            }
        }

        next.Characters.ForEach(NormalizeCharacter);
        return next;
    }
}

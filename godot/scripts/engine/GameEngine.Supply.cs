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
                next.Resources.Food -= 1;
                character.Hunger = ClampStat(character.Hunger + 2);
                character.Sick = ClampStat(character.Sick - 1);
            }

            if (current.Water && next.Resources.Water > 0)
            {
                next.Resources.Water -= 1;
                character.Thirst = ClampStat(character.Thirst + 2);
            }

            if (current.Medkit && next.Resources.Medkit && character.State != CharacterLocation.Mad)
            {
                next.Resources.Medkit = false;
                character.Sick = 0;
                SetInventoryOwnership(next.Inventory.Items, "医疗箱", false, "已消耗", state.Day, consumed: true);
            }
        }

        next.Characters.ForEach(NormalizeCharacter);
        return next;
    }
}

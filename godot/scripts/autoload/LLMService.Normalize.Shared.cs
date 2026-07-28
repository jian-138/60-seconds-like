using System.Text.Json;
using System.Text.RegularExpressions;
using DeepSea.Types;

namespace DeepSea.Autoload;

public partial class LLMService
{
    private static JsonElement FirstElement(JsonElement parent, params string[] propertyNames)
    {
        foreach (var propertyName in propertyNames)
            if (TryGetProperty(parent, propertyName, out var value))
                return value;
        return default;
    }

    private static string? FirstText(JsonElement parent, params string[] propertyNames)
    {
        foreach (var propertyName in propertyNames)
        {
            var value = CoerceTextValue(GetElement(parent, propertyName));
            if (!string.IsNullOrWhiteSpace(value)) return value;
        }
        return null;
    }

    private static string? NormalizeResourceName(string? value)
    {
        var normalized = value?.Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(normalized)) return null;
        if (Regex.IsMatch(normalized, "food|吃|饭|粮|罐头|饼")) return "food";
        if (Regex.IsMatch(normalized, "water|水|喝|饮")) return "water";
        if (Regex.IsMatch(normalized, "medkit|医疗|急救|药|包扎")) return "medkit";
        return null;
    }

    private static EventCategory? ParseEventCategory(string? value) => NormalizeEnumString(value) switch
    {
        "HYGIENE" => EventCategory.Hygiene,
        "TRADE" => EventCategory.Trade,
        "MAP_RELATED" or "MAPRELATED" or "EXPEDITION" => EventCategory.MapRelated,
        "PET" => EventCategory.Pet,
        "DANGER" => EventCategory.Danger,
        "CHARACTER" => EventCategory.Character,
        "ENDING" => EventCategory.Ending,
        _ => null,
    };

    private static InteractionType? ParseInteractionType(string? value) => NormalizeEnumString(value) switch
    {
        "NONE" => InteractionType.None,
        "YES_NO" or "YESNO" => InteractionType.YesNo,
        "SELECT" or "ITEM_SELECT" or "ITEMSELECT" => InteractionType.Select,
        "RESOURCE_PICK" or "RESOURCEPICK" => InteractionType.ResourcePick,
        _ => null,
    };

    private static InteractionType InferInteractionTypeFromChoiceCount(int count) => count switch
    {
        <= 1 => InteractionType.None,
        2 => InteractionType.YesNo,
        3 => InteractionType.ResourcePick,
        _ => InteractionType.Select,
    };

    private static string NormalizeEnumString(string? value) =>
        string.IsNullOrWhiteSpace(value) ? string.Empty : Regex.Replace(value.Trim().ToUpperInvariant(), "[^A-Z_]", string.Empty);

    private static string NormalizeItemName(string value) => Regex.Replace(value.Trim(), "\\s+", string.Empty);

    private static string NormalizePetId(string value)
    {
        var normalized = NormalizeItemName(value);
        normalized = Regex.Replace(normalized, "[^\\w\\u4e00-\\u9fa5]", string.Empty).ToLowerInvariant();
        return string.IsNullOrWhiteSpace(normalized) ? "pet_generated" : $"pet_{normalized}";
    }

    private static bool IsForbiddenLoadoutItem(string name) =>
        Regex.IsMatch(name, "食物|食品|口粮|罐头|零食|面包|饼干|饮料|饮用水|矿泉水|牛奶|医疗|医药|药|绷带|急救包|医疗箱|试卷|宠物|活体");

    private static bool ContainsChinese(string value) => Regex.IsMatch(value, "[\\u4e00-\\u9fa5]");

    private static string? CoerceTextValue(JsonElement element) => element.ValueKind switch
    {
        JsonValueKind.String => string.IsNullOrWhiteSpace(element.GetString()) ? null : element.GetString()!.Trim(),
        JsonValueKind.Number => element.ToString(),
        JsonValueKind.True => "true",
        JsonValueKind.False => "false",
        _ => null,
    };

    private static bool? CoerceBooleanValue(JsonElement element) => element.ValueKind switch
    {
        JsonValueKind.True => true,
        JsonValueKind.False => false,
        JsonValueKind.String when bool.TryParse(element.GetString(), out var p) => p,
        JsonValueKind.String when new[] { "yes", "y", "1", "approved", "pass" }.Contains(element.GetString()?.Trim().ToLowerInvariant()) => true,
        JsonValueKind.String when new[] { "no", "n", "0", "fail", "failed" }.Contains(element.GetString()?.Trim().ToLowerInvariant()) => false,
        JsonValueKind.Number when element.TryGetInt32(out var v) => v == 1 ? true : v == 0 ? false : null,
        _ => null,
    };

    private static int? CoerceNumberValue(JsonElement element)
    {
        if (element.ValueKind == JsonValueKind.Number && element.TryGetInt32(out var n)) return n;
        if (element.ValueKind == JsonValueKind.String && int.TryParse(element.GetString(), out var p)) return p;
        return null;
    }

    private static List<string> CoerceStringArray(JsonElement element, int limit)
    {
        if (element.ValueKind == JsonValueKind.Array)
            return element.EnumerateArray().Select(CoerceTextValue).Where(i => !string.IsNullOrWhiteSpace(i)).Select(i => i!).Take(limit).ToList();
        var single = CoerceTextValue(element);
        return string.IsNullOrWhiteSpace(single) ? new List<string>() : new List<string> { single };
    }

    private static Dictionary<string, int> CoerceResourceDelta(JsonElement element)
    {
        var result = new Dictionary<string, int>();
        if (element.ValueKind != JsonValueKind.Object) return result;
        foreach (var key in new[] { "food", "water" })
        {
            var value = CoerceNumberValue(GetElement(element, key));
            if (value.HasValue) result[key] = value.Value;
        }
        return result;
    }

    private static ExpeditionDelta? CoerceExpeditionDelta(JsonElement element)
    {
        if (element.ValueKind != JsonValueKind.Object) return null;
        var riskBonus = GetDoubleValue(element, "riskBonus") ?? GetDoubleValue(element, "risk_bonus");
        var rewardBonus = CoerceNumberValue(FirstElement(element, "rewardBonus", "reward_bonus"));
        var returnDayDelta = CoerceNumberValue(FirstElement(element, "returnDayDelta", "return_day_delta"));
        if (riskBonus is null && rewardBonus is null && returnDayDelta is null) return null;
        return new ExpeditionDelta { RiskBonus = riskBonus, RewardBonus = rewardBonus, ReturnDayDelta = returnDayDelta };
    }

    private static double? GetDoubleValue(JsonElement element, string propertyName)
    {
        var value = GetElement(element, propertyName);
        if (value.ValueKind == JsonValueKind.Number && value.TryGetDouble(out var parsed)) return parsed;
        if (value.ValueKind == JsonValueKind.String && double.TryParse(value.GetString(), out var fromString)) return fromString;
        return null;
    }

    private static Dictionary<string, int> CoerceStringIntMap(JsonElement element)
    {
        var result = new Dictionary<string, int>();
        if (element.ValueKind != JsonValueKind.Object) return result;
        foreach (var property in element.EnumerateObject())
        {
            var number = CoerceNumberValue(property.Value);
            if (number.HasValue) result[property.Name] = number.Value;
        }
        return result;
    }

    private static List<CharacterEffect> CoerceCharacterEffects(JsonElement element)
    {
        if (element.ValueKind != JsonValueKind.Array) return new List<CharacterEffect>();
        var effects = new List<CharacterEffect>();
        foreach (var item in element.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object) continue;
            var target = FirstText(item, "target", "scope");
            if (target is not ("all_home" or "random_home" or "specific")) continue;
            effects.Add(new CharacterEffect
            {
                Target = target,
                CharacterId = FirstText(item, "characterId", "character_id", "id"),
                Health = CoerceNumberValue(FirstElement(item, "health", "hp")),
                Hunger = CoerceNumberValue(GetElement(item, "hunger")),
                Thirst = CoerceNumberValue(GetElement(item, "thirst")),
                Sick = CoerceNumberValue(GetElement(item, "sick")),
                Mood = CoerceNumberValue(GetElement(item, "mood")),
                Mutated = CoerceBooleanValue(FirstElement(item, "mutated", "isMutated", "is_mutated")),
            });
        }
        return effects;
    }
}


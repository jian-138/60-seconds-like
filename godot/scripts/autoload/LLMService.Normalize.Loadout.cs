using System.Text.Json;
using DeepSea.Data;
using DeepSea.Types;

namespace DeepSea.Autoload;

public partial class LLMService
{
    private static (List<string> RawItems, List<string> Items, PetState Pet, List<EndingLineState> EndingLines) NormalizeInitialLoadout(JsonElement payload)
    {
        payload = UnwrapLoadoutPayload(payload);

        var rawItems = CoerceLoadoutItems(FirstElement(payload,
            "items", "itemPool", "item_pool", "tools", "inventory", "randomItems", "random_items"), 18);

        var items = rawItems
            .Select(NormalizeItemName)
            .Where(i => !string.IsNullOrWhiteSpace(i) && !IsForbiddenLoadoutItem(i) && ContainsChinese(i))
            .Distinct()
            .Take(12)
            .ToList();

        return (rawItems, items, ExtractPet(payload), ExtractEndingLines(payload));
    }

    private static List<EndingLineState> ExtractEndingLines(JsonElement payload)
    {
        payload = UnwrapLoadoutPayload(payload);
        var result = BootstrapData.BuildDefaultEndingLines();
        var generated = CoerceEndingLines(FirstElement(payload, "storylines", "storyLines", "endingLines", "endings", "randomEndings"));

        for (var i = 0; i < BootstrapData.RandomStoryKeys.Count; i++)
        {
            var key = BootstrapData.RandomStoryKeys[i];
            var target = result.FirstOrDefault(e => e.Key == key);
            if (target is null || i >= generated.Count) continue;

            var generatedLine = generated[i];
            target.Name = generatedLine.Name;
            target.Theme = generatedLine.Theme;
            target.FinalTitle = generatedLine.FinalTitle;
            target.FinalNarrative = generatedLine.FinalNarrative;
            target.Fixed = false;
        }

        return result;
    }

    private static List<EndingLineState> CoerceEndingLines(JsonElement element)
    {
        var result = new List<EndingLineState>();
        if (element.ValueKind != JsonValueKind.Array) return result;

        foreach (var item in element.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object) continue;

            var name = NormalizeItemName(FirstText(item, "name", "title", "endingName", "ending_name") ?? "");
            var theme = FirstText(item, "theme", "direction", "hook", "summary") ?? "";
            var finalTitle = FirstText(item, "finalTitle", "final_title", "endingTitle", "ending_title") ?? "";
            var finalNarrative = FirstText(item, "finalNarrative", "final_narrative", "endingNarrative", "ending_narrative", "description") ?? "";

            if (string.IsNullOrWhiteSpace(name) || !ContainsChinese(name)) continue;
            if (IsFixedEndingName(name)) continue;
            if (string.IsNullOrWhiteSpace(theme)) theme = $"{name} 正在把学校拖向另一种结局。";
            if (string.IsNullOrWhiteSpace(finalTitle)) finalTitle = $"《{name}》";
            if (string.IsNullOrWhiteSpace(finalNarrative)) finalNarrative = $"{theme} 这条故事线抵达了终点。";

            result.Add(new EndingLineState
            {
                Name = name,
                Theme = theme,
                FinalTitle = finalTitle,
                FinalNarrative = finalNarrative,
                Fixed = false,
            });
            if (result.Count >= BootstrapData.RandomStoryKeys.Count) break;
        }

        return result;
    }

    private static bool IsFixedEndingName(string name) =>
        name.Contains("终于放假") || name.Contains("高考取消") || name.Contains("永久留校") || name.Contains("转学成功") ||
        name.Contains("全校变成海景房") || name.Contains("宠物占领学校");

    private static PetState ExtractPet(JsonElement payload)
    {
        payload = UnwrapLoadoutPayload(payload);
        var petElement = FirstElement(payload, "pet", "randomPet", "random_pet", "companion");
        var petName = NormalizeItemName(CoerceTextValue(GetElement(petElement, "name")) ?? "深海鹦鹉");
        var petDescription = CoerceTextValue(GetElement(petElement, "description")) ?? "一只不肯上课但会盯着广播灯发呆的深海宠物。";
        var petId = NormalizePetId(CoerceTextValue(GetElement(petElement, "id")) ?? petName);
        return new PetState { Id = petId, Name = petName, Description = petDescription, Adopted = false, Lost = false, Progress = 0 };
    }

    private static JsonElement UnwrapLoadoutPayload(JsonElement payload)
    {
        if (payload.ValueKind != JsonValueKind.Object) return payload;
        foreach (var key in new[] { "loadout", "initialLoadout", "initial_loadout", "startup", "data", "payload", "result" })
        {
            var inner = GetElement(payload, key);
            if (inner.ValueKind == JsonValueKind.Object)
                return UnwrapLoadoutPayload(inner);
        }
        return payload;
    }

    private static List<string> CoerceLoadoutItems(JsonElement element, int limit)
    {
        var result = new List<string>();
        if (element.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in element.EnumerateArray())
            {
                var text = CoerceTextValue(item);
                if (string.IsNullOrWhiteSpace(text) && item.ValueKind == JsonValueKind.Object)
                    text = FirstText(item, "name", "item", "title", "label", "text");
                if (!string.IsNullOrWhiteSpace(text)) result.Add(text);
                if (result.Count >= limit) break;
            }
            return result;
        }

        var single = CoerceTextValue(element);
        if (!string.IsNullOrWhiteSpace(single)) result.Add(single);
        return result;
    }

}


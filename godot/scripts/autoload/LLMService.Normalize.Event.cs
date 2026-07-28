using System.Text.Json;
using DeepSea.Types;

namespace DeepSea.Autoload;

public partial class LLMService
{
    private ActiveEvent NormalizeDayEvent(JsonElement payload, int day)
    {
        var raw = CoerceEventPayload(UnwrapGeneratedEventPayload(payload));
        var title = FirstText(raw, "title", "name", "eventTitle", "event_title", "headline") ?? $"第 {day} 天";
        var description = FirstText(raw, "description", "summary", "content", "text", "detail", "story")
            ?? "教室窗外有什么东西缓慢贴近。海底的安静比昨天更重。";
        var category = ParseEventCategory(FirstText(raw, "category", "eventCategory", "event_category")) ?? EventCategory.Danger;
        var choicesElement = FirstElement(raw, "choices", "options", "actions", "decisions", "answers");
        var choices = CoerceEventChoices(choicesElement);

        var interactionType = ParseInteractionType(FirstText(raw, "interactionType", "interaction_type", "choiceType", "choice_type", "type"))
            ?? InferInteractionTypeFromChoiceCount(choices.Count);

        choices = RepairChoicesForInteractionType(choices, interactionType);
        interactionType = RepairInteractionType(interactionType, choices.Count);
        choices = RepairChoicesForInteractionType(choices, interactionType);

        var chainElement = GetElement(raw, "chain");

        return new ActiveEvent
        {
            Id = FirstText(raw, "id", "eventId", "event_id") ?? $"llm_day_{day}_{Guid.NewGuid():N}"[..18],
            Title = title,
            Description = description,
            Category = category,
            Variant = FirstText(raw, "variant", "eventVariant", "event_variant", "tradeType", "trade_type", "dangerType", "danger_type"),
            InteractionType = interactionType,
            Tags = CoerceStringArray(FirstElement(raw, "tags", "keywords", "labels"), 6),
            Choices = choices,
            Chain = chainElement.ValueKind == JsonValueKind.Object
                ? new ChainInfo
                {
                    IsPartOfChain = CoerceBooleanValue(FirstElement(chainElement, "isPartOfChain", "is_part_of_chain")) ?? false,
                    ArcId = FirstText(chainElement, "arcId", "arc_id"),
                    ArcTheme = FirstText(chainElement, "arcTheme", "arc_theme", "theme"),
                    TotalEventsInArc = CoerceNumberValue(FirstElement(chainElement, "totalEventsInArc", "total_events_in_arc", "maxDays", "max_days")),
                }
                : null,
        };
    }

    private static JsonElement CoerceEventPayload(JsonElement raw)
    {
        if (raw.ValueKind != JsonValueKind.Object) return raw;
        if (GetElement(raw, "event").ValueKind == JsonValueKind.Object) return CoerceEventPayload(GetElement(raw, "event"));
        if (GetElement(raw, "generatedEvent").ValueKind == JsonValueKind.Object) return CoerceEventPayload(GetElement(raw, "generatedEvent"));
        if (GetElement(raw, "data").ValueKind == JsonValueKind.Object) return CoerceEventPayload(GetElement(raw, "data"));
        return raw;
    }

    private static List<EventChoice> CoerceEventChoices(JsonElement element)
    {
        if (element.ValueKind != JsonValueKind.Array) return new List<EventChoice>();

        var normalized = new List<EventChoice>();
        var index = 0;
        foreach (var item in element.EnumerateArray())
        {
            if (item.ValueKind == JsonValueKind.String)
            {
                var textLabel = item.GetString()?.Trim();
                if (!string.IsNullOrWhiteSpace(textLabel))
                    normalized.Add(new EventChoice { Id = $"choice_{index + 1}", Label = textLabel, Result = $"{textLabel} changes the situation." });
                index++;
                continue;
            }

            if (item.ValueKind != JsonValueKind.Object)
            {
                index++;
                continue;
            }

            var label = FirstText(item, "label", "text", "name", "action", "description") ?? $"Choice {index + 1}";
            normalized.Add(new EventChoice
            {
                Id = FirstText(item, "id", "choiceId", "choice_id", "optionId", "option_id") ?? $"choice_{index + 1}",
                Label = label,
                Result = FirstText(item, "result", "outcome", "effect", "description") ?? $"{label} changes the situation.",
                RequiredItem = FirstText(item, "requiredItem", "required_item", "requireItem", "require_item"),
                ConsumesResource = NormalizeResourceName(FirstText(item, "consumesResource", "consumes_resource", "resource")),
                IsChainCorrect = CoerceBooleanValue(FirstElement(item, "isChainCorrect", "is_chain_correct", "correct")),
                ResourceDelta = CoerceResourceDelta(FirstElement(item, "resourceDelta", "resource_delta", "resourcesChange")),
                CharacterEffects = CoerceCharacterEffects(FirstElement(item, "characterEffects", "character_effects")),
                InventoryAdd = CoerceStringArray(FirstElement(item, "inventoryAdd", "inventory_add", "addItems", "add_items"), 4),
                InventoryRemove = CoerceStringArray(FirstElement(item, "inventoryRemove", "inventory_remove", "consumeItems", "consume_items"), 4),
                PetProgress = CoerceStringIntMap(FirstElement(item, "petProgress", "pet_progress")),
                EndingDelta = CoerceStringIntMap(FirstElement(item, "endingDelta", "ending_delta", "storyDelta", "story_delta")),
                ExpeditionDelta = CoerceExpeditionDelta(FirstElement(item, "expeditionDelta", "expedition_delta")),
            });
            index++;
        }

        return normalized;
    }

    private static InteractionType RepairInteractionType(InteractionType requested, int choiceCount)
    {
        if (requested == InteractionType.YesNo && choiceCount < 2) return InteractionType.None;
        if (requested == InteractionType.ResourcePick && choiceCount < 3) return choiceCount == 2 ? InteractionType.YesNo : InteractionType.None;
        if (requested == InteractionType.Select && choiceCount == 1) return InteractionType.None;
        return requested;
    }

    private static List<EventChoice> RepairChoicesForInteractionType(List<EventChoice> choices, InteractionType type)
    {
        var repaired = choices.Count == 0
            ? new List<EventChoice> { new() { Id = "continue", Label = "继续", Result = "这一天继续向前，但压力没有消失。" } }
            : choices.Select(CloneChoice).ToList();

        if (type == InteractionType.None)
            return DeduplicateChoiceIds(repaired.Take(1).ToList());

        if (type == InteractionType.YesNo)
        {
            while (repaired.Count < 2)
                repaired.Add(new EventChoice { Id = repaired.Count == 0 ? "yes" : "no", Label = repaired.Count == 0 ? "是" : "否", Result = "这次选择改变了教室里的局势。" });
            repaired[0].Label = "是";
            repaired[1].Label = "否";
            return DeduplicateChoiceIds(repaired.Take(2).ToList());
        }

        if (type == InteractionType.ResourcePick)
        {
            var resources = new[] { "food", "water", "medkit" };
            while (repaired.Count < 3)
                repaired.Add(new EventChoice { Id = $"resource_{resources[repaired.Count]}", Label = resources[repaired.Count], Result = "你消耗了一份资源，暂时稳住了局面。" });

            var result = new List<EventChoice>();
            foreach (var resource in resources)
            {
                var choice = repaired.FirstOrDefault(c => c.ConsumesResource == resource)
                    ?? repaired.FirstOrDefault(c => c.ConsumesResource is null || !resources.Contains(c.ConsumesResource))
                    ?? repaired[result.Count];
                choice = CloneChoice(choice);
                choice.ConsumesResource = resource;
                choice.Id = $"resource-{resource}";
                choice.Label = resource switch
                {
                    "food" => "使用食物",
                    "water" => "使用饮水",
                    "medkit" => "使用医疗箱",
                    _ => choice.Label,
                };
                result.Add(choice);
            }
            return DeduplicateChoiceIds(result);
        }

        return DeduplicateChoiceIds(repaired.Take(4).ToList());
    }

    private static List<EventChoice> DeduplicateChoiceIds(List<EventChoice> choices)
    {
        var seen = new HashSet<string>();
        for (var i = 0; i < choices.Count; i++)
        {
            var baseId = string.IsNullOrWhiteSpace(choices[i].Id) ? $"choice-{i + 1}" : choices[i].Id.Trim();
            var id = baseId;
            var suffix = 1;
            while (!seen.Add(id))
            {
                id = $"{baseId}-{suffix}";
                suffix++;
            }
            choices[i].Id = id;
        }
        return choices;
    }

    private static EventChoice CloneChoice(EventChoice choice) => new()
    {
        Id = choice.Id,
        Label = choice.Label,
        Result = choice.Result,
        RequiredItem = choice.RequiredItem,
        ConsumesResource = choice.ConsumesResource,
        DisabledReason = choice.DisabledReason,
        IsChainCorrect = choice.IsChainCorrect,
        ResourceDelta = new Dictionary<string, int>(choice.ResourceDelta),
        CharacterEffects = choice.CharacterEffects.ToList(),
        InventoryAdd = choice.InventoryAdd.ToList(),
        InventoryRemove = choice.InventoryRemove.ToList(),
        PetProgress = new Dictionary<string, int>(choice.PetProgress),
        EndingDelta = new Dictionary<string, int>(choice.EndingDelta),
        SacrificePetId = choice.SacrificePetId,
        SacrificeCharacterId = choice.SacrificeCharacterId,
        ExpeditionDelta = choice.ExpeditionDelta,
    };

}


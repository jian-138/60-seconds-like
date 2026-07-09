using System.Text.Json;
using DeepSea.Types;

namespace DeepSea.Autoload;

public partial class LLMService
{
    private FreeTextJudgement NormalizeFreeTextJudgement(JsonElement payload, bool triggerChain)
    {
        payload = UnwrapFreeTextPayload(payload);
        var sideEffects = FirstElement(payload, "sideEffects", "side_effects");
        var chain = FirstElement(payload, "chain", "followUpChain", "follow_up_chain");
        var preserved = FirstElement(payload, "resourcePreserved", "resource_preserved", "resourcesPreserved");

        return new FreeTextJudgement
        {
            Passed = CoerceBooleanValue(FirstElement(payload, "passed", "approved", "success")) ?? false,
            Narrative = FirstText(payload, "narrative", "result", "output", "text")
                ?? "广播里只剩电流声。这个方案被判定为风险过高，暂时无法执行。",
            ResourcePreserved = new ResourcePreservedState
            {
                Food = CoerceBooleanValue(GetElement(preserved, "food")) ?? false,
                Water = CoerceBooleanValue(GetElement(preserved, "water")) ?? false,
                Medkit = CoerceBooleanValue(GetElement(preserved, "medkit")) ?? false,
            },
            SideEffects = new FreeTextSideEffects
            {
                ResourceDelta = CoerceResourceDelta(FirstElement(sideEffects, "resourceDelta", "resource_delta", "resourcesChange")),
                CharacterEffects = CoerceCharacterEffects(FirstElement(sideEffects, "characterEffects", "character_effects")),
            },
            TriggersChain = triggerChain && (CoerceBooleanValue(FirstElement(payload, "triggersChain", "trigger_chain")) ?? false) && chain.ValueKind == JsonValueKind.Object,
            Chain = triggerChain && chain.ValueKind == JsonValueKind.Object
                ? new FreeTextChainInfo
                {
                    ArcId = FirstText(chain, "arcId", "arc_id") ?? "broadcast_chain",
                    Theme = FirstText(chain, "theme", "title") ?? "广播余波",
                    MaxDays = Math.Clamp(CoerceNumberValue(FirstElement(chain, "maxDays", "max_days", "length")) ?? 2, 2, 3),
                }
                : null,
        };
    }

    private static JsonElement UnwrapFreeTextPayload(JsonElement payload)
    {
        if (payload.ValueKind != JsonValueKind.Object) return payload;
        foreach (var key in new[] { "judgement", "judgment", "result", "data", "freeTextJudgement" })
            if (TryGetProperty(payload, key, out var inner) && inner.ValueKind == JsonValueKind.Object)
                return UnwrapFreeTextPayload(inner);
        return payload;
    }

}


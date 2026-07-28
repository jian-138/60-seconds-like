import { z } from "zod";
import type {
  ActiveEvent,
  DayEventDebug,
  DayReport,
  EndingKey,
  EndingLine,
  EventCategory,
  EventChoice,
  FreeTextJudgement,
  GameState,
  GlobalResources,
  InteractionType,
  LlmGeneratedEvent,
  PetState,
  PoolEventSlot,
} from "@/types/game";
import { FIXED_ENDING_KEYS } from "@/types/game";

const characterEffectSchema = z.object({
  target: z.enum(["all_home", "random_home", "specific"]),
  characterId: z.string().optional(),
  health: z.number().optional(),
  hunger: z.number().optional(),
  thirst: z.number().optional(),
  sick: z.number().optional(),
  mood: z.number().optional(),
});

const generatedChoiceSchema = z.object({
  id: z.string().min(1).optional(),
  label: z.string().min(1).optional(),
  result: z.string().min(1).optional(),
  isChainCorrect: z.boolean().optional(),
  requiredItem: z.string().optional(),
  consumesResource: z.enum(["food", "water", "medkit"]).optional(),
  resourceDelta: z
    .object({
      food: z.number().optional(),
      water: z.number().optional(),
    })
    .optional(),
  characterEffects: z.array(characterEffectSchema).optional(),
  inventoryAdd: z.array(z.string()).optional(),
  inventoryRemove: z.array(z.string()).optional(),
  petProgress: z.record(z.string(), z.number()).optional(),
  endingDelta: z.record(z.string(), z.number()).optional(),
  expeditionDelta: z
    .object({
      riskBonus: z.number().optional(),
      rewardBonus: z.number().optional(),
      returnDayDelta: z.number().optional(),
    })
    .optional(),
});

const generatedEventSchema = z
  .object({
    title: z.string().max(60).optional(),
    description: z.string().max(400).optional(),
    category: z.enum(["HYGIENE", "TRADE", "EXPEDITION", "PET", "DANGER", "CHARACTER", "ENDING"]).optional(),
    interactionType: z.enum(["NONE", "YES_NO", "ITEM_SELECT", "RESOURCE_PICK"]).optional(),
    tags: z.array(z.string()).max(6),
    choices: z.array(generatedChoiceSchema).min(1).max(4),
    chain: z
      .object({
        isPartOfChain: z.boolean(),
        arcId: z.string().optional(),
        arcTheme: z.string().optional(),
        totalEventsInArc: z.number().min(2).max(3).optional(),
        endingKey: z.string().optional(),
      })
      .optional(),
  })
  .passthrough();

const freeTextJudgementSchema = z.object({
  passed: z.boolean().optional(),
  narrative: z.string().min(1).max(300).optional(),
  resourcePreserved: z
    .object({
      food: z.boolean().optional(),
      water: z.boolean().optional(),
      medkit: z.boolean().optional(),
    })
    .optional(),
  sideEffects: z
    .object({
      resourceDelta: z
        .object({
          food: z.number().optional(),
          water: z.number().optional(),
        })
        .optional(),
      characterEffects: z.array(characterEffectSchema).optional(),
    })
    .optional(),
  triggersChain: z.boolean().optional(),
  chain: z
    .object({
      arcId: z.string(),
      theme: z.string(),
      maxDays: z.number().min(2).max(3),
    })
    .optional(),
});

const diarySchema = z.object({
  diary: z.string().min(1),
});

const initialLoadoutSchema = z.object({
  items: z.array(z.string().min(1).max(24)).min(7).max(7),
  pet: z.object({
    id: z.string().min(1).optional(),
    name: z.string().min(1).max(24),
    description: z.string().min(1).max(120),
  }),
});

const endingLinesSchema = z.object({
  lines: z.array(z.object({
    name: z.string().min(1).max(24),
    theme: z.string().min(1).max(80),
  })).min(3).max(3),
});

export class LlmGenerationError extends Error {
  code: string;
  detail: string | null;

  constructor(code: string, message: string, detail: string | null = null) {
    super(message);
    this.name = "LlmGenerationError";
    this.code = code;
    this.detail = detail;
  }
}

function getApiKey() {
  return (import.meta.env.VITE_DEEPSEEK_API_KEY as string | undefined)?.trim();
}

function getModel() {
  return (import.meta.env.VITE_DEEPSEEK_MODEL as string | undefined)?.trim() || "deepseek-chat";
}

function getBaseUrl() {
  const configured = (import.meta.env.VITE_DEEPSEEK_BASE_URL as string | undefined)?.trim();
  if (configured) return configured.replace(/\/$/, "");
  return "https://api.deepseek.com/v1";
}

function getChatCompletionsUrl() {
  return `${getBaseUrl()}/chat/completions`;
}

type RequestBodyOptions = {
  temperature?: number;
  maxTokens?: number;
  forceJsonObject?: boolean;
};

function makeRequestBody(messages: Array<{ role: "system" | "user"; content: string }>, options?: RequestBodyOptions) {
  return {
    model: getModel(),
    temperature: options?.temperature ?? 0.3,
    max_tokens: options?.maxTokens ?? 700,
    messages,
    ...(options?.forceJsonObject ? { response_format: { type: "json_object" as const } } : {}),
  };
}

function normalizeJsonLikeText(value: string) {
  return value
    .replace(/[“”]/g, "\"")
    .replace(/[‘’]/g, "'")
    .replace(/\u00a0/g, " ")
    .trim();
}

function tryParseJsonCandidate(candidate: string) {
  const normalized = normalizeJsonLikeText(candidate);
  if (!normalized) return null;

  const variants = [
    normalized,
    normalized.replace(/,\s*([}\]])/g, "$1"),
  ];

  for (const variant of variants) {
    try {
      return JSON.parse(variant) as unknown;
    } catch {
      continue;
    }
  }

  return null;
}

function extractBalancedJsonSnippets(content: string) {
  const snippets: string[] = [];
  const stack: string[] = [];
  let startIndex = -1;
  let inString = false;
  let quoteChar = "";
  let escaped = false;

  for (let index = 0; index < content.length; index += 1) {
    const char = content[index];

    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (char === "\\") {
        escaped = true;
        continue;
      }
      if (char === quoteChar) {
        inString = false;
        quoteChar = "";
      }
      continue;
    }

    if (char === "\"" || char === "'") {
      inString = true;
      quoteChar = char;
      continue;
    }

    if (char === "{" || char === "[") {
      if (stack.length === 0) startIndex = index;
      stack.push(char);
      continue;
    }

    if (char === "}" || char === "]") {
      const expected = char === "}" ? "{" : "[";
      if (stack.at(-1) !== expected) {
        stack.length = 0;
        startIndex = -1;
        continue;
      }

      stack.pop();
      if (stack.length === 0 && startIndex >= 0) {
        snippets.push(content.slice(startIndex, index + 1).trim());
        startIndex = -1;
      }
    }
  }

  return snippets.sort((a, b) => b.length - a.length);
}

function parseJsonContent(content: string) {
  const trimmed = content.trim();
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1]?.trim();
  const extracted = extractBalancedJsonSnippets(trimmed);
  const candidates = Array.from(new Set([trimmed, fenced, ...extracted].filter(Boolean) as string[]));

  for (const candidate of candidates) {
    const parsed = tryParseJsonCandidate(candidate);
    if (parsed !== null) return parsed;
  }

  return null;
}

function summarizeText(value: string | null | undefined, maxLength = 180) {
  if (!value) return null;
  const normalized = value.replace(/\s+/g, " ").trim();
  if (!normalized) return null;
  return normalized.length > maxLength ? `${normalized.slice(0, maxLength)}...` : normalized;
}

function summarizeZodError(error: z.ZodError) {
  return error.issues
    .slice(0, 3)
    .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
    .join(" | ");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unwrapGeneratedEventPayload(payload: unknown): unknown {
  if (!isRecord(payload)) return payload;

  const directCandidates = [payload.event, payload.dayEvent, payload.generatedEvent];
  for (const candidate of directCandidates) {
    if (isRecord(candidate)) return unwrapGeneratedEventPayload(candidate);
  }

  const nestedContainers = [payload.data, payload.payload, payload.result];
  for (const container of nestedContainers) {
    if (!isRecord(container)) continue;
    const nestedCandidates = [container.event, container.dayEvent, container.generatedEvent];
    for (const candidate of nestedCandidates) {
      if (isRecord(candidate)) return unwrapGeneratedEventPayload(candidate);
    }
  }

  const keys = Object.keys(payload);
  if (keys.length === 1) {
    const inner = payload[keys[0]];
    if (isRecord(inner)) return unwrapGeneratedEventPayload(inner);
  }

  return payload;
}

function normalizeEnumString(value: string) {
  return value.toUpperCase().replace(/[^A-Z_]/g, "");
}

function inferResourceFromText(text: string): keyof GlobalResources | undefined {
  const normalized = text.toLowerCase();
  if (/food|吃|饼|面|饭|粮|罐头|零食|口粮/.test(normalized)) return "food";
  if (/water|喝|水|泉|饮/.test(normalized)) return "water";
  if (/medkit|医疗|急救|药|止血|包扎/.test(normalized)) return "medkit";
  return undefined;
}

function inferInteractionTypeFromChoices(choices: unknown): InteractionType | undefined {
  if (!Array.isArray(choices)) return undefined;
  if (choices.length === 3) return "RESOURCE_PICK";
  if (choices.length === 2) return "YES_NO";
  if (choices.length === 1) return "NONE";
  if (choices.length >= 4) return "ITEM_SELECT";
  return undefined;
}

function inferInteractionType(payload: Record<string, unknown>) {
  return inferInteractionTypeFromChoices(payload.choices);
}

function coerceTextValue(value: unknown) {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || undefined;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  return undefined;
}

function coerceNumberValue(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function coerceBooleanValue(value: unknown) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "yes", "y", "1"].includes(normalized)) return true;
    if (["false", "no", "n", "0"].includes(normalized)) return false;
  }
  if (typeof value === "number") {
    if (value === 1) return true;
    if (value === 0) return false;
  }
  return undefined;
}

function coerceStringArray(value: unknown, limit: number) {
  const source = Array.isArray(value) ? value : value == null ? [] : [value];
  return source
    .map(coerceTextValue)
    .filter((item): item is string => Boolean(item))
    .slice(0, limit);
}

function normalizeInteractionTypeForChoices(
  interactionType: InteractionType | undefined,
  choices: unknown[],
): InteractionType | undefined {
  const inferred = inferInteractionTypeFromChoices(choices);
  if (!interactionType) return inferred;
  if (interactionType === "YES_NO" && choices.length < 2) return inferred ?? interactionType;
  if (interactionType === "NONE" && choices.length < 1) return inferred ?? interactionType;
  if (interactionType === "RESOURCE_PICK" && choices.length < 3) return inferred ?? interactionType;
  if (interactionType === "ITEM_SELECT" && choices.length < 1) return inferred ?? interactionType;
  return interactionType;
}

function trimChoicesForInteractionType<T>(choices: T[], interactionType: InteractionType | undefined) {
  if (interactionType === "NONE") return choices.slice(0, 1);
  if (interactionType === "YES_NO") return choices.slice(0, 2);
  if (interactionType === "RESOURCE_PICK") return choices.slice(0, 3);
  return choices.slice(0, 4);
}

function coerceResourceDelta(value: unknown) {
  if (!isRecord(value)) return undefined;
  const food = coerceNumberValue(value.food);
  const water = coerceNumberValue(value.water);
  if (food === undefined && water === undefined) return undefined;
  return {
    ...(food !== undefined ? { food } : {}),
    ...(water !== undefined ? { water } : {}),
  };
}

function coerceExpeditionDelta(value: unknown) {
  if (!isRecord(value)) return undefined;
  const riskBonus = coerceNumberValue(value.riskBonus ?? value.risk_bonus);
  const rewardBonus = coerceNumberValue(value.rewardBonus ?? value.reward_bonus);
  const returnDayDelta = coerceNumberValue(value.returnDayDelta ?? value.return_day_delta);
  if (riskBonus === undefined && rewardBonus === undefined && returnDayDelta === undefined) return undefined;
  return {
    ...(riskBonus !== undefined ? { riskBonus } : {}),
    ...(rewardBonus !== undefined ? { rewardBonus } : {}),
    ...(returnDayDelta !== undefined ? { returnDayDelta } : {}),
  };
}

function coerceCharacterEffect(value: unknown) {
  if (!isRecord(value)) return undefined;
  const target = coerceTextValue(value.target ?? value.scope ?? value.audience);
  if (target !== "all_home" && target !== "random_home" && target !== "specific") return undefined;

  const characterId = coerceTextValue(value.characterId ?? value.character_id ?? value.id);
  const health = coerceNumberValue(value.health ?? value.hp);
  const hunger = coerceNumberValue(value.hunger);
  const thirst = coerceNumberValue(value.thirst);
  const sick = coerceNumberValue(value.sick);
  const mood = coerceNumberValue(value.mood);

  return {
    target,
    ...(characterId !== undefined ? { characterId } : {}),
    ...(health !== undefined ? { health } : {}),
    ...(hunger !== undefined ? { hunger } : {}),
    ...(thirst !== undefined ? { thirst } : {}),
    ...(sick !== undefined ? { sick } : {}),
    ...(mood !== undefined ? { mood } : {}),
  };
}

function coerceCharacterEffects(value: unknown) {
  if (value == null) return undefined;
  const source = Array.isArray(value) ? value : [value];
  const normalized = source
    .map(coerceCharacterEffect)
    .filter((item): item is NonNullable<ReturnType<typeof coerceCharacterEffect>> => Boolean(item));
  return normalized.length ? normalized : undefined;
}

function assignResourcePickConsumesResources(
  choices: Record<string, unknown>[],
  resourceOrder: Array<keyof GlobalResources>,
) {
  const preferredResources = choices.map((choice, index) => {
    const rawConsumesResource = choice.consumesResource;
    const choiceText = [choice.label, choice.result]
      .filter((value): value is string => typeof value === "string")
      .join(" ");

    return (
      (typeof rawConsumesResource === "string" ? inferResourceFromText(rawConsumesResource) : undefined)
      ?? inferResourceFromText(choiceText)
      ?? resourceOrder[index]
    );
  });

  const usedResources = new Set<keyof GlobalResources>();
  const assignedResources: Array<keyof GlobalResources | undefined> = preferredResources.map((resource) => {
    if (!resource || usedResources.has(resource)) return undefined;
    usedResources.add(resource);
    return resource;
  });

  const missingResources = resourceOrder.filter((resource) => !usedResources.has(resource));
  return choices.map((choice, index) => ({
    ...choice,
    consumesResource: assignedResources[index] ?? missingResources.shift() ?? resourceOrder[index],
  }));
}

function coerceEventPayload(raw: unknown): unknown {
  if (!isRecord(raw)) return raw;

  const payload: Record<string, unknown> = { ...raw };
  const categoryMap: Record<string, string> = {
    HYGIENE: "HYGIENE",
    TRADE: "TRADE",
    EXPEDITION: "EXPEDITION",
    PET: "PET",
    DANGER: "DANGER",
    CHARACTER: "CHARACTER",
    ENDING: "ENDING",
  };
  const interactionTypeMap: Record<string, string> = {
    NONE: "NONE",
    YES_NO: "YES_NO",
    YESNO: "YES_NO",
    ITEM_SELECT: "ITEM_SELECT",
    ITEMSELECT: "ITEM_SELECT",
    RESOURCE_PICK: "RESOURCE_PICK",
    RESOURCEPICK: "RESOURCE_PICK",
  };

  if (payload.category === undefined) {
    payload.category = payload.eventCategory ?? payload.type ?? payload.event_type;
  }
  if (payload.interactionType === undefined) {
    payload.interactionType = payload.interaction_type ?? payload.interaction ?? payload.choiceType ?? payload.choice_type;
  }
  if (payload.choices === undefined) {
    payload.choices = payload.options ?? payload.actions ?? payload.decisions ?? payload.answers;
  }
  if (payload.title === undefined || (typeof payload.title === "string" && !payload.title.trim())) {
    payload.title = payload.name ?? payload.eventTitle ?? payload.headline ?? payload.topic ?? payload.event_name ?? payload.event_title;
  }
  if (payload.description === undefined || (typeof payload.description === "string" && !payload.description.trim())) {
    payload.description = payload.desc ?? payload.text ?? payload.summary ?? payload.content ?? payload.detail ?? payload.result ?? payload.story;
  }
  if (payload.choices !== undefined && !Array.isArray(payload.choices)) {
    payload.choices = [payload.choices];
  }

  payload.title = coerceTextValue(payload.title);
  payload.description = coerceTextValue(payload.description);
  payload.category = coerceTextValue(payload.category);
  payload.interactionType = coerceTextValue(payload.interactionType);
  payload.tags = coerceStringArray(payload.tags ?? payload.keywords ?? payload.labels, 6);

  if (typeof payload.category === "string") {
    const normalized = normalizeEnumString(payload.category);
    if (categoryMap[normalized]) payload.category = categoryMap[normalized];
  }

  if (typeof payload.interactionType === "string") {
    const normalized = normalizeEnumString(payload.interactionType);
    if (interactionTypeMap[normalized]) payload.interactionType = interactionTypeMap[normalized];
  }

  const rawCategory = typeof payload.category === "string" ? payload.category : undefined;
  const rawInteractionType = typeof payload.interactionType === "string" ? payload.interactionType : undefined;
  const normalizedCategory = rawCategory ? normalizeEnumString(rawCategory) : null;
  const normalizedInteractionType = rawInteractionType ? normalizeEnumString(rawInteractionType) : null;
  const categoryLooksLikeInteraction = normalizedCategory ? interactionTypeMap[normalizedCategory] : undefined;
  const interactionLooksLikeCategory = normalizedInteractionType ? categoryMap[normalizedInteractionType] : undefined;
  const categoryIsValid = normalizedCategory ? Boolean(categoryMap[normalizedCategory]) : false;
  const interactionTypeIsValid = normalizedInteractionType ? Boolean(interactionTypeMap[normalizedInteractionType]) : false;

  if (categoryLooksLikeInteraction && interactionLooksLikeCategory) {
    payload.category = interactionLooksLikeCategory;
    payload.interactionType = categoryLooksLikeInteraction;
    console.info("[coerceEventPayload] swapped category/interactionType", {
      category: rawCategory,
      interactionType: rawInteractionType,
    });
  } else if (categoryLooksLikeInteraction && !interactionTypeIsValid) {
    payload.interactionType = categoryLooksLikeInteraction;
    delete payload.category;
    console.info("[coerceEventPayload] swapped category/interactionType", {
      category: rawCategory,
      interactionType: rawInteractionType,
    });
  } else if (interactionLooksLikeCategory && !categoryIsValid) {
    payload.category = interactionLooksLikeCategory;
    delete payload.interactionType;
    console.info("[coerceEventPayload] swapped category/interactionType", {
      category: rawCategory,
      interactionType: rawInteractionType,
    });
  }

  if (payload.interactionType === undefined) {
    payload.interactionType = inferInteractionType(payload);
  }

  if (Array.isArray(payload.choices)) {
    const resourceOrder: Array<keyof GlobalResources> = ["food", "water", "medkit"];
    const normalizedChoices = payload.choices.map((choice, index) => {
      if (!isRecord(choice)) {
        const label = coerceTextValue(choice);
        return label ? { id: String(index + 1), label, result: `${label}后，局势继续变化。` } : choice;
      }

      const normalizedChoice: Record<string, unknown> = { ...choice };
      const normalizedId = coerceTextValue(
        normalizedChoice.id ?? normalizedChoice.choiceId ?? normalizedChoice.choice_id ?? normalizedChoice.optionId ?? normalizedChoice.option_id,
      );
      const normalizedLabel = coerceTextValue(
        normalizedChoice.label ?? normalizedChoice.text ?? normalizedChoice.name ?? normalizedChoice.action ?? normalizedChoice.option,
      );
      const normalizedResult = coerceTextValue(
        normalizedChoice.result ?? normalizedChoice.outcome ?? normalizedChoice.effect ?? normalizedChoice.description ?? normalizedChoice.consequence,
      );
      const normalizedRequiredItem = coerceTextValue(
        normalizedChoice.requiredItem ?? normalizedChoice.required_item ?? normalizedChoice.itemId ?? normalizedChoice.item_id,
      );
      const normalizedConsumesResource = coerceTextValue(
        normalizedChoice.consumesResource ?? normalizedChoice.resource ?? normalizedChoice.consume ?? normalizedChoice.resourceType,
      );
      const normalizedIsChainCorrect = coerceBooleanValue(normalizedChoice.isChainCorrect ?? normalizedChoice.correct);
      const normalizedResourceDelta = coerceResourceDelta(normalizedChoice.resourceDelta ?? normalizedChoice.resourcesChange);
      const normalizedExpeditionDelta = coerceExpeditionDelta(normalizedChoice.expeditionDelta ?? normalizedChoice.expedition_delta);
      const normalizedInventoryAdd = coerceStringArray(
        normalizedChoice.inventoryAdd
          ?? normalizedChoice.inventory_add
          ?? normalizedChoice.addItems
          ?? normalizedChoice.add_items
          ?? normalizedChoice.gainItems
          ?? normalizedChoice.gain_items,
        4,
      );
      const normalizedInventoryRemove = coerceStringArray(
        normalizedChoice.inventoryRemove
          ?? normalizedChoice.inventory_remove
          ?? normalizedChoice.removeItems
          ?? normalizedChoice.remove_items
          ?? normalizedChoice.consumeItems
          ?? normalizedChoice.consume_items
          ?? normalizedChoice.usedItems
          ?? normalizedChoice.used_items
          ?? normalizedChoice.lostItems
          ?? normalizedChoice.lost_items,
        4,
      );

      if (normalizedId !== undefined) normalizedChoice.id = normalizedId;
      else delete normalizedChoice.id;

      if (normalizedLabel !== undefined) normalizedChoice.label = normalizedLabel;
      if (normalizedResult !== undefined) normalizedChoice.result = normalizedResult;

      if (normalizedRequiredItem !== undefined) normalizedChoice.requiredItem = normalizedRequiredItem;
      else delete normalizedChoice.requiredItem;

      if (normalizedConsumesResource !== undefined) {
        normalizedChoice.consumesResource = inferResourceFromText(normalizedConsumesResource) ?? normalizedConsumesResource;
      } else {
        delete normalizedChoice.consumesResource;
      }

      if (normalizedIsChainCorrect !== undefined) normalizedChoice.isChainCorrect = normalizedIsChainCorrect;
      else delete normalizedChoice.isChainCorrect;

      if (normalizedResourceDelta) normalizedChoice.resourceDelta = normalizedResourceDelta;
      else delete normalizedChoice.resourceDelta;

      if (normalizedExpeditionDelta) normalizedChoice.expeditionDelta = normalizedExpeditionDelta;
      else delete normalizedChoice.expeditionDelta;

      if (normalizedInventoryAdd.length) normalizedChoice.inventoryAdd = normalizedInventoryAdd;
      else delete normalizedChoice.inventoryAdd;

      if (normalizedInventoryRemove.length) normalizedChoice.inventoryRemove = normalizedInventoryRemove;
      else delete normalizedChoice.inventoryRemove;

      return normalizedChoice;
    });

    const normalizedInteractionType = normalizeInteractionTypeForChoices(
      typeof payload.interactionType === "string" ? payload.interactionType as InteractionType : undefined,
      normalizedChoices,
    );
    if (normalizedInteractionType) {
      payload.interactionType = normalizedInteractionType;
    }

    const trimmedChoices = trimChoicesForInteractionType(normalizedChoices, normalizedInteractionType).slice(0, 4);
    const choiceRecords = normalizedChoices.filter(isRecord);
    const resourceAssignedChoices =
      normalizedInteractionType === "RESOURCE_PICK" && choiceRecords.length === trimmedChoices.length && trimmedChoices.every(isRecord)
        ? assignResourcePickConsumesResources(trimmedChoices as Record<string, unknown>[], resourceOrder)
        : trimmedChoices;

    payload.choices = resourceAssignedChoices.map((choice, index) => {
      if (!isRecord(choice)) return choice;
      const normalizedChoice: Record<string, unknown> = { ...choice };
      const label = fallbackChoiceLabel(normalizedChoice, index, typeof payload.interactionType === "string" ? payload.interactionType : undefined);
      normalizedChoice.label = label;
      normalizedChoice.result = fallbackChoiceResult(normalizedChoice, label);

      return normalizedChoice;
    });
  }

  if (payload.category === undefined) {
    payload.category = "DANGER";
  }

  if (isRecord(payload.chain)) {
    const normalizedChain: Record<string, unknown> = { ...payload.chain };
    const isPartOfChain = coerceBooleanValue(normalizedChain.isPartOfChain ?? normalizedChain.active);
    const arcId = coerceTextValue(normalizedChain.arcId ?? normalizedChain.arc_id);
    const arcTheme = coerceTextValue(normalizedChain.arcTheme ?? normalizedChain.arc_theme ?? normalizedChain.theme);
    const totalEventsInArc = coerceNumberValue(normalizedChain.totalEventsInArc ?? normalizedChain.total_events_in_arc ?? normalizedChain.maxDays);
    if (isPartOfChain !== undefined) normalizedChain.isPartOfChain = isPartOfChain;
    if (arcId !== undefined) normalizedChain.arcId = arcId;
    if (arcTheme !== undefined) normalizedChain.arcTheme = arcTheme;
    if (totalEventsInArc !== undefined) normalizedChain.totalEventsInArc = totalEventsInArc;
    const endingKey = coerceTextValue(normalizedChain.endingKey ?? normalizedChain.ending_key ?? normalizedChain.ending);
    if (endingKey !== undefined) normalizedChain.endingKey = endingKey;
    else delete normalizedChain.endingKey;
    payload.chain = normalizedChain;
  }

  return payload;
}

function throwGenerationError(code: string, message: string, detail: string | null = null, extra?: unknown): never {
  console.error(`[LLM] ${message}`, {
    code,
    detail,
    extra,
  });
  throw new LlmGenerationError(code, message, detail);
}

type RequestAttemptTrace = {
  attempt: number;
  reason: string;
  detail: string | null;
  elapsedMs: number;
};

type JsonRequestResult =
  | { ok: true; payload: unknown; attempts: number; totalElapsedMs: number; traces: RequestAttemptTrace[] }
  | { ok: false; reason: string; detail: string | null; attempts: number; totalElapsedMs: number; traces: RequestAttemptTrace[] };

function sleep(ms: number) {
  return new Promise((resolve) => globalThis.setTimeout(resolve, ms));
}

function buildTraceSummary(label: string, timeoutMs: number, traces: RequestAttemptTrace[], totalElapsedMs: number) {
  const traceText = traces
    .map((trace) => `#${trace.attempt} ${trace.reason} (${trace.elapsedMs}ms)${trace.detail ? `: ${trace.detail}` : ""}`)
    .join(" | ");
  return `${label} 调试信息：timeout=${timeoutMs}ms, total=${totalElapsedMs}ms, traces=${traceText || "none"}`;
}

async function requestJsonOnceDetailed(
  messages: Array<{ role: "system" | "user"; content: string }>,
  timeoutMs: number,
  options?: RequestBodyOptions,
): Promise<JsonRequestResult> {
  const apiKey = getApiKey();
  if (!apiKey) {
    return {
      ok: false,
      reason: "missing_api_key",
      detail: "VITE_DEEPSEEK_API_KEY 为空。",
      attempts: 1,
      totalElapsedMs: 0,
      traces: [{ attempt: 1, reason: "missing_api_key", detail: "VITE_DEEPSEEK_API_KEY 为空。", elapsedMs: 0 }],
    };
  }

  const startedAt = Date.now();
  const fetchPromise = fetch(getChatCompletionsUrl(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(makeRequestBody(messages, options)),
  });
  const timeoutPromise = new Promise<Response>((_, reject) => {
    globalThis.setTimeout(() => reject(new Error(`timeout_after_${timeoutMs}ms`)), timeoutMs);
  });

  try {
    const response = await Promise.race([fetchPromise, timeoutPromise]);
    const elapsedMs = Date.now() - startedAt;

    if (!response.ok) {
      const body = summarizeText(await response.text().catch(() => ""));
      return {
        ok: false,
        reason: `http_${response.status}`,
        detail: body ?? `HTTP ${response.status}`,
        attempts: 1,
        totalElapsedMs: elapsedMs,
        traces: [{ attempt: 1, reason: `http_${response.status}`, detail: body ?? `HTTP ${response.status}`, elapsedMs }],
      };
    }

    const data = await response.json();
    const firstChoice = data?.choices?.[0];
    const content = firstChoice?.message?.content;
    const finishReason = typeof firstChoice?.finish_reason === "string" ? firstChoice.finish_reason : "unknown";
    const contentLength = typeof content === "string" ? content.length : 0;
    if (!content) {
      const detail = `choices[0].message.content 为空。 finish_reason=${finishReason}`;
      return {
        ok: false,
        reason: "empty_content",
        detail,
        attempts: 1,
        totalElapsedMs: elapsedMs,
        traces: [{ attempt: 1, reason: "empty_content", detail, elapsedMs }],
      };
    }

    const parsed = parseJsonContent(content);
    if (!parsed) {
      const detail = `finish_reason=${finishReason}, content_length=${contentLength}, preview=${summarizeText(content) ?? "null"}`;
      return {
        ok: false,
        reason: "invalid_json",
        detail,
        attempts: 1,
        totalElapsedMs: elapsedMs,
        traces: [{ attempt: 1, reason: "invalid_json", detail, elapsedMs }],
      };
    }

    return {
      ok: true,
      payload: parsed,
      attempts: 1,
      totalElapsedMs: elapsedMs,
      traces: [{ attempt: 1, reason: "success", detail: null, elapsedMs }],
    };
  } catch (error) {
    const elapsedMs = Date.now() - startedAt;
    const detail = error instanceof Error ? error.message : String(error);
    const reason =
      detail.startsWith("timeout_after_") || (error instanceof DOMException && error.name === "AbortError") ? "timeout" : "request_failed";
    const summarizedDetail = summarizeText(detail);
    return {
      ok: false,
      reason,
      detail: summarizedDetail,
      attempts: 1,
      totalElapsedMs: elapsedMs,
      traces: [{ attempt: 1, reason, detail: summarizedDetail, elapsedMs }],
    };
  }
}

async function requestJsonWithRetryDetailed(
  messages: Array<{ role: "system" | "user"; content: string }>,
  timeoutMs: number,
  label: string,
  options?: RequestBodyOptions,
): Promise<JsonRequestResult> {
  const first = await requestJsonOnceDetailed(messages, timeoutMs, options);
  if (first.ok) return first;
  const firstFailure = first as Extract<JsonRequestResult, { ok: false }>;
  console.warn(`[${label}] attempt 1 failed`, {
    reason: firstFailure.reason,
    detail: firstFailure.detail,
    elapsedMs: firstFailure.totalElapsedMs,
  });

  await sleep(500);

  const retryMessages = messages.map((message) => {
    if (message.role !== "system") return message;
    return {
      ...message,
      content: `${message.content}\n\nCRITICAL: Output ONLY the JSON object. No markdown, no explanation, no wrapping.`,
    };
  });
  const retryOptions: RequestBodyOptions = {
    ...options,
    temperature: Math.min(options?.temperature ?? 0.3, 0.2),
    forceJsonObject: options?.forceJsonObject ?? true,
  };
  const second = await requestJsonOnceDetailed(retryMessages, timeoutMs, retryOptions);
  if (second.ok) {
    const success = {
      ...second,
      attempts: firstFailure.attempts + second.attempts,
      totalElapsedMs: firstFailure.totalElapsedMs + 500 + second.totalElapsedMs,
      traces: [...firstFailure.traces, ...second.traces.map((trace) => ({ ...trace, attempt: trace.attempt + 1 }))],
    };
    console.info(`[${label}] recovered on retry`, {
      totalElapsedMs: success.totalElapsedMs,
      traces: success.traces,
    });
    return success;
  }
  const secondFailure = second as Extract<JsonRequestResult, { ok: false }>;

  const failed: Extract<JsonRequestResult, { ok: false }> = {
    ok: false,
    reason: secondFailure.reason,
    detail: secondFailure.detail ?? firstFailure.detail,
    attempts: firstFailure.attempts + secondFailure.attempts,
    totalElapsedMs: firstFailure.totalElapsedMs + 500 + secondFailure.totalElapsedMs,
    traces: [...firstFailure.traces, ...secondFailure.traces.map((trace) => ({ ...trace, attempt: trace.attempt + 1 }))],
  };
  console.error(`[${label}] all attempts failed`, {
    reason: failed.reason,
    detail: failed.detail,
    attempts: failed.attempts,
    totalElapsedMs: failed.totalElapsedMs,
    traces: failed.traces,
  });
  return failed;
}

async function requestJsonOrThrow(
  messages: Array<{ role: "system" | "user"; content: string }>,
  timeoutMs: number,
  label: string,
  options?: RequestBodyOptions,
) {
  const request = await requestJsonWithRetryDetailed(messages, timeoutMs, label, options);
  if (!request.ok) {
    const failedRequest = request as Extract<JsonRequestResult, { ok: false }>;
    throwGenerationError(
      failedRequest.reason,
      `${label} 请求失败`,
      buildTraceSummary(label, timeoutMs, failedRequest.traces, failedRequest.totalElapsedMs),
      failedRequest,
    );
  }
  return request;
}

async function requestJsonOnce(
  messages: Array<{ role: "system" | "user"; content: string }>,
  timeoutMs: number,
  options?: RequestBodyOptions,
) {
  const apiKey = getApiKey();
  if (!apiKey) return null;

  const fetchPromise = fetch(getChatCompletionsUrl(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(makeRequestBody(messages, options)),
  });
  const timeoutPromise = new Promise<Response>((_, reject) => {
    globalThis.setTimeout(() => reject(new Error(`timeout_after_${timeoutMs}ms`)), timeoutMs);
  });

  try {
    const response = await Promise.race([fetchPromise, timeoutPromise]);

    if (!response.ok) return null;
    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) return null;
    return parseJsonContent(content);
  } catch {
    return null;
  }
}

async function requestJsonWithRetry(
  messages: Array<{ role: "system" | "user"; content: string }>,
  timeoutMs = 15_000,
  options?: RequestBodyOptions,
) {
  const first = await requestJsonOnce(messages, timeoutMs, options);
  if (first) return first;
  await sleep(500);
  return requestJsonOnce(messages, timeoutMs, options);
}

function buildHistorySnapshot(state: GameState) {
  return state.history.slice(-2).map((entry) => ({
    day: entry.day,
    title: entry.title,
    result: entry.result.slice(0, 24),
  }));
}

function buildCompactHistorySnapshot(state: GameState) {
  return state.history.slice(-1).map((entry) => ({
    day: entry.day,
    title: entry.title,
  }));
}

type DayEventQuota = {
  mustUseResourcePick: boolean;
  mustConsumeRandomItem: boolean;
  randomInventory: string[];
  recentInteractions: string[];
};

function buildDayEventQuota(
  state: GameState,
  randomInventory: string[],
  chainContext?: GameState["narrativeChain"],
): DayEventQuota {
  if (chainContext?.active) {
    return {
      mustUseResourcePick: false,
      mustConsumeRandomItem: false,
      randomInventory,
      recentInteractions: state.history.slice(-4).map((entry) => entry.interactionType ?? "UNKNOWN"),
    };
  }
  const recentResourceWindow = state.history.slice(-2);
  const recentRandomItemWindow = state.history.slice(-3);
  return {
    mustUseResourcePick:
      state.history.length >= 2 && !recentResourceWindow.some((entry) => entry.interactionType === "RESOURCE_PICK"),
    mustConsumeRandomItem:
      randomInventory.length > 0
      && state.history.length >= 2
      && !recentRandomItemWindow.some((entry) => (entry.inventoryConsumed?.length ?? 0) > 0),
    randomInventory,
    recentInteractions: state.history.slice(-4).map((entry) => entry.interactionType ?? "UNKNOWN"),
  };
}

function choiceConsumesQuotaRandomItem(choice: EventChoice, quota: DayEventQuota) {
  if (!choice.requiredItem || !quota.randomInventory.includes(choice.requiredItem)) return false;
  return Array.isArray(choice.inventoryRemove) && choice.inventoryRemove.includes(choice.requiredItem);
}

function validateDayEventQuota(event: LlmGeneratedEvent, quota: DayEventQuota) {
  if (quota.mustUseResourcePick && event.interactionType !== "RESOURCE_PICK") {
    return "配额要求本次必须生成 RESOURCE_PICK（3选1）事件。";
  }

  if (quota.mustConsumeRandomItem) {
    const matched = event.choices.some((choice) => choiceConsumesQuotaRandomItem(choice, quota));
    if (!matched) {
      return `配额要求本次至少有一个 choice 消耗随机物资：${quota.randomInventory.join("、")}。`;
    }
  }

  return null;
}

function summarizeCharacterState(character: GameState["characters"][number]) {
  return `${character.name}(${character.state})/${character.ability}:hp${character.health}/h${character.hunger}/t${character.thirst}/s${character.sick}/m${character.mood}`;
}

function buildDayEventMessages(
  state: GameState,
  chainContext: GameState["narrativeChain"],
  compact = false,
): Array<{ role: "system" | "user"; content: string }> {
  const ownedRandomItems = state.inventory.items
    .filter((item) => item.owned && item.kind === "random")
    .slice(0, 5)
    .map((item) => item.name);
  const ownedKeyItems = state.inventory.items
    .filter((item) => item.owned && item.kind !== "random")
    .slice(0, 2)
    .map((item) => item.name);
  const petInfo = state.pets.map((pet) => ({
    name: pet.name,
    adopted: pet.adopted,
    progress: pet.progress,
    description: pet.description.slice(0, 40),
  }));
  const recentHistory = state.history.length > 0 ? (compact ? buildCompactHistorySnapshot(state) : buildHistorySnapshot(state)) : undefined;
  const quota = buildDayEventQuota(state, ownedRandomItems, chainContext);
  const systemContent = compact
    ? "你是深海校园黑色幽默事件导演。只输出合法 JSON。总字数不超过 260。title<=10字，description<=36字，tags<=2，label<=6字，result<=18字。YES_NO=2个choices，RESOURCE_PICK=3个choices且 consumesResource=food/water/medkit，NONE=1个choice。遵守 quota：若 mustUseResourcePick=true，本次必须是 RESOURCE_PICK；若 mustConsumeRandomItem=true，本次至少一个 choice 必须填写 requiredItem，并在 inventoryRemove 中写入同名随机物资。RESOURCE_PICK 也可以同时要求 randomInventory 里的道具，但仍必须保留 consumesResource=food/water/medkit。遵守资源规则：HYGIENE只动health/sick不动food/water/道具；TRADE/PET才动food/water；MOOD/DANGER/CHARACTER/ENDING强关联背包道具(requiredItem+inventoryRemove)。可以酌情用 endingDelta 微量推进结局（1-2点），不要过度。"
    : "你是深海校园黑色幽默事件导演。只能输出 JSON。title<=10字，description<=36字，category 七选一，interactionType 四选一，tags<=2。label=玩家动作(动词开头，不写结果)，result=动作后果。优先基于当天资源、角色状态、最近一天余波和连锁主题生成事件。遵守配额而不是全局偏向：若 state.quota.mustUseResourcePick=true，本次 interactionType 必须为 RESOURCE_PICK；若 state.quota.mustConsumeRandomItem=true，本次至少一个 choice 必须消耗 state.randomInventory 中的随机物资，写法为 requiredItem=物资名 且 inventoryRemove=[同名物资]。RESOURCE_PICK 也允许同时绑定随机物资，即某个 choice 既有 consumesResource(food/water/medkit) 又有 requiredItem/inventoryRemove。若未触发配额，不要刻意偏向 ITEM_SELECT 或 YES_NO。YES_NO=2个choices，RESOURCE_PICK=3个choices且 consumesResource=food/water/medkit，NONE=1个choice。资源规则：HYGIENE只能动characterEffects.health/sick；TRADE和PET才动resourceDelta(food/water)；MOOD/DANGER/CHARACTER/ENDING必须强关联背包道具(requiredItem+inventoryRemove)；PET事件inventoryRemove和resourceDelta(food)可同时出现。你可以用 endingDelta 微量推进结局进度（1-2点），但主要结局事件在池中。注意有角色外出(away)时不要忽略他们的状态。";

  const expeditionSnapshot = state.expedition?.active ? {
    active: true,
    characterId: state.expedition.characterId,
    returnDay: state.expedition.returnDay,
  } : null;

  const categoryRules = {
    HYGIENE: "只动characterEffects(health/sick)，不动food/water/道具",
    TRADE: "只动resourceDelta(food/water)，不动道具",
    MOOD: "强关联背包道具(requiredItem+inventoryRemove)，不动food/water",
    PET: "前置事件动resourceDelta(food)换petProgress；领养后动food换petProgress+resourceDelta奖励",
    DANGER: "强关联背包道具(requiredItem+inventoryRemove)，不动food/water",
    CHARACTER: "强关联背包道具(requiredItem+inventoryRemove)，不动food/water",
    ENDING: "强关联背包道具(requiredItem+inventoryRemove)，不动food/water",
  };

  const userPayload = compact
    ? {
        world: "2077 年，海景第一高中沉在太平洋 3872 米深处，大家一边求生一边准备高考。",
        state: {
          day: state.day,
          resources: state.resources,
          characters: state.characters.map(summarizeCharacterState),
          randomInventory: ownedRandomItems,
          keyInventory: ownedKeyItems,
          pets: petInfo,
          recentHistory,
          quota,
          expedition: expeditionSnapshot,
          endingLines: state.endingLines.map((l) => l.endingKey),
          categoryRules,
        },
        chain: chainContext?.active ? { theme: chainContext.theme, day: chainContext.currentDay, maxDays: chainContext.maxDays } : undefined,
      }
    : {
        world: "深海校园生存黑色幽默。",
        state: {
          day: state.day,
          resources: state.resources,
          characters: state.characters.map(summarizeCharacterState),
          randomInventory: ownedRandomItems,
          keyInventory: ownedKeyItems,
          inventory: [...ownedRandomItems, ...ownedKeyItems],
          pets: petInfo,
          recentHistory,
          quota,
          expedition: expeditionSnapshot,
          endingLines: state.endingLines.map((l) => l.endingKey),
          categoryRules,
        },
        narrativeChain: chainContext?.active
          ? {
              theme: chainContext.theme,
              currentDay: chainContext.currentDay,
              maxDays: chainContext.maxDays,
            }
          : undefined,
      };

  return [
    { role: "system", content: systemContent },
    { role: "user", content: JSON.stringify(userPayload) },
  ];
}

function isLengthExhaustedError(error: unknown) {
  return error instanceof LlmGenerationError && /finish_reason=length/.test(error.detail ?? "");
}

function buildFreeTextJudgementMessages(
  event: ActiveEvent,
  playerInput: string,
  state: GameState,
  triggerChain: boolean,
  compact = false,
): Array<{ role: "system" | "user"; content: string }> {
  const systemContent = compact
    ? "只输出合法 JSON。格式固定为 {passed,narrative,resourcePreserved,sideEffects,triggersChain,chain}。narrative<=90字。resourcePreserved 只能含 food/water/medkit 布尔值。sideEffects.resourceDelta 只能含 food/water 数字。triggerChain=false 时不要输出 chain。"
    : "你是深海生存游戏裁定者。你必须且只能输出合法 JSON，不要输出解释文字或 markdown。返回格式固定为 {\"passed\":boolean,\"narrative\":string,\"resourcePreserved\":{\"food\":boolean,\"water\":boolean,\"medkit\":boolean},\"sideEffects\":{\"resourceDelta\":{\"food\"?:number,\"water\"?:number},\"characterEffects\"?:[]},\"triggersChain\":boolean,\"chain\"?:{\"arcId\":string,\"theme\":string,\"maxDays\":2|3}}。判断玩家自由文本方案是否合理、是否保住资源、是否产生副作用；合理有创意的方案可以保留资源，敷衍或荒谬方案应失败并附带惩罚。保持黑色幽默语气。narrative 不超过 120 字，禁止输出 success/output/resourcesChange/chain 数组等其他字段名。";

  const userPayload = compact
    ? {
        event: {
          title: event.title,
          description: event.description.slice(0, 32),
          interactionType: event.interactionType,
        },
        playerInput: playerInput.slice(0, 60),
        triggerChain,
        state: {
          day: state.day,
          resources: state.resources,
          characters: state.characters.map((character) => `${character.name}:${character.health}/${character.hunger}/${character.thirst}/${character.sick}/${character.mood}`),
        },
      }
    : {
        event: {
          title: event.title,
          description: event.description,
          category: event.category,
          interactionType: event.interactionType,
        },
        playerInput,
        triggerChain,
        state: {
          day: state.day,
          resources: state.resources,
          characters: state.characters.map((character) => ({
            name: character.name,
            status: `hp:${character.health}, hunger:${character.hunger}, thirst:${character.thirst}, sick:${character.sick}, mood:${character.mood}`,
          })),
          inventory: state.inventory.items.filter((item) => item.owned).slice(0, 3).map((item) => item.name),
          pets: state.pets.slice(0, 1).map((pet) => pet.name),
        },
      };

  return [
    { role: "system", content: systemContent },
    { role: "user", content: JSON.stringify(userPayload) },
  ];
}

function clampChainDays(length: number) {
  return Math.min(3, Math.max(2, length || 2));
}

function normalizeArcId(seed: string) {
  const normalized = seed.replace(/\s+/g, "").replace(/[^\w\u4e00-\u9fa5]/g, "").toLowerCase();
  return `chain_${normalized || "free_text"}`;
}

function coerceFreeTextChainPayload(value: unknown, fallbackTheme?: string) {
  const defaultTheme = fallbackTheme || "深海连锁事件";

  if (Array.isArray(value)) {
    const firstRecord = value.find(isRecord);
    const firstText = value.map(coerceTextValue).find((item): item is string => Boolean(item));
    const theme = coerceTextValue(
      firstRecord
        ? firstRecord.theme ?? firstRecord.title ?? firstRecord.arcTheme ?? firstRecord.arc_theme ?? firstRecord.name
        : firstText,
    ) || defaultTheme;
    const arcId = coerceTextValue(firstRecord ? firstRecord.arcId ?? firstRecord.arc_id : undefined) ?? normalizeArcId(theme);
    const maxDays = clampChainDays(
      coerceNumberValue(firstRecord ? firstRecord.maxDays ?? firstRecord.days ?? firstRecord.totalEventsInArc : undefined) ?? value.length,
    );
    return { arcId, theme, maxDays };
  }

  if (isRecord(value)) {
    const theme = coerceTextValue(value.theme ?? value.title ?? value.arcTheme ?? value.arc_theme ?? value.name) || defaultTheme;
    const arcId = coerceTextValue(value.arcId ?? value.arc_id) ?? normalizeArcId(theme);
    const maxDays = clampChainDays(coerceNumberValue(value.maxDays ?? value.days ?? value.totalEventsInArc) ?? 2);
    return { arcId, theme, maxDays };
  }

  const theme = coerceTextValue(value);
  if (theme) {
    return {
      arcId: normalizeArcId(theme),
      theme,
      maxDays: 2,
    };
  }

  if (value === true) {
    return {
      arcId: normalizeArcId(defaultTheme),
      theme: defaultTheme,
      maxDays: 2,
    };
  }

  return undefined;
}

function coerceFreeTextJudgementPayload(raw: unknown, triggerChain: boolean): unknown {
  if (!isRecord(raw)) return raw;

  const payload: Record<string, unknown> = { ...raw };

  payload.passed = coerceBooleanValue(payload.passed ?? payload.success ?? payload.approved ?? payload.valid);
  payload.narrative = coerceTextValue(payload.narrative ?? payload.output ?? payload.summary ?? payload.result ?? payload.story);

  const resourceChangePayload = isRecord(payload.resourcesChange)
    ? payload.resourcesChange
    : isRecord(payload.resourceDelta)
      ? payload.resourceDelta
      : undefined;

  if (payload.resourcePreserved === undefined && resourceChangePayload) {
    const delta = resourceChangePayload;
    payload.resourcePreserved = {
      food: (coerceNumberValue(delta.food) ?? -1) >= 0,
      water: (coerceNumberValue(delta.water) ?? -1) >= 0,
      medkit: (coerceNumberValue(delta.medkit) ?? -1) >= 0,
    };
  }

  if (isRecord(payload.resourcePreserved)) {
    payload.resourcePreserved = {
      food: coerceBooleanValue(payload.resourcePreserved.food),
      water: coerceBooleanValue(payload.resourcePreserved.water),
      medkit: coerceBooleanValue(payload.resourcePreserved.medkit),
    };
  }

  if (payload.sideEffects === undefined && resourceChangePayload) {
    payload.sideEffects = {
      resourceDelta: {
        food: coerceNumberValue(resourceChangePayload.food),
        water: coerceNumberValue(resourceChangePayload.water),
      },
    };
  }

  if (Array.isArray(payload.sideEffects)) {
    delete payload.sideEffects;
  }

  if (isRecord(payload.sideEffects) && isRecord(payload.sideEffects.resourceDelta)) {
    payload.sideEffects = {
      ...payload.sideEffects,
      resourceDelta: {
        food: coerceNumberValue(payload.sideEffects.resourceDelta.food),
        water: coerceNumberValue(payload.sideEffects.resourceDelta.water),
      },
    };
  }

  if (isRecord(payload.sideEffects)) {
    const sideEffectsPayload: Record<string, unknown> = { ...payload.sideEffects };
    const normalizedCharacterEffects = coerceCharacterEffects(
      sideEffectsPayload.characterEffects ?? sideEffectsPayload.character_effects,
    );
    if (normalizedCharacterEffects) sideEffectsPayload.characterEffects = normalizedCharacterEffects;
    else delete sideEffectsPayload.characterEffects;
    delete sideEffectsPayload.character_effects;
    payload.sideEffects = sideEffectsPayload;
  }

  const chainHint = coerceTextValue(payload.chainTheme ?? payload.chain_theme ?? payload.arcTheme ?? payload.arc_theme);
  const rawTriggersChain = coerceBooleanValue(
    payload.triggersChain ?? payload.triggerChain ?? payload.trigger_chain ?? payload.chainTriggered ?? payload.hasChain,
  );
  const chainInput = payload.chain ?? payload.followUpChain ?? payload.follow_up_chain ?? payload.narrativeChain;
  const normalizedChain = coerceFreeTextChainPayload(chainInput, chainHint);

  if (!triggerChain) {
    delete payload.chain;
    payload.triggersChain = false;
  } else {
    payload.triggersChain = rawTriggersChain ?? Boolean(normalizedChain);
    if (payload.triggersChain && normalizedChain) {
      payload.chain = normalizedChain;
    } else {
      delete payload.chain;
    }
  }

  if (isRecord(payload.chain)) {
    const chainPayload: Record<string, unknown> = { ...payload.chain };
    const normalizedChainPayload = coerceFreeTextChainPayload(chainPayload, chainHint);
    if (normalizedChainPayload) payload.chain = normalizedChainPayload;
  }

  return payload;
}

function isRecoverableFreeTextError(error: unknown) {
  if (!(error instanceof LlmGenerationError)) return false;
  return error.code === "invalid_json" || error.code === "empty_content" || /finish_reason=length/.test(error.detail ?? "");
}

function normalizeItemName(name: string) {
  return name.trim().replace(/\s+/g, " ");
}

function isEdibleItem(name: string) {
  return /(鱼干|泡面|零食|饭|肉|饼|面包|罐头|薯片|饮料|可乐|牛奶)/.test(name);
}

function fallbackChoiceLabel(
  choice: Record<string, unknown>,
  index: number,
  interactionType: string | undefined,
) {
  const fromAliases = [choice.label, choice.action, choice.text, choice.title]
    .find((value): value is string => typeof value === "string" && Boolean(value.trim()));
  if (fromAliases) return fromAliases.trim();

  if (interactionType === "NONE") return "继续";

  const fromResult = [choice.result, choice.outcome, choice.effect]
    .find((value): value is string => typeof value === "string" && Boolean(value.trim()));
  if (fromResult) {
    const cleaned = fromResult.replace(/[。！？!?，,；;：:].*$/, "").trim();
    if (cleaned) return cleaned.slice(0, 8);
  }

  return `选项${index + 1}`;
}

function fallbackChoiceResult(choice: Record<string, unknown>, label: string) {
  const fromAliases = [choice.result, choice.outcome, choice.effect, choice.description]
    .find((value): value is string => typeof value === "string" && Boolean(value.trim()));
  if (fromAliases) return fromAliases.trim();
  return `${label}后，局势继续变化。`;
}

function validateChoiceSemantics(choice: z.infer<typeof generatedChoiceSchema>) {
  const label = choice.label?.trim();
  const result = choice.result?.trim();
  if (!label || !result) return false;
  if (label === result) return false;
  return true;
}

function normalizeResourceLabel(resource: keyof GlobalResources) {
  if (resource === "food") return "消耗1份口粮";
  if (resource === "water") return "消耗1份饮水";
  return "消耗 1 医疗箱";
}

function normalizeResourcePickChoices(choices: EventChoice[]) {
  const order: Array<keyof GlobalResources> = ["food", "water", "medkit"];
  return order
    .map((resource) => choices.find((choice) => choice.consumesResource === resource))
    .filter(Boolean)
    .map((choice) => ({
      ...choice!,
      label: normalizeResourceLabel(choice!.consumesResource as keyof GlobalResources),
    }));
}

function normalizeChoiceId(choice: EventChoice, index: number, usedIds: Set<string>) {
  const rawId = choice.id?.trim();
  const preferredId = rawId || (choice.consumesResource ? `resource-${choice.consumesResource}` : `choice-${index}`);
  let normalizedId = preferredId;
  let suffix = 1;

  while (usedIds.has(normalizedId)) {
    normalizedId = `${preferredId}-${suffix}`;
    suffix += 1;
  }

  usedIds.add(normalizedId);
  return normalizedId;
}

function validateGeneratedEventPayload(payload: z.infer<typeof generatedEventSchema>) {
  if (payload.interactionType === "YES_NO" && payload.choices.length !== 2) return false;
  if (payload.interactionType === "NONE" && payload.choices.length !== 1) return false;
  if (payload.interactionType === "RESOURCE_PICK") {
    if (payload.choices.length !== 3) return false;
    const resources = new Set(payload.choices.map((choice) => choice.consumesResource));
    if (!resources.has("food") || !resources.has("water") || !resources.has("medkit")) return false;
  }
  return payload.choices.every(validateChoiceSemantics);
}

function repairChoiceSemantics(
  choice: z.infer<typeof generatedChoiceSchema>,
  index: number,
  interactionType: InteractionType,
) {
  const normalizedChoice: Record<string, unknown> = { ...choice };
  if (interactionType === "RESOURCE_PICK" && choice.consumesResource) {
    normalizedChoice.label = normalizeResourceLabel(choice.consumesResource);
  } else {
    normalizedChoice.label = fallbackChoiceLabel(normalizedChoice, index, interactionType);
  }

  const repairedResult = fallbackChoiceResult(normalizedChoice, String(normalizedChoice.label ?? `选项${index + 1}`));
  normalizedChoice.result = repairedResult === normalizedChoice.label
    ? `${String(normalizedChoice.label)}后，局势出现了新的变化。`
    : repairedResult;

  return normalizedChoice as z.infer<typeof generatedChoiceSchema>;
}

function repairGeneratedEventPayload(payload: z.infer<typeof generatedEventSchema>) {
  const interactionType = normalizeInteractionTypeForChoices(payload.interactionType, payload.choices) ?? "ITEM_SELECT";
  let choices = trimChoicesForInteractionType([...payload.choices], interactionType);

  if (interactionType === "RESOURCE_PICK" && choices.length === 3) {
    choices = assignResourcePickConsumesResources(
      choices.map((choice) => ({ ...choice })) as Record<string, unknown>[],
      ["food", "water", "medkit"],
    ) as z.infer<typeof generatedChoiceSchema>[];
  }

  choices = choices.map((choice, index) => repairChoiceSemantics(choice, index, interactionType));

  return {
    ...payload,
    interactionType,
    tags: payload.tags.slice(0, 6),
    choices,
  };
}

function normalizeGeneratedEvent(payload: z.infer<typeof generatedEventSchema>, day: number): LlmGeneratedEvent {
  const title = payload.title?.trim() || `Day ${day}`;
  const description = payload.description?.trim() || "今天似乎没什么特别的事情发生，但深海的寂静本身就是一种压迫。";
  const category: EventCategory = payload.category ?? "DANGER";
  const interactionType: InteractionType = payload.interactionType ?? inferInteractionTypeFromChoices(payload.choices) ?? "ITEM_SELECT";
  const baseChoices = payload.choices as EventChoice[];
  const reorderedChoices = interactionType === "RESOURCE_PICK" ? normalizeResourcePickChoices(baseChoices) : baseChoices;
  const usedIds = new Set<string>();
  const choices = reorderedChoices.map((choice, index) => ({
    ...choice,
    id: normalizeChoiceId(choice, index, usedIds),
  }));
  return {
    id: `llm-day-${day}-${Math.random().toString(36).slice(2, 8)}`,
    category,
    interactionType,
    title,
    description,
    tags: payload.tags,
    choices,
    chain: payload.chain
      ? {
          isPartOfChain: payload.chain.isPartOfChain,
          arcId: payload.chain.arcId,
          arcTheme: payload.chain.arcTheme,
          totalEventsInArc: payload.chain.totalEventsInArc,
          endingKey: payload.chain.endingKey,
        }
      : undefined,
  };
}

function normalizePetId(name: string) {
  return `pet_${name.replace(/\s+/g, "").replace(/[^\w\u4e00-\u9fa5]/g, "").toLowerCase()}`;
}

function normalizeFreeTextJudgement(
  judgement: z.infer<typeof freeTextJudgementSchema>,
  triggerChain: boolean,
): FreeTextJudgement {
  const resourcePreserved = {
    food: judgement.resourcePreserved?.food ?? false,
    water: judgement.resourcePreserved?.water ?? false,
    medkit: judgement.resourcePreserved?.medkit ?? false,
  };

  const chain =
    triggerChain && judgement.chain
      ? {
          arcId: judgement.chain.arcId,
          theme: judgement.chain.theme,
          maxDays: judgement.chain.maxDays,
        }
      : undefined;

  return {
    passed: judgement.passed ?? false,
    narrative:
      judgement.narrative?.trim() || "广播室只收到了一段残缺的回复。系统无法完整理解你的方案，因此本次尝试按失败处理。",
    resourcePreserved,
    sideEffects: {
      resourceDelta: judgement.sideEffects?.resourceDelta,
      characterEffects: judgement.sideEffects?.characterEffects?.map((effect) => ({
        target: effect.target,
        characterId: effect.characterId,
        health: effect.health,
        hunger: effect.hunger,
        thirst: effect.thirst,
        sick: effect.sick,
        mood: effect.mood,
      })),
    },
    triggersChain: triggerChain && Boolean(judgement.triggersChain && chain),
    chain,
  };
}

function parseGeneratedDayEventPayload(rawPayload: unknown, day: number) {
  const normalizedPayload = unwrapGeneratedEventPayload(rawPayload);
  const coercedPayload = coerceEventPayload(normalizedPayload);
  const parsed = generatedEventSchema.safeParse(coercedPayload);
  if (!parsed.success) {
    console.error("[generateDayEvent] schema mismatch", {
      day,
      zodErrors: parsed.error.issues,
      rawPayload: JSON.stringify(coercedPayload, null, 2).slice(0, 800),
      unwrappedFrom: JSON.stringify(rawPayload, null, 2).slice(0, 500),
    });
    const detail = summarizeZodError(parsed.error);
    throwGenerationError("schema_validation_failed", "LLM 返回结构不符合事件协议", detail, coercedPayload);
  }

  const repairedPayload = repairGeneratedEventPayload(parsed.data);
  if (!validateGeneratedEventPayload(repairedPayload)) {
    const detail = `interactionType=${repairedPayload.interactionType}, choices=${repairedPayload.choices.length}`;
    throwGenerationError("event_payload_invalid", "LLM 事件未通过语义校验", detail, repairedPayload);
  }

  return normalizeGeneratedEvent(repairedPayload, day);
}

function buildDayEventRequestOptions(day: number, compact: boolean): RequestBodyOptions {
  if (compact) {
    return {
      temperature: 0.1,
      maxTokens: 3200,
      forceJsonObject: true,
    };
  }
  return {
    temperature: day <= 1 ? 0.2 : 0.3,
    maxTokens: day <= 1 ? 1200 : 1800,
  };
}

async function attemptGenerateDayEvent(
  state: GameState,
  chainContext: GameState["narrativeChain"],
): Promise<{ event: LlmGeneratedEvent; attempts: number; droppedChainContext: boolean }> {
  const dayEventTimeoutMs = state.day <= 1 ? 20_000 : 15_000;
  const compactModes = state.day >= 3 ? [true] : [false, true];
  const quota = buildDayEventQuota(
    state,
    state.inventory.items
      .filter((item) => item.owned && item.kind === "random")
      .slice(0, 5)
      .map((item) => item.name),
    chainContext,
  );
  let totalAttempts = 0;
  let lastError: unknown = null;

  for (const compact of compactModes) {
    const label = compact ? "generateDayEvent.compact" : "generateDayEvent";
    const request = await requestJsonWithRetryDetailed(
      buildDayEventMessages(state, chainContext, compact),
      dayEventTimeoutMs,
      label,
      buildDayEventRequestOptions(state.day, compact),
    );
    totalAttempts += request.attempts;

    if (!request.ok) {
      const failedRequest = request as Extract<JsonRequestResult, { ok: false }>;
      lastError = new LlmGenerationError(
        failedRequest.reason,
        `${label} 请求失败`,
        buildTraceSummary(label, dayEventTimeoutMs, failedRequest.traces, failedRequest.totalElapsedMs),
      );
      continue;
    }

    try {
      const event = parseGeneratedDayEventPayload(request.payload, state.day);
      const quotaFailure = validateDayEventQuota(event, quota);
      if (quotaFailure) {
        throw new LlmGenerationError("event_quota_not_met", "LLM 事件未满足当前配额要求", quotaFailure);
      }
      return {
        event,
        attempts: totalAttempts,
        droppedChainContext: false,
      };
    } catch (error) {
      lastError = error;
      console.warn("[generateDayEvent] prompt variant rejected", {
        day: state.day,
        compact,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  throw lastError ?? new Error("generateDayEvent failed without detail");
}

function shouldRetryDayEventWithoutChain(error: unknown) {
  if (!(error instanceof LlmGenerationError)) return false;
  return !["llm_disabled", "missing_api_key", "http_401", "http_403"].includes(error.code);
}

export async function generateInitialLoadout(): Promise<{ items: string[]; pet: PetState }> {
  const request = await requestJsonOrThrow([
    {
      role: "system",
      content:
        "你是深海校园生存游戏的开局导演。你必须且只能输出合法 JSON，不要输出解释、markdown 或代码块。格式固定为 {\"items\":[\"道具1\",...共7个],\"pet\":{\"name\":\"名字\",\"description\":\"描述\",\"id\":\"可选id\"}}。道具必须是 7 个不重复的校园深海风格物品，不能是食物、饮料、医疗箱或试卷；宠物只生成 1 只，不能是狗。",
    },
    {
      role: "user",
      content: JSON.stringify({
        world: "2077 年，海景第一高中沉入深海 3872 米，教学楼仍然维持运转。",
        constraints: [
          "只返回 7 个道具名",
          "再返回 1 只随机宠物，不要是深海狗",
          "不要出现食物、饮水、医疗箱、高考试卷",
          "道具适合校园与深海混合场景",
          "每个名字控制在 3 到 12 个汉字内",
        ],
      }),
    },
  ], 20_000, "generateInitialLoadout", { temperature: 0.2, maxTokens: 400 });

  const parsed = initialLoadoutSchema.safeParse(request.payload);
  if (!parsed.success) {
    throwGenerationError("initial_loadout_schema_invalid", "初始化内容结构不符合协议", summarizeZodError(parsed.error), request.payload);
  }

  const deduped = Array.from(new Set(parsed.data.items.map(normalizeItemName))).filter((item) => item && !isEdibleItem(item));
  if (deduped.length < 7) {
    throwGenerationError(
      "initial_loadout_items_invalid",
      "初始化物资不足 7 个或包含非法条目",
      JSON.stringify(parsed.data.items),
      parsed.data,
    );
  }

  return {
    items: deduped.slice(0, 7),
    pet: {
      id: normalizePetId(parsed.data.pet.id || parsed.data.pet.name),
      name: normalizeItemName(parsed.data.pet.name),
      description: parsed.data.pet.description.trim(),
      adopted: false,
      progress: 0,
    },
  };
}

export async function generateRandomEndingLines(): Promise<EndingLine[]> {
  const fixedLines: EndingLine[] = FIXED_ENDING_KEYS.map((key) => {
    const meta: Record<string, { name: string; theme: string }> = {
      vacation: { name: "终于放假", theme: "援救信号被收到，海平面的另一端传来生还者的回音" },
      cancelExam: { name: "高考取消", theme: "马建国的公式指向了通往海面的数学路径" },
      petTakeover: { name: "宠物占领学校", theme: "深海宠物们正在组织一场校园政变" },
    };
    return { endingKey: key, name: meta[key].name, theme: meta[key].theme, isFixed: true };
  });

  const request = await requestJsonOrThrow(
    [
      {
        role: "system",
        content:
          "你是深海校园生存游戏的结局导演。输出合法 JSON，格式固定为 {\"lines\":[{\"name\":\"结局名\",\"theme\":\"一句话主题\"},...共3个]}。"
          + "3 条随机结局线必须与深海校园世界观一致：荒诞、黑色幽默、互联网梗风。结局名 3-8 字，主题 10-40 字。"
          + "每条线必须独特，不与已有的「终于放假」「高考取消」「宠物占领学校」重复。",
      },
      {
        role: "user",
        content: JSON.stringify({
          world: "2077 年，海景第一高中沉入太平洋 3872 米深处，师生们在教学楼里艰难求生。",
          existing: ["终于放假", "高考取消", "宠物占领学校"],
          constraints: ["3 条全新的支线结局", "不重复已有结局", "荒诞黑色幽默风", "每条名字 3-8 字，主题 10-40 字"],
        }),
      },
    ],
    15_000,
    "generateRandomEndingLines",
    { temperature: 0.4, maxTokens: 400 },
  );

  const parsed = endingLinesSchema.safeParse(request.payload);
  if (!parsed.success) {
    throwGenerationError("ending_lines_schema_invalid", "随机结局线结构不符合协议", summarizeZodError(parsed.error), request.payload);
  }

  return [
    ...fixedLines,
    ...parsed.data.lines.map((line, index) => ({
      endingKey: `random_${index + 1}`,
      name: line.name.trim(),
      theme: line.theme.trim(),
      isFixed: false,
    })),
  ];
}

export async function generatePoolEvent(
  slot: PoolEventSlot,
  sameLineHistory: Array<{ title: string; description: string; choices: Array<{ label: string; result: string }> }>,
  game: GameState,
): Promise<LlmGeneratedEvent> {
  const isFinal = slot.stage === 99;
  const systemContent = isFinal
    ? "你是深海校园生存游戏的结局导演。输出合法 JSON。这是结局线「{name}」{theme} 的终局事件。"
      + "interactionType 必须为 YES_NO，category 为 ENDING，2 个 choices。"
      + "endingDelta 必须设为 {{ \"{endingKey}\": 10 }} 以确保触发结局。"
      + "保持黑色幽默风格。"
    : "你是深海校园生存游戏的事件导演。输出合法 JSON。这是结局线「{name}」{theme} 的第 {stage} 个前置事件。"
      + "前序事件已列出，请保持主题呼应和因果连续性。"
      + "interactionType 可为 YES_NO/RESOURCE_PICK/ITEM_SELECT，category 避免 ENDING。"
      + "endingDelta 设为 {{ \"{endingKey}\": 1-2 }}。保持黑色幽默风格。";

  const endingLine = game.endingLines.find((line) => line.endingKey === slot.endingKey);
  const lineName = endingLine?.name ?? slot.endingKey;
  const lineTheme = endingLine?.theme ?? "";

  const request = await requestJsonOrThrow(
    [
      {
        role: "system",
        content: systemContent
          .replace("{name}", lineName)
          .replace("{theme}", lineTheme)
          .replace("{stage}", String(slot.stage))
          .replace("{endingKey}", slot.endingKey)
          .replace("{endingKey}", slot.endingKey),
      },
      {
        role: "user",
        content: JSON.stringify({
          endingKey: slot.endingKey,
          endingName: lineName,
          endingTheme: lineTheme,
          stage: slot.stage,
          isFinal,
          previousEvents: sameLineHistory,
          gameState: {
            day: game.day,
            characters: game.characters.map((c) => `${c.name}:${c.state}`),
          },
        }),
      },
    ],
    15_000,
    `generatePoolEvent_${slot.id}`,
    { temperature: 0.3, maxTokens: 1200 },
  );

  return parseGeneratedDayEventPayload(request.payload, game.day);
}

export async function generateDayEvent(
  state: GameState,
  chainContext = state.narrativeChain,
): Promise<{ event: LlmGeneratedEvent; debug: DayEventDebug }> {
  if (state.llmMode !== "enabled") {
    throwGenerationError("llm_disabled", "generateDayEvent 在 LLM 关闭时被调用", "当前对局未开启 LLM。");
  }

  try {
    const result = await attemptGenerateDayEvent(state, chainContext);
    console.info("[generateDayEvent] success", {
      day: state.day,
      title: result.event.title,
      interactionType: result.event.interactionType,
      attempts: result.attempts,
      droppedChainContext: false,
    });
    return {
      event: result.event,
      debug: {
        source: "llm",
        status: "success",
        reason: null,
        detail: null,
        attempts: result.attempts,
        lastRequestedDay: state.day,
        eventTitle: result.event.title,
        interactionType: result.event.interactionType,
      } satisfies DayEventDebug,
    };
  } catch (error) {
    if (!chainContext?.active || !shouldRetryDayEventWithoutChain(error)) throw error;
    console.warn("[generateDayEvent] retrying without chain context", {
      day: state.day,
      code: error.code,
      detail: error.detail,
    });
    const fallbackResult = await attemptGenerateDayEvent(state, null);
    console.info("[generateDayEvent] success after dropping chain context", {
      day: state.day,
      title: fallbackResult.event.title,
      interactionType: fallbackResult.event.interactionType,
      attempts: fallbackResult.attempts,
    });
    return {
      event: fallbackResult.event,
      debug: {
        source: "llm",
        status: "success",
        reason: "chain_context_dropped",
        detail: error.detail,
        attempts: fallbackResult.attempts,
        lastRequestedDay: state.day,
        eventTitle: fallbackResult.event.title,
        interactionType: fallbackResult.event.interactionType,
      } satisfies DayEventDebug,
    };
  }
}

export async function judgeFreeText(event: ActiveEvent, playerInput: string, state: GameState, triggerChain: boolean) {
  if (state.llmMode !== "enabled") {
    throwGenerationError("llm_disabled", "judgeFreeText 在 LLM 关闭时被调用", "当前对局未开启 LLM。");
  }

  let request;
  try {
    request = await requestJsonOrThrow(buildFreeTextJudgementMessages(event, playerInput, state, triggerChain), 12_000, "judgeFreeText");
  } catch (error) {
    if (!isRecoverableFreeTextError(error)) throw error;
    console.warn("[judgeFreeText] retrying with compact prompt after malformed output", {
      detail: error.detail,
      code: error.code,
    });
    request = await requestJsonOrThrow(
      buildFreeTextJudgementMessages(event, playerInput, state, triggerChain, true),
      12_000,
      "judgeFreeText",
      { temperature: 0.1, maxTokens: 900 },
    );
  }

  const coercedPayload = coerceFreeTextJudgementPayload(request.payload, triggerChain);
  const parsed = freeTextJudgementSchema.safeParse(coercedPayload);
  if (!parsed.success) {
    throwGenerationError("free_text_schema_invalid", "自由文本裁定返回结构不符合协议", summarizeZodError(parsed.error), coercedPayload);
  }
  return normalizeFreeTextJudgement(parsed.data, triggerChain);
}

export async function enhanceDiaryCopy(report: DayReport, state: GameState) {
  if (state.llmMode !== "enabled") return null;

  const payload = await requestJsonWithRetry([
    {
      role: "system",
      content: "你是深海校园广播站，只输出 JSON。请把摘要改写成带黑色幽默的日记，但不要改动事实。",
    },
    {
      role: "user",
      content: JSON.stringify({
        day: report.day,
        title: report.title,
        summary: report.summary,
        highlights: report.highlights,
      }),
    },
  ], 10_000);

  const parsed = diarySchema.safeParse(payload);
  return parsed.success ? parsed.data.diary : null;
}

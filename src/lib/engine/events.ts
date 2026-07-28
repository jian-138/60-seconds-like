import type {
  ActiveEvent,
  EndingKey,
  EventChoice,
  EventHistory,
  FreeTextJudgement,
  GameState,
  LlmGeneratedEvent,
} from "@/types/game";
import { MAX_MOOD, clampStat, normalizeCharacter, cloneCharacters, applyCharacterEffect, getCharacterConditionText, getMoodText, getLivingCharacters, getHomeCharacters } from "./characters";
import { MAX_RESOURCE, clampResource, formatResourceStock } from "./resources";
import { ENDING_THRESHOLD, clampEnding, pickAnyEndingEvent } from "./endings";
import { getInventoryItems, setInventoryOwnership, applyInventoryChanges, createInitialInventory } from "./inventory";
import { buildDiaryReport } from "./diary";

const PET_THRESHOLD = 100;

// Re-export commonly used functions from sibling modules
export { getLivingCharacters, getHomeCharacters, getCharacterConditionText, getMoodText } from "./characters";
export { formatResourceStock } from "./resources";
export { clampEnding, ENDING_THRESHOLD, pickFixedEndingEvent } from "./endings";
export { getInventoryItems, setInventoryOwnership, applyInventoryChanges, createInitialInventory } from "./inventory";
export { buildDiaryReport } from "./diary";

export function applySupplySelection(state: GameState, selection: Record<string, { food: boolean; water: boolean; medkit: boolean }>): GameState {
  const next: GameState = {
    ...state,
    characters: cloneCharacters(state.characters),
    resources: { ...state.resources },
    inventory: { items: state.inventory.items.map((item) => ({ ...item })) },
  };
  next.characters.forEach((character) => {
    if (character.state === "dead" || character.state === "away") return;
    const current = selection[character.id];
    if (!current) return;
    if (current.food && next.resources.food > 0) { next.resources.food -= 1; character.hunger = clampStat(character.hunger + 2); character.sick = clampStat(character.sick - 1); }
    if (current.water && next.resources.water > 0) { next.resources.water -= 1; character.thirst = clampStat(character.thirst + 2); }
    if (current.medkit && next.resources.medkit && character.state !== "mad") { next.resources.medkit = false; character.sick = 0; setInventoryOwnership(next.inventory.items, "医疗箱", false, "已消耗"); }
  });
  next.characters = next.characters.map(normalizeCharacter);
  return next;
}

function getChoiceDisabledReason(state: GameState, choice: EventChoice) {
  const ownedItems = state.inventory.items.filter((item) => item.owned).map((item) => item.name);
  if (choice.requiredItem && !ownedItems.includes(choice.requiredItem)) return `缺少 ${choice.requiredItem}`;
  if (choice.consumesResource === "food" && state.resources.food < 1) return "Food 不足";
  if (choice.consumesResource === "water" && state.resources.water < 1) return "Water 不足";
  if (choice.consumesResource === "medkit" && !state.resources.medkit) return "医疗箱不足";
  return undefined;
}

function toActiveEvent(event: LlmGeneratedEvent, state: GameState): ActiveEvent {
  const ending = pickAnyEndingEvent(state);
  if (ending) return ending;
  return { id: event.id, title: event.title, description: event.description, category: event.category, interactionType: event.interactionType, tags: event.tags, chain: event.chain, choices: event.choices.map((choice) => ({ ...choice, disabledReason: getChoiceDisabledReason(state, choice) })) };
}

export function pickEventForState(state: GameState, pendingDayEvent?: LlmGeneratedEvent | null): ActiveEvent {
  const ending = pickAnyEndingEvent(state);
  if (ending) return ending;
  if (pendingDayEvent) return toActiveEvent(pendingDayEvent, state);
  throw new Error("pickEventForState() 缺少 pendingDayEvent，且没有可触发的固定结局。");
}

export function applyLlmChoiceEffects(state: GameState, choice: EventChoice) {
  const next: GameState = {
    ...state,
    resources: { ...state.resources },
    characters: cloneCharacters(state.characters),
    inventory: { items: state.inventory.items.map((item) => ({ ...item })) },
    pets: state.pets.map((pet) => ({ ...pet })),
    endings: { ...state.endings },
  };
  if (choice.consumesResource === "food" && next.resources.food > 0) next.resources.food -= 1;
  if (choice.consumesResource === "water" && next.resources.water > 0) next.resources.water -= 1;
  if (choice.consumesResource === "medkit" && next.resources.medkit) { next.resources.medkit = false; setInventoryOwnership(next.inventory.items, "医疗箱", false, "已消耗"); }
  if (choice.resourceDelta?.food) next.resources.food += choice.resourceDelta.food;
  if (choice.resourceDelta?.water) next.resources.water += choice.resourceDelta.water;
  next.resources.food = clampResource(next.resources.food);
  next.resources.water = clampResource(next.resources.water);
  choice.characterEffects?.forEach((effect) => applyCharacterEffect(next.characters, effect));
  next.characters = next.characters.map(normalizeCharacter);
  applyInventoryChanges(state, next.inventory.items, choice.inventoryAdd, choice.inventoryRemove);
  Object.entries(choice.endingDelta ?? {}).forEach(([key, value]) => {
    next.endings[key as EndingKey] = clampEnding((next.endings[key as EndingKey] ?? 0) + (value ?? 0));
  });
  Object.entries(choice.petProgress ?? {}).forEach(([petId, amount]) => {
    const pet = next.pets.find((item) => item.id === petId);
    if (!pet) return;
    pet.progress += amount ?? 0;
    if (pet.progress >= PET_THRESHOLD && !pet.adopted) {
      pet.adopted = true; pet.progress = PET_THRESHOLD;
      next.characters = next.characters.map((character) =>
        character.state === "dead" ? character : normalizeCharacter({ ...character, mood: MAX_MOOD }));
    }
  });
  if (next.expedition && choice.expeditionDelta) {
    next.expedition.riskBonus += choice.expeditionDelta.riskBonus ?? 0;
    next.expedition.rewardBonus += choice.expeditionDelta.rewardBonus ?? 0;
    next.expedition.returnDay += choice.expeditionDelta.returnDayDelta ?? 0;
  }
  return next;
}

export function createNarrativeChain(
  chainInfo: NonNullable<FreeTextJudgement["chain"]>, state: GameState, playerInput?: string, endingKey?: EndingKey,
): NonNullable<GameState["narrativeChain"]> {
  return { active: true, arcId: chainInfo.arcId, dayStarted: state.day, theme: chainInfo.theme, currentDay: 1, maxDays: chainInfo.maxDays, endingKey, triggeredByFreeText: Boolean(playerInput), playerInput };
}

function getEndingLabel(active: ActiveEvent) {
  if (active.id === "ending_vacation") return "《终于放假》";
  if (active.id === "ending_cancel_exam") return "《高考取消》";
  if (active.id === "ending_pet_takeover") return "《宠物占领学校》";
  return active.title;
}

export function resolveEventChoice(state: GameState, choiceId: string): GameState {
  const active = state.currentEvent;
  if (!active) return state;
  const choice = active.choices.find((item) => item.id === choiceId);
  if (!choice || choice.disabledReason) return state;
  const applied = applyLlmChoiceEffects(state, choice);
  let nextChain = applied.narrativeChain;
  let historyResult = choice.result;
  if (state.narrativeChain?.active) {
    if (!choice.isChainCorrect) { nextChain = null; historyResult = `${choice.result} 事件链当场断裂了。`; }
    else if (state.narrativeChain.currentDay >= state.narrativeChain.maxDays) {
      if (state.narrativeChain.endingKey) applied.endings[state.narrativeChain.endingKey] = clampEnding((applied.endings[state.narrativeChain.endingKey] ?? 0) + 2);
      nextChain = null;
    } else { nextChain = { ...state.narrativeChain, currentDay: state.narrativeChain.currentDay + 1 }; }
  }
  const historyEntry: EventHistory = { day: state.day, eventId: active.id, category: active.category, interactionType: active.interactionType, title: active.title, choiceId: choice.id, result: historyResult, inventoryConsumed: choice.inventoryRemove?.slice(0, 4) };
  applied.narrativeChain = nextChain;
  if (active.category === "ENDING") {
    const ending = getEndingLabel(active);
    return { ...applied, currentEvent: null, phase: "game_over" as const, currentEnding: ending, history: [...applied.history, historyEntry], report: { day: applied.day, title: ending, summary: choice.result, highlights: [choice.result, "深海广播把这件事写进了学校最后一份通报。"] }, ui: { ...applied.ui, activeOverlay: "game_over" as const, hasUnreadDiary: false, diaryEnhanced: null, eventEnhanced: null } };
  }
  const advanced = { ...applied, day: applied.day + 1, currentEvent: null, history: [...applied.history, historyEntry] };
  return buildDiaryReport(advanced, historyEntry);
}

export function applyFreeTextJudgement(state: GameState, judgement: FreeTextJudgement, playerInput: string) {
  const next: GameState = {
    ...state, resources: { ...state.resources }, characters: cloneCharacters(state.characters),
    inventory: { items: state.inventory.items.map((item) => ({ ...item })) }, endings: { ...state.endings },
    ui: { ...state.ui, freeTextJudgement: judgement },
  };
  if (judgement.sideEffects.resourceDelta?.food) next.resources.food = clampResource(next.resources.food + judgement.sideEffects.resourceDelta.food);
  if (judgement.sideEffects.resourceDelta?.water) next.resources.water = clampResource(next.resources.water + judgement.sideEffects.resourceDelta.water);
  judgement.sideEffects.characterEffects?.forEach((effect) => applyCharacterEffect(next.characters, effect));
  next.characters = next.characters.map(normalizeCharacter);
  if (judgement.triggersChain && judgement.chain) next.narrativeChain = createNarrativeChain(judgement.chain, state, playerInput);
  return next;
}

export function resolveFreeTextJudgement(state: GameState, playerInput: string): GameState {
  const active = state.currentEvent;
  const judgement = state.ui.freeTextJudgement;
  if (!active || !judgement) {
    console.warn("[resolveFreeTextJudgement] guard hit", { hasActive: Boolean(active), hasJudgement: Boolean(judgement), phase: state.phase, day: state.day });
    return state;
  }
  const applied = applyFreeTextJudgement(state, judgement, playerInput);
  const historyEntry: EventHistory = { day: state.day, eventId: active.id, category: active.category, interactionType: active.interactionType, title: active.title, choiceId: "free_text", result: judgement.narrative };
  const advanced = { ...applied, day: applied.day + 1, currentEvent: null, history: [...applied.history, historyEntry], ui: { ...applied.ui, freeTextJudgement: null } };
  return buildDiaryReport(advanced, historyEntry);
}

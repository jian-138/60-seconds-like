import { buildInitialRandomInventoryItems, buildInventoryItem, createInitialPets, fixedEndingTemplates, fixedItems, initialCharacters } from "@/data/gameData";
import type { PetState } from "@/types/game";
import type {
  ActiveEvent,
  CharacterEffect,
  CharacterState,
  DayReport,
  EndingKey,
  EventChoice,
  EventHistory,
  ExpeditionPlan,
  ExpeditionState,
  FreeTextJudgement,
  GameState,
  GlobalResources,
  InventoryItem,
  LlmGeneratedEvent,
  SupplySelection,
} from "@/types/game";

const MAX_STAT = 6;
const PET_THRESHOLD = 100;
const MAX_MOOD = 3;
const ENDING_THRESHOLD = 10;
const MAX_RESOURCE = 10;
const RESOURCE_PORTIONS_PER_PACK = 3;

function clampStat(value: number) {
  return Math.max(0, Math.min(MAX_STAT, value));
}

function clampMood(value: number) {
  return Math.max(0, Math.min(MAX_MOOD, value));
}

function clampResource(value: number) {
  return Math.max(0, Math.min(MAX_RESOURCE, value));
}

function clampEnding(value: number) {
  return Math.max(0, Math.min(ENDING_THRESHOLD, value));
}

export function formatResourceStock(resource: keyof Pick<GlobalResources, "food" | "water">, amount: number) {
  const packLabel = resource === "food" ? "罐" : "瓶";
  const displayLabel = resource === "food" ? "Food" : "Water";
  const packCount = Math.ceil(amount / RESOURCE_PORTIONS_PER_PACK);
  return `${displayLabel} ${amount} 份${packCount > 0 ? `（约 ${packCount} ${packLabel}）` : ""}`;
}

function sample<T>(items: T[]) {
  return items[Math.floor(Math.random() * items.length)];
}

function cloneCharacters(characters: CharacterState[]) {
  return characters.map((character) => ({ ...character }));
}

function cloneInventoryItems(items: InventoryItem[]) {
  return items.map((item) => ({ ...item }));
}

function normalizeCharacter(character: CharacterState): CharacterState {
  const next = { ...character };
  next.health = clampStat(next.health);
  next.hunger = clampStat(next.hunger);
  next.thirst = clampStat(next.thirst);
  next.sick = clampStat(next.sick);
  next.mood = clampMood(next.mood);
  if (next.health <= 0 || next.hunger <= 0 || next.thirst <= 0 || next.sick >= MAX_STAT) {
    next.health = 0;
    next.state = "dead";
    next.mood = 0;
    return next;
  }
  if (next.state !== "away") {
    next.state = next.mood > 0 ? "home" : "mad";
  }
  return next;
}

function createInitialInventory(randomItems: string[], hasMedkit: boolean) {
  return {
    items: [
      ...buildInitialRandomInventoryItems(randomItems, hasMedkit),
      ...fixedItems.map((name) => buildInventoryItem(name, { kind: "fixed" })),
      buildInventoryItem("医疗箱", {
        owned: hasMedkit,
        kind: "medical",
        sourceLabel: hasMedkit ? "初始获得" : "尚未获得",
        acquiredDay: hasMedkit ? 1 : null,
      }),
    ],
  };
}

function setInventoryOwnership(items: InventoryItem[], name: string, owned: boolean, sourceLabel?: string, acquiredDay?: number | null) {
  const found = items.find((item) => item.name === name);
  if (found) {
    found.owned = owned;
    if (sourceLabel) found.sourceLabel = sourceLabel;
    if (typeof acquiredDay !== "undefined") found.acquiredDay = acquiredDay;
    return;
  }
  items.push(
    buildInventoryItem(name, {
      owned,
      kind: name === "高考试卷" ? "fixed" : name === "医疗箱" ? "medical" : "random",
      sourceType: sourceLabel?.includes("探索") ? "expedition" : sourceLabel?.includes("事件") ? "event" : "initial",
      sourceLabel: sourceLabel ?? (owned ? "初始获得" : "尚未获得"),
      acquiredDay: acquiredDay ?? null,
    }),
  );
}

function applyInventoryChanges(state: GameState, items: InventoryItem[], add: string[] = [], remove: string[] = [], sourceLabel?: string) {
  remove.forEach((name) => setInventoryOwnership(items, name, false));
  add.forEach((name) => setInventoryOwnership(items, name, true, sourceLabel ?? `第 ${state.day} 天事件获得`, state.day));
}

export function getInventoryItems(state: GameState) {
  return state.inventory.items.filter((item) => item.owned).map((item) => item.name);
}

export function getLivingCharacters(state: GameState) {
  return state.characters.filter((character) => character.state !== "dead");
}

export function getHomeCharacters(state: GameState) {
  return state.characters.filter((character) => character.state === "home" || character.state === "mad");
}

export function getCharacterConditionText(character: CharacterState) {
  const hunger =
    character.hunger >= 5 ? "状态良好" : character.hunger >= 3 ? "有些饿了" : character.hunger >= 1 ? "非常饥饿" : "濒危";
  const thirst =
    character.thirst >= 5 ? "水分稳定" : character.thirst >= 3 ? "开始缺水" : character.thirst >= 1 ? "严重缺水" : "濒危";
  const mood = getMoodText(character.mood);
  const health = character.sick >= 4 ? "感染严重" : character.health >= 5 ? "身体稳定" : "状态不佳";
  return [hunger, thirst, mood, health].join(" / ");
}

export function getMoodText(mood: number) {
  if (mood >= 3) return "心态稳定";
  if (mood === 2) return "情绪低落";
  if (mood === 1) return "濒临崩溃";
  return "精神失控";
}

function buildInitialReport(state: Omit<GameState, "report" | "currentEvent" | "currentEnding" | "ui">): DayReport {
  const items = state.inventory.items
    .filter((item) => item.kind === "random" && item.owned)
    .slice(0, 3)
    .map((item) => item.name)
    .join("、");
  return {
    day: state.day,
    title: "Day 1：海景第一高中仍在营业",
    summary: "广播还能响，窗外只有海。你们决定先在教学楼里撑过第一轮混乱。",
    highlights: [
      `初始库存：${formatResourceStock("food", state.resources.food)}，${formatResourceStock("water", state.resources.water)}`,
      `固定道具：${state.inventory.items.filter((item) => item.kind !== "random" && item.owned).map((item) => item.name).join("、")}`,
      `随机道具示例：${items || "今天的物资还在海雾里慢慢浮现"}`,
    ],
  };
}

export function createInitialGame(llmMode: GameState["llmMode"], initialRandomItems: string[] = [], pet2?: PetState): GameState {
  const hasMedkit = Math.random() < 0.45;
  const baseState: Omit<GameState, "report" | "currentEvent" | "currentEnding" | "ui"> = {
    day: 1,
    phase: "diary" as const,
    llmMode,
    itemsGenerated: initialRandomItems.length > 0 && Boolean(pet2),
    loadoutStatus: llmMode === "enabled" ? (initialRandomItems.length > 0 ? "ready" : "pending") : "disabled",
    loadoutError: null,
    resources: {
      food: 4 + Math.floor(Math.random() * 4),
      water: 4 + Math.floor(Math.random() * 4),
      medkit: hasMedkit,
    },
    characters: cloneCharacters(initialCharacters),
    inventory: createInitialInventory(initialRandomItems, hasMedkit),
    pets: createInitialPets(pet2).map((pet) => ({ ...pet })),
    endings: {
      vacation: 0,
      cancelExam: 0,
      petTakeover: 0,
    },
    expeditionPrepared: false,
    expedition: null,
    history: [] as EventHistory[],
    narrativeChain: null,
    dayContentLoading: false,
    dayEventDebug: {
      source: "idle",
      status: "idle",
      reason: null,
      detail: null,
      attempts: 0,
      lastRequestedDay: null,
      eventTitle: null,
      interactionType: null,
    },
  };

  return {
    ...baseState,
    report: buildInitialReport(baseState),
    currentEvent: null,
    currentEnding: null,
    ui: {
      activeOverlay: "diary",
      hasUnreadDiary: true,
      selectedCharacterId: null,
      debugOpen: false,
      diaryEnhanced: null,
      eventEnhanced: null,
      freeTextJudgement: null,
    },
  };
}

function applyCharacterEffect(characters: CharacterState[], effect: CharacterEffect) {
  const targets =
    effect.target === "all_home"
      ? characters.filter((character) => character.state === "home" || character.state === "mad")
      : effect.target === "specific"
        ? characters.filter((character) => character.id === effect.characterId)
        : [sample(characters.filter((character) => character.state === "home" || character.state === "mad"))].filter(Boolean) as CharacterState[];

  targets.forEach((target) => {
    target.health = clampStat(target.health + (effect.health ?? 0));
    target.hunger = clampStat(target.hunger + (effect.hunger ?? 0));
    target.thirst = clampStat(target.thirst + (effect.thirst ?? 0));
    target.sick = clampStat(target.sick + (effect.sick ?? 0));
    if (typeof effect.mood === "number") {
      if (target.id === "laoma" && effect.mood < 0) return;
      target.mood = clampMood(target.mood + effect.mood);
    }
  });
}

function toActiveEvent(event: LlmGeneratedEvent, state: GameState): ActiveEvent {
  const fixedEnding = pickFixedEndingEvent(state);
  if (fixedEnding) return fixedEnding;

  return {
    id: event.id,
    title: event.title,
    description: event.description,
    category: event.category,
    interactionType: event.interactionType,
    tags: event.tags,
    chain: event.chain,
    choices: event.choices.map((choice) => ({
      ...choice,
      disabledReason: getChoiceDisabledReason(state, choice),
    })),
  };
}

export function pickEventForState(state: GameState, pendingDayEvent?: LlmGeneratedEvent | null): ActiveEvent {
  const fixedEnding = pickFixedEndingEvent(state);
  if (fixedEnding) return fixedEnding;
  if (pendingDayEvent) return toActiveEvent(pendingDayEvent, state);
  throw new Error("pickEventForState() 缺少 pendingDayEvent，且没有可触发的固定结局。");
}

function pickFixedEndingEvent(state: GameState) {
  const priority: Array<{ key: EndingKey; eventId: string }> = [
    { key: "vacation", eventId: "ending_vacation" },
    { key: "cancelExam", eventId: "ending_cancel_exam" },
    { key: "petTakeover", eventId: "ending_pet_takeover" },
  ];
  const matched = priority
    .filter((item) => state.endings[item.key] >= ENDING_THRESHOLD)
    .sort((left, right) => state.endings[right.key] - state.endings[left.key])[0];
  if (!matched) return null;
  const found = fixedEndingTemplates.find((template) => template.id === matched.eventId);
  if (!found) return null;
  if (matched.key !== "petTakeover") return found;
  const randomPet = state.pets[1];
  return {
    ...found,
    description: randomPet ? found.description.replace("你收养的宠物", `${randomPet.name} 和其他宠物`) : found.description,
  };
}

export function applySupplySelection(state: GameState, selection: SupplySelection): GameState {
  const next: GameState = {
    ...state,
    characters: cloneCharacters(state.characters),
    resources: { ...state.resources },
    inventory: {
      items: cloneInventoryItems(state.inventory.items),
    },
  };

  next.characters.forEach((character) => {
    if (character.state === "dead" || character.state === "away") return;
    const current = selection[character.id];
    if (!current) return;

    if (current.food && next.resources.food > 0) {
      next.resources.food -= 1;
      character.hunger = clampStat(character.hunger + 2);
      character.sick = clampStat(character.sick - 1);
    }

    if (current.water && next.resources.water > 0) {
      next.resources.water -= 1;
      character.thirst = clampStat(character.thirst + 2);
    }

    if (current.medkit && next.resources.medkit && character.state !== "mad") {
      next.resources.medkit = false;
      character.sick = 0;
      setInventoryOwnership(next.inventory.items, "医疗箱", false, "已消耗");
    }
  });

  next.characters = next.characters.map(normalizeCharacter);
  return next;
}

export function applyExpeditionPlan(state: GameState, plan: ExpeditionPlan): GameState {
  if (state.expedition?.active) {
    return state;
  }

  const next: GameState = {
    ...state,
    characters: cloneCharacters(state.characters),
    expeditionPrepared: false,
    expedition: null,
  };

  if (!plan.enabled || !plan.characterId) {
    return next;
  }

  const explorer = next.characters.find((character) => character.id === plan.characterId);
  if (!explorer || explorer.state !== "home") {
    return next;
  }

  explorer.state = "away";
  next.expedition = {
    active: true,
    characterId: explorer.id,
    itemIds: plan.itemIds,
    returnDay: state.day + 4,
    riskBonus: explorer.id === "tiezhu" ? -0.1 : 0,
    rewardBonus: explorer.id === "tiezhu" ? 1 : 0,
  };
  return next;
}

function resolveExpedition(state: GameState, highlights: string[]) {
  if (!state.expedition?.active || state.expedition.returnDay > state.day) return state;

  const next = {
    ...state,
    characters: cloneCharacters(state.characters),
    resources: { ...state.resources },
    inventory: {
      items: cloneInventoryItems(state.inventory.items),
    },
    expedition: null as ExpeditionState | null,
  };

  const explorer = next.characters.find((character) => character.id === state.expedition?.characterId);
  if (!explorer) return next;

  const riskRoll = Math.random() + state.expedition.riskBonus;
  if (riskRoll > 0.92) {
    explorer.state = "dead";
    explorer.health = 0;
    highlights.push(`${explorer.name} 的探索没有返回，走廊尽头只剩下一串气泡。`);
    return next;
  }

  explorer.state = explorer.mood > 0 ? "home" : "mad";
  const foodGain = 1 + Math.max(0, state.expedition.rewardBonus);
  const waterGain = Math.random() > 0.45 ? 1 : 0;
  next.resources.food += foodGain;
  next.resources.water += waterGain;
  highlights.push(`${explorer.name} 带回了 ${formatResourceStock("food", foodGain)}，${formatResourceStock("water", waterGain)}。`);
  return next;
}

export function buildDiaryReport(state: GameState, previousHistory?: EventHistory): GameState {
  const highlights: string[] = [];
  const summary = previousHistory?.result ?? "窗外还是永恒黑海，广播还是按时响起。至少今天你们还在名单上。";
  const next = {
    ...state,
    characters: cloneCharacters(state.characters).map((character) => {
      if (character.state === "dead") return character;
      const consumed = {
        ...character,
        hunger: character.hunger - 1,
        thirst: character.thirst - 1,
      };
      return normalizeCharacter(consumed);
    }),
  };

  if (previousHistory) {
    highlights.push(`昨日事件：${previousHistory.title}`);
  }

  next.characters.forEach((character) => {
    if (character.state === "dead") {
      highlights.push(`${character.name} 已无法继续坚持。`);
    } else if (character.sick >= 4) {
      highlights.push(`${character.name} 的病情正在明显恶化。`);
    } else if (character.state === "mad") {
      highlights.push(`${character.name} 目前只剩本能反应。`);
    }
  });

  const afterExpedition = resolveExpedition(next, highlights);
  const aliveCount = getLivingCharacters(afterExpedition).length;

  if (aliveCount === 0) {
    return {
      ...afterExpedition,
      phase: "game_over",
      currentEnding: "全员死亡",
      report: {
        day: afterExpedition.day,
        title: `Day ${afterExpedition.day}：广播终于安静了`,
        summary: "最后一盏灯灭了，海景第一高中正式成为真正的海景。",
        highlights,
      },
      ui: {
        ...afterExpedition.ui,
        activeOverlay: "game_over",
        hasUnreadDiary: false,
        diaryEnhanced: null,
        eventEnhanced: null,
      },
    };
  }

  return {
    ...afterExpedition,
    phase: "diary",
    report: {
      day: afterExpedition.day,
      title: `Day ${afterExpedition.day}：又撑过了一轮`,
      summary,
      highlights,
    },
    ui: {
      ...afterExpedition.ui,
      activeOverlay: "diary",
      hasUnreadDiary: true,
      diaryEnhanced: null,
      eventEnhanced: null,
    },
  };
}

export function createNarrativeChain(
  chainInfo: NonNullable<FreeTextJudgement["chain"]>,
  state: GameState,
  playerInput?: string,
  endingKey?: EndingKey,
): NonNullable<GameState["narrativeChain"]> {
  return {
    active: true,
    arcId: chainInfo.arcId,
    dayStarted: state.day,
    theme: chainInfo.theme,
    currentDay: 1,
    maxDays: chainInfo.maxDays,
    endingKey,
    triggeredByFreeText: Boolean(playerInput),
    playerInput,
  };
}

export function applyLlmChoiceEffects(state: GameState, choice: EventChoice) {
  const next: GameState = {
    ...state,
    resources: { ...state.resources },
    characters: cloneCharacters(state.characters),
    inventory: {
      items: cloneInventoryItems(state.inventory.items),
    },
    pets: state.pets.map((pet) => ({ ...pet })),
    endings: { ...state.endings },
  };

  if (choice.consumesResource === "food" && next.resources.food > 0) next.resources.food -= 1;
  if (choice.consumesResource === "water" && next.resources.water > 0) next.resources.water -= 1;
  if (choice.consumesResource === "medkit" && next.resources.medkit) {
    next.resources.medkit = false;
    setInventoryOwnership(next.inventory.items, "医疗箱", false, "已消耗");
  }

  if (choice.resourceDelta?.food) next.resources.food += choice.resourceDelta.food;
  if (choice.resourceDelta?.water) next.resources.water += choice.resourceDelta.water;
  next.resources.food = clampResource(next.resources.food);
  next.resources.water = clampResource(next.resources.water);
  choice.characterEffects?.forEach((effect) => applyCharacterEffect(next.characters, effect));
  next.characters = next.characters.map(normalizeCharacter);

  applyInventoryChanges(state, next.inventory.items, choice.inventoryAdd, choice.inventoryRemove);

  Object.entries(choice.endingDelta ?? {}).forEach(([key, value]) => {
    next.endings[key as EndingKey] = clampEnding(next.endings[key as EndingKey] + (value ?? 0));
  });

  Object.entries(choice.petProgress ?? {}).forEach(([petId, amount]) => {
    const pet = next.pets.find((item) => item.id === petId);
    if (!pet) return;
    pet.progress += amount ?? 0;
    if (pet.progress >= PET_THRESHOLD && !pet.adopted) {
      pet.adopted = true;
      pet.progress = PET_THRESHOLD;
      next.characters = next.characters.map((character) =>
        character.state === "dead" ? character : normalizeCharacter({ ...character, mood: MAX_MOOD }),
      );
    }
  });

  if (next.expedition && choice.expeditionDelta) {
    next.expedition.riskBonus += choice.expeditionDelta.riskBonus ?? 0;
    next.expedition.rewardBonus += choice.expeditionDelta.rewardBonus ?? 0;
    next.expedition.returnDay += choice.expeditionDelta.returnDayDelta ?? 0;
  }

  return next;
}

export function applyFreeTextJudgement(state: GameState, judgement: FreeTextJudgement, playerInput: string) {
  const next: GameState = {
    ...state,
    resources: { ...state.resources },
    characters: cloneCharacters(state.characters),
    inventory: {
      items: cloneInventoryItems(state.inventory.items),
    },
    endings: { ...state.endings },
    ui: {
      ...state.ui,
      freeTextJudgement: judgement,
    },
  };

  if (judgement.sideEffects.resourceDelta?.food) {
    next.resources.food = clampResource(next.resources.food + judgement.sideEffects.resourceDelta.food);
  }
  if (judgement.sideEffects.resourceDelta?.water) {
    next.resources.water = clampResource(next.resources.water + judgement.sideEffects.resourceDelta.water);
  }
  judgement.sideEffects.characterEffects?.forEach((effect) => applyCharacterEffect(next.characters, effect));
  next.characters = next.characters.map(normalizeCharacter);

  if (judgement.triggersChain && judgement.chain) {
    next.narrativeChain = createNarrativeChain(judgement.chain, state, playerInput);
  }

  return next;
}

function getEndingLabel(active: ActiveEvent) {
  if (active.id === "ending_vacation") return "《终于放假》";
  if (active.id === "ending_cancel_exam") return "《高考取消》";
  if (active.id === "ending_pet_takeover") return "《宠物占领学校》";
  return active.title;
}

function getChoiceDisabledReason(state: GameState, choice: EventChoice) {
  const inventoryItems = getInventoryItems(state);
  if (choice.requiredItem && !inventoryItems.includes(choice.requiredItem)) {
    return `缺少 ${choice.requiredItem}`;
  }
  if (choice.consumesResource === "food" && state.resources.food < 1) return "Food 不足";
  if (choice.consumesResource === "water" && state.resources.water < 1) return "Water 不足";
  if (choice.consumesResource === "medkit" && !state.resources.medkit) return "医疗箱不足";
  return undefined;
}

function buildEndingGameOver(applied: GameState, historyEntry: EventHistory, active: ActiveEvent, result: string) {
  const ending = getEndingLabel(active);
  return {
    ...applied,
    currentEvent: null,
    phase: "game_over" as const,
    currentEnding: ending,
    history: [...applied.history, historyEntry],
    report: {
      day: applied.day,
      title: ending,
      summary: result,
      highlights: [result, "深海广播把这件事写进了学校最后一份通报。"],
    },
    ui: {
      ...applied.ui,
      activeOverlay: "game_over" as const,
      hasUnreadDiary: false,
      diaryEnhanced: null,
      eventEnhanced: null,
    },
  };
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
    if (!choice.isChainCorrect) {
      nextChain = null;
      historyResult = `${choice.result} 事件链当场断裂了。`;
    } else if (state.narrativeChain.currentDay >= state.narrativeChain.maxDays) {
      if (state.narrativeChain.endingKey) {
        applied.endings[state.narrativeChain.endingKey] = clampResource(applied.endings[state.narrativeChain.endingKey] + 2);
      }
      nextChain = null;
    } else {
      nextChain = {
        ...state.narrativeChain,
        currentDay: state.narrativeChain.currentDay + 1,
      };
    }
  }
  const historyEntry: EventHistory = {
    day: state.day,
    eventId: active.id,
    category: active.category,
    interactionType: active.interactionType,
    title: active.title,
    choiceId: choice.id,
    result: historyResult,
    inventoryConsumed: choice.inventoryRemove?.slice(0, 4),
  };

  applied.narrativeChain = nextChain;
  if (active.category === "ENDING") {
    return buildEndingGameOver(applied, historyEntry, active, choice.result);
  }

  const advanced = {
    ...applied,
    day: applied.day + 1,
    currentEvent: null,
    history: [...applied.history, historyEntry],
  };
  return buildDiaryReport(advanced, historyEntry);
}

export function buildDebugSnapshot(state: GameState) {
  return {
    day: state.day,
    phase: state.phase,
    resources: state.resources,
    expedition: state.expedition,
    endings: state.endings,
    inventory: state.inventory.items,
    characters: state.characters.map((character) => ({
      name: character.name,
      state: character.state,
      health: character.health,
      hunger: character.hunger,
      thirst: character.thirst,
      sick: character.sick,
      mood: character.mood,
    })),
    pets: state.pets,
    lastHistory: state.history.slice(-3),
    dayEventDebug: state.dayEventDebug,
  };
}

export function resolveFreeTextJudgement(state: GameState, playerInput: string): GameState {
  const active = state.currentEvent;
  const judgement = state.ui.freeTextJudgement;
  if (!active || !judgement) return state;

  const applied = applyFreeTextJudgement(state, judgement, playerInput);
  const historyEntry: EventHistory = {
    day: state.day,
    eventId: active.id,
    category: active.category,
    interactionType: active.interactionType,
    title: active.title,
    choiceId: "free_text",
    result: judgement.narrative,
  };

  const advanced = {
    ...applied,
    day: applied.day + 1,
    currentEvent: null,
    history: [...applied.history, historyEntry],
    ui: {
      ...applied.ui,
      freeTextJudgement: null,
    },
  };
  return buildDiaryReport(advanced, historyEntry);
}

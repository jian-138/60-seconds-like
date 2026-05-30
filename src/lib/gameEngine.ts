import { eventTemplates, fixedItems, initialCharacters, initialPets, randomItemPool } from "@/data/gameData";
import type {
  ActiveEvent,
  CharacterEffect,
  CharacterState,
  DayReport,
  EndingKey,
  EventChoice,
  EventHistory,
  EventTemplate,
  ExpeditionPlan,
  ExpeditionState,
  GameState,
  SupplySelection,
} from "@/types/game";

const MAX_STAT = 6;
const PET_THRESHOLD = 100;
const MAX_MOOD = 3;

function clampStat(value: number) {
  return Math.max(0, Math.min(MAX_STAT, value));
}

function clampMood(value: number) {
  return Math.max(0, Math.min(MAX_MOOD, value));
}

function sample<T>(items: T[]) {
  return items[Math.floor(Math.random() * items.length)];
}

function shuffle<T>(items: T[]) {
  return [...items].sort(() => Math.random() - 0.5);
}

function cloneCharacters(characters: CharacterState[]) {
  return characters.map((character) => ({ ...character }));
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

function hasItem(inventoryItems: string[], item?: string) {
  return item ? inventoryItems.includes(item) : true;
}

function mergeInventory(items: string[], add: string[] = [], remove: string[] = []) {
  const set = new Set(items);
  remove.forEach((item) => set.delete(item));
  add.forEach((item) => set.add(item));
  return Array.from(set);
}

export function getInventoryItems(state: GameState) {
  return [...state.inventory.fixedItems, ...state.inventory.randomItems];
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
  const items = state.inventory.randomItems.slice(0, 3).join("、");
  return {
    day: state.day,
    title: "Day 1：海景第一高中仍在营业",
    summary: "广播还能响，窗外只有海。你们决定先在教学楼里撑过第一轮混乱。",
    highlights: [
      `初始库存：Food ${state.resources.food} 罐，Water ${state.resources.water} 瓶`,
      `固定道具：${state.inventory.fixedItems.join("、")}`,
      `随机道具示例：${items}`,
    ],
  };
}

export function createInitialGame(llmMode: GameState["llmMode"]): GameState {
  const randomItems = shuffle(randomItemPool).slice(0, 5);
  const baseState = {
    day: 1,
    phase: "diary" as const,
    llmMode,
    resources: {
      food: 4 + Math.floor(Math.random() * 4),
      water: 4 + Math.floor(Math.random() * 4),
      medkit: true,
    },
    characters: cloneCharacters(initialCharacters),
    inventory: {
      fixedItems: [...fixedItems],
      randomItems,
    },
    pets: initialPets.map((pet) => ({ ...pet })),
    endings: {
      vacation: 0,
      auntie: 0,
      cancelExam: 0,
      detention: 0,
      transfer: 0,
    },
    expeditionPrepared: false,
    expedition: null,
    history: [] as EventHistory[],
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

function eventIsEligible(template: EventTemplate, state: GameState) {
  if (template.minDay && state.day < template.minDay) return false;
  if (template.maxDay && state.day > template.maxDay) return false;
  if (template.minFood && state.resources.food < template.minFood) return false;
  if (template.minWater && state.resources.water < template.minWater) return false;
  if (template.needsExpedition && !state.expedition?.active) return false;
  if (template.requireItem && !hasItem(getInventoryItems(state), template.requireItem)) return false;
  if (template.requireCharacterId && !state.characters.some((c) => c.id === template.requireCharacterId && c.state !== "dead")) return false;
  if (template.requireSick && !state.characters.some((c) => c.sick > 0 && c.state !== "dead")) return false;
  if (template.beforePetAdoptionId && state.pets.find((pet) => pet.id === template.beforePetAdoptionId)?.adopted) return false;

  const lastEvent = state.history[state.history.length - 1];
  if (lastEvent && lastEvent.category === template.category) return false;
  const previous = [...state.history].reverse().find((entry) => entry.eventId === template.id);
  if (!template.repeatable && previous) return false;
  if (previous && template.cooldown && state.day - previous.day <= template.cooldown) return false;
  return true;
}

export function pickEventForState(state: GameState): ActiveEvent {
  const inventoryItems = getInventoryItems(state);
  const eligible = eventTemplates.filter((template) => eventIsEligible(template, state));
  const pool = eligible.length > 0 ? eligible : eventTemplates.filter((template) => hasItem(inventoryItems, template.requireItem));
  const weighted = pool.flatMap((template) => Array.from({ length: Math.max(1, Math.round(template.weight * 10)) }, () => template));
  const chosen = sample(weighted);

  return {
    id: chosen.id,
    title: chosen.title,
    description: chosen.description,
    category: chosen.category,
    interactionType: chosen.interactionType,
    tags: chosen.tags,
    choices: chosen.choices.map((choice) => ({
      ...choice,
      disabledReason: choice.requiredItem && !inventoryItems.includes(choice.requiredItem) ? `缺少 ${choice.requiredItem}` : undefined,
    })),
  };
}

export function applySupplySelection(state: GameState, selection: SupplySelection): GameState {
  const next: GameState = {
    ...state,
    characters: cloneCharacters(state.characters),
    resources: { ...state.resources },
    inventory: {
      fixedItems: [...state.inventory.fixedItems],
      randomItems: [...state.inventory.randomItems],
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
      next.inventory.fixedItems = next.inventory.fixedItems.filter((item) => item !== "医疗箱");
    }
  });

  next.characters = next.characters.map(normalizeCharacter);
  return next;
}

export function applyExpeditionPlan(state: GameState, plan: ExpeditionPlan): GameState {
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
      fixedItems: [...state.inventory.fixedItems],
      randomItems: [...state.inventory.randomItems],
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
  highlights.push(`${explorer.name} 带回了 Food ${foodGain} 罐，Water ${waterGain} 瓶。`);
  return next;
}

export function buildDiaryReport(state: GameState, previousHistory?: EventHistory): GameState {
  const highlights: string[] = [];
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
    highlights.push(`结果：${previousHistory.result}`);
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
      summary: "窗外还是永恒黑海，广播还是按时响起。至少今天你们还在名单上。",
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

function applyChoiceToState(state: GameState, choice: EventChoice) {
  const next: GameState = {
    ...state,
    resources: { ...state.resources },
    characters: cloneCharacters(state.characters),
    inventory: {
      fixedItems: [...state.inventory.fixedItems],
      randomItems: [...state.inventory.randomItems],
    },
    pets: state.pets.map((pet) => ({ ...pet })),
    endings: { ...state.endings },
  };

  if (choice.resourceDelta?.food) next.resources.food += choice.resourceDelta.food;
  if (choice.resourceDelta?.water) next.resources.water += choice.resourceDelta.water;
  choice.characterEffects?.forEach((effect) => applyCharacterEffect(next.characters, effect));
  next.characters = next.characters.map(normalizeCharacter);

  next.inventory.fixedItems = mergeInventory(next.inventory.fixedItems, choice.inventoryAdd, choice.inventoryRemove);
  next.inventory.randomItems = mergeInventory(next.inventory.randomItems, choice.inventoryAdd, choice.inventoryRemove);

  Object.entries(choice.endingDelta ?? {}).forEach(([key, value]) => {
    next.endings[key as EndingKey] += value ?? 0;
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

function getEndingLabel(endings: GameState["endings"]) {
  const winner = (Object.entries(endings) as Array<[EndingKey, number]>).find(([, value]) => value >= 100);
  if (!winner) return null;
  const labels: Record<EndingKey, string> = {
    vacation: "《终于放假》",
    auntie: "《阿姨万岁》",
    cancelExam: "《高考取消》",
    detention: "《永久留校》",
    transfer: "《转学成功》",
  };
  return labels[winner[0]];
}

export function resolveEventChoice(state: GameState, choiceId: string): GameState {
  const active = state.currentEvent;
  if (!active) return state;
  const choice = active.choices.find((item) => item.id === choiceId);
  if (!choice || choice.disabledReason) return state;

  const applied = applyChoiceToState(state, choice);
  const historyEntry: EventHistory = {
    day: state.day,
    eventId: active.id,
    category: active.category,
    title: active.title,
    choiceId: choice.id,
    result: choice.result,
  };

  const ending = getEndingLabel(applied.endings);
  if (ending) {
    return {
      ...applied,
      currentEvent: null,
      phase: "game_over",
      currentEnding: ending,
      history: [...applied.history, historyEntry],
      report: {
        day: state.day,
        title: ending,
        summary: "你们终于从荒诞的深海校园秩序里撬开了一条通路。",
        highlights: [choice.result, "这不是最合理的结局，但一定是最有校内风格的。"],
      },
      ui: {
        ...applied.ui,
        activeOverlay: "game_over",
        hasUnreadDiary: false,
        diaryEnhanced: null,
        eventEnhanced: null,
      },
    };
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
  };
}

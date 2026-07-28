import { buildInventoryItem, createInitialPets, fixedItems, initialCharacters } from "@/data/gameData";
import type { EventHistory, GameState, PetState } from "@/types/game";
import { cloneCharacters } from "./characters";
import { formatResourceStock } from "./resources";
import { createInitialInventory } from "./inventory";

export function createInitialGame(llmMode: GameState["llmMode"], initialRandomItems: string[] = [], pet2?: PetState): GameState {
  const hasMedkit = Math.random() < 0.45;
  const inventoryItems = createInitialInventory(initialRandomItems, hasMedkit);
  // Set initial ownership for random items
  const fixedOwnedCount = 1 + Number(hasMedkit);
  const minRandomOwned = Math.max(0, 3 - fixedOwnedCount);
  const maxRandomOwned = Math.max(minRandomOwned, Math.min(initialRandomItems.length, 6 - fixedOwnedCount));
  const ownedRandomCount = minRandomOwned + Math.floor(Math.random() * (maxRandomOwned - minRandomOwned + 1));
  const shuffled = [...initialRandomItems].sort(() => Math.random() - 0.5);
  const ownedNames = new Set(shuffled.slice(0, ownedRandomCount));
  for (const item of inventoryItems) {
    if (item.kind === "random") {
      item.owned = ownedNames.has(item.name);
      item.sourceLabel = item.owned ? "初始获得" : "尚未获得";
      item.acquiredDay = item.owned ? 1 : null;
    }
  }

  const baseState: Omit<GameState, "report" | "currentEvent" | "currentEnding" | "ui"> = {
    day: 1,
    phase: "diary" as const,
    llmMode,
    itemsGenerated: initialRandomItems.length > 0 && Boolean(pet2),
    loadoutStatus: llmMode === "enabled" ? (initialRandomItems.length > 0 ? "ready" : "pending") : "disabled",
    loadoutError: null,
    resources: { food: 4 + Math.floor(Math.random() * 4), water: 4 + Math.floor(Math.random() * 4), medkit: hasMedkit },
    characters: cloneCharacters(initialCharacters),
    inventory: { items: inventoryItems },
    pets: createInitialPets(pet2).map((pet) => ({ ...pet })),
    endings: { vacation: 0, cancelExam: 0, petTakeover: 0 },
    expeditionPrepared: false,
    expedition: null,
    history: [] as EventHistory[],
    narrativeChain: null,
    endingLines: [],
    endingEventSlots: [],
    daysSinceLastPoolEvent: 0,
    dayContentLoading: false,
    dayEventDebug: { source: "idle", status: "idle", reason: null, detail: null, attempts: 0, lastRequestedDay: null, eventTitle: null, interactionType: null },
  };

  const items = inventoryItems.filter((item) => item.kind === "random" && item.owned).slice(0, 3).map((item) => item.name).join("、");
  return {
    ...baseState,
    report: {
      day: baseState.day,
      title: "Day 1：海景第一高中仍在营业",
      summary: "广播还能响，窗外只有海。你们决定先在教学楼里撑过第一轮混乱。",
      highlights: [
        `初始库存：${formatResourceStock("food", baseState.resources.food)}，${formatResourceStock("water", baseState.resources.water)}`,
        `固定道具：${inventoryItems.filter((item) => item.kind !== "random" && item.owned).map((item) => item.name).join("、")}`,
        `随机道具示例：${items || "今天的物资还在海雾里慢慢浮现"}`,
      ],
    },
    currentEvent: null,
    currentEnding: null,
    ui: { activeOverlay: "diary", hasUnreadDiary: true, selectedCharacterId: null, debugOpen: false, diaryEnhanced: null, eventEnhanced: null, freeTextJudgement: null },
  };
}

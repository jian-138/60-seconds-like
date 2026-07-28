import type { ExpeditionPlan, ExpeditionState, GameState } from "@/types/game";
import { normalizeCharacter, cloneCharacters } from "./characters";
import { clampResource, formatResourceStock, cloneInventoryItems } from "./resources";
import { setInventoryOwnership } from "./inventory";

export function applyExpeditionPlan(state: GameState, plan: ExpeditionPlan): GameState {
  if (state.expedition?.active) return state;
  const next: GameState = {
    ...state,
    characters: cloneCharacters(state.characters),
    inventory: { items: cloneInventoryItems(state.inventory.items) },
    expeditionPrepared: false,
    expedition: null,
  };
  if (!plan.enabled || !plan.characterId) return next;
  const explorer = next.characters.find((character) => character.id === plan.characterId);
  if (!explorer || explorer.state !== "home") return next;
  explorer.state = "away";
  plan.itemIds.forEach((itemName) => {
    setInventoryOwnership(next.inventory.items, itemName, false, `${explorer.name} 外出携带`, null);
  });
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

export function resolveExpedition(state: GameState, highlights: string[]): GameState {
  if (!state.expedition?.active || state.expedition.returnDay > state.day) return state;
  const next = {
    ...state,
    characters: cloneCharacters(state.characters),
    resources: { ...state.resources },
    inventory: { items: cloneInventoryItems(state.inventory.items) },
    expedition: null as ExpeditionState | null,
  };
  const explorer = next.characters.find((character) => character.id === state.expedition?.characterId);
  if (!explorer) return next;
  const riskRoll = Math.random() + state.expedition.riskBonus;
  if (riskRoll > 0.92) {
    explorer.state = "dead";
    explorer.health = 0;
    highlights.push(`${explorer.name} 的探索没有返回，走廊尽头只剩下一串气泡。`);
    state.expedition.itemIds.forEach((itemName) => {
      setInventoryOwnership(next.inventory.items, itemName, false, "探索中遗失", null);
    });
    return next;
  }
  explorer.state = explorer.mood > 0 ? "home" : "mad";
  const foodGain = 2 + Math.floor(Math.random() * 3) + state.expedition.rewardBonus;
  const waterGain = 1 + Math.floor(Math.random() * 2) + state.expedition.rewardBonus;
  next.resources.food = clampResource(next.resources.food + foodGain);
  next.resources.water = clampResource(next.resources.water + waterGain);
  highlights.push(`${explorer.name} 带回了 ${formatResourceStock("food", foodGain)}，${formatResourceStock("water", waterGain)}。`);
  const carriedItemCount = (state.expedition.itemIds ?? []).length;
  const returnedItems: string[] = [];
  const lostItems: string[] = [];
  state.expedition.itemIds.forEach((itemName) => {
    if (Math.random() < 0.8) {
      setInventoryOwnership(next.inventory.items, itemName, true, `第 ${state.day} 天探索带回`, state.day);
      returnedItems.push(itemName);
    } else {
      setInventoryOwnership(next.inventory.items, itemName, false, "探索中遗失", null);
      lostItems.push(itemName);
    }
  });
  if (returnedItems.length > 0) highlights.push(`${explorer.name} 带回了随身物品：${returnedItems.join("、")}。`);
  if (lostItems.length > 0) highlights.push(`${lostItems.join("、")} 在探索途中遗失了。`);
  const itemFindChance = 0.2 + carriedItemCount * 0.2;
  const foundItems: string[] = [];
  if (Math.random() < itemFindChance) {
    const unownedRandom = state.inventory.items.filter((item) => item.kind === "random" && !item.owned).map((item) => item.name);
    if (unownedRandom.length > 0) {
      const picked = unownedRandom[Math.floor(Math.random() * unownedRandom.length)];
      setInventoryOwnership(next.inventory.items, picked, true, `第 ${state.day} 天探索带回`, state.day);
      foundItems.push(picked);
    }
  }
  if (carriedItemCount >= 2 && Math.random() < 0.3) {
    const unownedRandom = next.inventory.items.filter((item) => item.kind === "random" && !item.owned).map((item) => item.name);
    if (unownedRandom.length > 0) {
      const picked = unownedRandom[Math.floor(Math.random() * unownedRandom.length)];
      setInventoryOwnership(next.inventory.items, picked, true, `第 ${state.day} 天探索带回`, state.day);
      foundItems.push(picked);
    }
  }
  if (foundItems.length > 0) {
    highlights.push(`${explorer.name} 还在走廊深处发现了：${foundItems.join("、")}。`);
  }
  return next;
}

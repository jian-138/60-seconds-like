import { buildInventoryItem, fixedItems } from "@/data/gameData";
import type { GameState, InventoryItem } from "@/types/game";

export function getInventoryItems(state: GameState) {
  return state.inventory.items.filter((item) => item.owned).map((item) => item.name);
}

export function setInventoryOwnership(items: InventoryItem[], name: string, owned: boolean, sourceLabel?: string, acquiredDay?: number | null) {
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

export function applyInventoryChanges(state: GameState, items: InventoryItem[], add: string[] = [], remove: string[] = [], sourceLabel?: string) {
  remove.forEach((name) => setInventoryOwnership(items, name, false));
  add.forEach((name) => setInventoryOwnership(items, name, true, sourceLabel ?? `第 ${state.day} 天事件获得`, state.day));
}

export function createInitialInventory(randomItems: string[], hasMedkit: boolean) {
  const items: InventoryItem[] = [];
  randomItems.forEach((name) => {
    items.push(buildInventoryItem(name, { owned: false, sourceLabel: "尚未获得", acquiredDay: null }));
  });
  fixedItems.forEach((name) => {
    items.push(buildInventoryItem(name, { kind: "fixed" }));
  });
  items.push(buildInventoryItem("医疗箱", {
    owned: hasMedkit,
    kind: "medical",
    sourceLabel: hasMedkit ? "初始获得" : "尚未获得",
    acquiredDay: hasMedkit ? 1 : null,
  }));
  return items;
}

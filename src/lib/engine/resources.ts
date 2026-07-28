import type { GlobalResources, InventoryItem } from "@/types/game";

export const MAX_RESOURCE = 10;

export function clampResource(value: number) {
  return Math.max(0, Math.min(MAX_RESOURCE, value));
}

export function formatResourceStock(resource: keyof Pick<GlobalResources, "food" | "water">, amount: number) {
  const displayLabel = resource === "food" ? "Food" : "Water";
  return `${displayLabel} ${amount} 份`;
}

export function cloneInventoryItems(items: InventoryItem[]) {
  return items.map((item) => ({ ...item }));
}

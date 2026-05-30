import { describe, expect, it } from "vitest";
import { applySupplySelection, createInitialGame, resolveEventChoice } from "@/lib/gameEngine";
import type { GameState, SupplySelection } from "@/types/game";

describe("gameEngine", () => {
  it("creates a playable initial game state", () => {
    const state = createInitialGame("disabled");

    expect(state.day).toBe(1);
    expect(state.phase).toBe("diary");
    expect(state.characters).toHaveLength(4);
    expect(state.inventory.randomItems).toHaveLength(5);
    expect(state.resources.food).toBeGreaterThanOrEqual(4);
  });

  it("applies supply selections to resources and characters", () => {
    const state = createInitialGame("disabled");
    state.characters[0].hunger = 2;
    state.characters[0].thirst = 2;
    state.characters[0].sick = 3;

    const selection: SupplySelection = {
      [state.characters[0].id]: { food: true, water: true, medkit: true },
    };

    const updated = applySupplySelection(state, selection);

    expect(updated.resources.food).toBe(state.resources.food - 1);
    expect(updated.resources.water).toBe(state.resources.water - 1);
    expect(updated.resources.medkit).toBe(false);
    expect(updated.characters[0].hunger).toBe(4);
    expect(updated.characters[0].thirst).toBe(4);
    expect(updated.characters[0].sick).toBe(0);
  });

  it("resolves event choice and advances to the next diary with pet adoption", () => {
    const state = createInitialGame("disabled");
    state.phase = "event";
    state.pets[0].progress = 70;
    state.currentEvent = {
      id: "pet-test",
      title: "宠物测试",
      description: "测试事件",
      category: "PET",
      interactionType: "YES_NO",
      tags: [],
      choices: [
        {
          id: "feed",
          label: "投喂",
          result: "宠物加入了队伍。",
          petProgress: { gill_chicken: 40 },
        },
      ],
    };

    const updated = resolveEventChoice(state as GameState, "feed");

    expect(updated.day).toBe(2);
    expect(updated.phase).toBe("diary");
    expect(updated.pets[0].adopted).toBe(true);
    expect(updated.history).toHaveLength(1);
  });
});

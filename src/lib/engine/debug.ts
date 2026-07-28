import type { GameState } from "@/types/game";

export function buildDebugSnapshot(state: GameState) {
  return {
    day: state.day,
    phase: state.phase,
    resources: state.resources,
    expedition: state.expedition,
    endings: state.endings,
    inventory: state.inventory.items,
    characters: state.characters.map((character) => ({
      name: character.name, state: character.state, health: character.health,
      hunger: character.hunger, thirst: character.thirst, sick: character.sick, mood: character.mood,
    })),
    pets: state.pets,
    lastHistory: state.history.slice(-3),
    dayEventDebug: state.dayEventDebug,
    endingLines: state.endingLines.map((l) => ({ endingKey: l.endingKey, name: l.name, isFixed: l.isFixed })),
    endingEventSlots: state.endingEventSlots.map((s) => ({ id: s.id, stage: s.stage, generated: s.generated, minDay: s.minDay })),
    daysSinceLastPoolEvent: state.daysSinceLastPoolEvent,
  };
}

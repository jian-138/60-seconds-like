import { create } from "zustand";
import { enhanceDiaryCopy, enhanceEventCopy } from "@/lib/llm";
import {
  applyExpeditionPlan,
  applySupplySelection,
  buildDebugSnapshot,
  createInitialGame,
  pickEventForState,
  resolveEventChoice,
} from "@/lib/gameEngine";
import { clearGameState, loadGameState, saveGameState } from "@/lib/save";
import type { ExpeditionPlan, GameOverlay, GameState, LlmMode, SupplySelection } from "@/types/game";

type AppScreen = "cover" | "main";

type GameStore = {
  screen: AppScreen;
  game: GameState;
  debugSeed: number;
  startNewGame: (llmMode: LlmMode) => void;
  showCover: () => void;
  openOverlay: (overlay: Exclude<GameOverlay, null>) => void;
  closeOverlay: () => void;
  selectCharacter: (characterId: string | null) => void;
  toggleDebug: () => void;
  goToSupply: () => void;
  confirmSupply: (selection: SupplySelection) => void;
  setExpeditionPreparation: (prepare: boolean) => void;
  skipExpedition: () => void;
  confirmExpedition: (plan: ExpeditionPlan) => void;
  resolveEvent: (choiceId: string) => void;
  restart: () => void;
  loadFromSave: () => void;
  getDebugSnapshot: () => ReturnType<typeof buildDebugSnapshot>;
};

function persist(game: GameState) {
  saveGameState(game);
  return game;
}

function runDiaryEnhancement(game: GameState, set: (fn: (store: GameStore) => Partial<GameStore>) => void) {
  void enhanceDiaryCopy(game.report, game).then((text) => {
    if (!text) return;
    set((store) => {
      if (store.game.day !== game.day || store.game.phase !== "diary") return {};
      return {
        game: persist({
          ...store.game,
          ui: {
            ...store.game.ui,
            diaryEnhanced: text,
          },
        }),
      };
    });
  });
}

function runEventEnhancement(game: GameState, set: (fn: (store: GameStore) => Partial<GameStore>) => void) {
  if (!game.currentEvent) return;
  void enhanceEventCopy(game.currentEvent, game).then((payload) => {
    if (!payload) return;
    const normalized: EnhancedEventPayload = {
      title: payload.title,
      description: payload.description,
      choices: payload.choices.map((choice) => ({
        label: choice.label,
        result: choice.result,
      })),
    };
    set((store) => {
      if (store.game.currentEvent?.id !== game.currentEvent?.id || store.game.phase !== "event") return {};
      return {
        game: persist({
          ...store.game,
          ui: {
            ...store.game.ui,
            eventEnhanced: normalized,
          },
        }),
      };
    });
  });
}

const fallbackGame = createInitialGame("disabled");

type EnhancedEventPayload = NonNullable<GameState["ui"]["eventEnhanced"]>;

function normalizeLoadedGame(game: GameState | null | undefined) {
  if (!game) return null;
  return {
    ...game,
    expeditionPrepared: game.expeditionPrepared ?? false,
    ui: {
      activeOverlay: game.ui?.activeOverlay ?? (game.phase === "game_over" ? "game_over" : game.phase),
      hasUnreadDiary: game.ui?.hasUnreadDiary ?? game.phase === "diary",
      selectedCharacterId: game.ui?.selectedCharacterId ?? null,
      debugOpen: game.ui?.debugOpen ?? false,
      diaryEnhanced: game.ui?.diaryEnhanced ?? null,
      eventEnhanced: game.ui?.eventEnhanced ?? null,
    },
  };
}

function enterEventPhase(game: GameState) {
  const currentEvent = pickEventForState(game);
  return persist({
    ...game,
    phase: "event",
    currentEvent,
    ui: {
      ...game.ui,
      activeOverlay: "event",
      eventEnhanced: null,
      selectedCharacterId: null,
    },
  });
}

export const useGameStore = create<GameStore>((set, get) => ({
  screen: "cover",
  game: normalizeLoadedGame(loadGameState()) ?? fallbackGame,
  debugSeed: Date.now(),

  startNewGame: (llmMode) => {
    const game = persist(createInitialGame(llmMode));
    set({
      screen: "main",
      game,
      debugSeed: Date.now(),
    });
    runDiaryEnhancement(game, set);
  },

  showCover: () => {
    set({ screen: "cover" });
  },

  openOverlay: (overlay) => {
    set((store) => ({
      game: {
        ...store.game,
        ui: {
          ...store.game.ui,
          activeOverlay: overlay,
          hasUnreadDiary: overlay === "diary" ? false : store.game.ui.hasUnreadDiary,
        },
      },
    }));
  },

  closeOverlay: () => {
    set((store) => ({
      game: {
        ...store.game,
        ui: {
          ...store.game.ui,
          activeOverlay: null,
        },
      },
    }));
  },

  selectCharacter: (characterId) => {
    set((store) => ({
      game: {
        ...store.game,
        ui: {
          ...store.game.ui,
          selectedCharacterId: characterId,
        },
      },
    }));
  },

  toggleDebug: () => {
    set((store) => ({
      game: {
        ...store.game,
        ui: {
          ...store.game.ui,
          debugOpen: !store.game.ui.debugOpen,
        },
      },
    }));
  },

  goToSupply: () => {
    const next = persist({
      ...get().game,
      phase: "supply",
      ui: {
        ...get().game.ui,
        activeOverlay: "supply",
        hasUnreadDiary: false,
        diaryEnhanced: null,
        selectedCharacterId: null,
      },
    });
    set({ game: next });
  },

  confirmSupply: (selection) => {
    const supplied = applySupplySelection(get().game, selection);
    const next = persist({
      ...supplied,
      phase: "expedition",
      currentEvent: null,
      ui: {
        ...supplied.ui,
        activeOverlay: "expedition",
        selectedCharacterId: null,
      },
    });
    set({ game: next });
  },

  setExpeditionPreparation: (prepare) => {
    const base = persist({
      ...get().game,
      expeditionPrepared: prepare,
      ui: {
        ...get().game.ui,
        selectedCharacterId: null,
      },
    });
    const next = enterEventPhase(base);
    set({ game: next });
    runEventEnhancement(next, set);
  },

  skipExpedition: () => {
    const base = persist({
      ...get().game,
      expeditionPrepared: false,
      ui: {
        ...get().game.ui,
        selectedCharacterId: null,
      },
    });
    const next = enterEventPhase(base);
    set({ game: next });
    runEventEnhancement(next, set);
  },

  confirmExpedition: (plan) => {
    const planned = applyExpeditionPlan(get().game, plan);
    const next = enterEventPhase(planned);
    set({ game: next });
    runEventEnhancement(next, set);
  },

  resolveEvent: (choiceId) => {
    const next = persist(resolveEventChoice(get().game, choiceId));
    set({
      game: next,
      debugSeed: Date.now(),
    });
    if (next.phase === "diary") {
      runDiaryEnhancement(next, set);
    }
  },

  restart: () => {
    clearGameState();
    const game = createInitialGame("disabled");
    set({
      screen: "cover",
      game,
      debugSeed: Date.now(),
    });
  },

  loadFromSave: () => {
    const saved = normalizeLoadedGame(loadGameState());
    if (!saved) return;
    set({
      screen: "main",
      game: saved,
      debugSeed: Date.now(),
    });
    if (saved.phase === "diary") {
      runDiaryEnhancement(saved, set);
    }
    if (saved.phase === "event") {
      runEventEnhancement(saved, set);
    }
  },

  getDebugSnapshot: () => buildDebugSnapshot(get().game),
}));

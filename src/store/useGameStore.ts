import { create } from "zustand";
import {
  applyExpeditionPlan,
  applySupplySelection,
  buildDebugSnapshot,
  createInitialGame,
  resolveEventChoice,
  resolveFreeTextJudgement,
} from "@/lib/engine";
import { clearGameState, loadGameState, saveGameState } from "@/lib/save";
import {
  applyPreparedLoadout,
  createDayEventFailureDebug,
  createPoolPlaceholderSlots,
  enterEventPhase,
  loadLlmModule,
  normalizeLoadedGame,
  prepareDayEvent,
  runDiaryEnhancement,
  toLoadingFailure,
  waitForMinimumLoading,
} from "@/store/gameStore/runtime";
import type { ExpeditionPlan, GameOverlay, GameState, LlmGeneratedEvent, LoadingReason, SupplySelection } from "@/types/game";
import type { AppScreen, LoadingFailure, RetryContext } from "@/store/gameStore/runtime";

type GameStore = {
  screen: AppScreen;
  loadingReason: LoadingReason | null;
  loadingError: LoadingFailure | null;
  retryContext: RetryContext;
  game: GameState;
  pendingDayEvent: LlmGeneratedEvent | null;
  debugSeed: number;
  startNewGame: () => Promise<void>;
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
  resolveEvent: (choiceId: string) => Promise<void>;
  submitFreeText: (text: string) => Promise<void>;
  confirmFreeTextJudgement: (text: string) => Promise<void>;
  restart: () => void;
  loadFromSave: () => Promise<void>;
  retryLoading: () => Promise<void>;
  getDebugSnapshot: () => ReturnType<typeof buildDebugSnapshot>;
};

function persist(game: GameState) {
  saveGameState(game);
  return game;
}

const fallbackGame = createInitialGame("enabled", [], undefined);

export const useGameStore = create<GameStore>((set, get) => ({
  screen: "cover",
  loadingReason: null,
  loadingError: null,
  retryContext: null,
  game: normalizeLoadedGame(loadGameState()) ?? fallbackGame,
  pendingDayEvent: null,
  debugSeed: Date.now(),

  startNewGame: async () => {
    const baseGame = createInitialGame("enabled", [], undefined);
    const startedAt = Date.now();
    set({
      screen: "loading",
      loadingReason: "new_game",
      loadingError: null,
      retryContext: { kind: "new_game" },
      game: baseGame,
      pendingDayEvent: null,
      debugSeed: Date.now(),
    });
    try {
      const { generateInitialLoadout, generateRandomEndingLines } = await loadLlmModule();
      const [loadout, endingLines] = await Promise.all([
        generateInitialLoadout(),
        generateRandomEndingLines(),
      ]);
      const preparedLoadout = {
        items: loadout.items,
        pet: loadout.pet,
        ok: true,
        reason: null,
        status: "ready" as const,
      };
      const slots = createPoolPlaceholderSlots(endingLines);
      const enriched = {
        ...baseGame,
        endingLines,
        endingEventSlots: slots,
      };
      const dayEvent = await prepareDayEvent(enriched);
      const readyGame = persist({
        ...applyPreparedLoadout(enriched, preparedLoadout),
        ...dayEvent.gameMutation,
        dayEventDebug: dayEvent.debug,
      });
      await waitForMinimumLoading(startedAt);

      set((store) => {
        if (store.screen !== "loading" || store.loadingReason !== "new_game") return {};
        return {
          screen: "main",
          loadingReason: null,
          loadingError: null,
          retryContext: null,
          game: readyGame,
          pendingDayEvent: dayEvent.event,
          debugSeed: Date.now(),
        };
      });
      runDiaryEnhancement(readyGame, persist, set);
    } catch (error) {
      console.error("[startNewGame] failed", error);
      const failure = toLoadingFailure("新游戏初始化失败", error);
      baseGame.dayEventDebug = createDayEventFailureDebug(baseGame, error, failure, "new_game_failed");
      set((store) => {
        if (store.screen !== "loading" || store.loadingReason !== "new_game") return {};
        return {
          loadingError: failure,
          game: baseGame,
          pendingDayEvent: null,
        };
      });
    }
  },

  showCover: () => {
    set({ screen: "cover", loadingReason: null, loadingError: null, retryContext: null });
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
    const next = persist(enterEventPhase(base, get().pendingDayEvent));
    set({ game: next, pendingDayEvent: null });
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
    const next = persist(enterEventPhase(base, get().pendingDayEvent));
    set({ game: next, pendingDayEvent: null });
  },

  confirmExpedition: (plan) => {
    const planned = applyExpeditionPlan(get().game, plan);
    const next = persist(enterEventPhase(planned, get().pendingDayEvent));
    set({ game: next, pendingDayEvent: null });
  },

  resolveEvent: async (choiceId) => {
    const next = persist(resolveEventChoice(get().game, choiceId));
    if (next.phase === "game_over") {
      set({
        screen: "main",
        loadingReason: null,
        game: next,
        pendingDayEvent: null,
        debugSeed: Date.now(),
      });
      return;
    }

    const startedAt = Date.now();
    set({
      screen: "loading",
      loadingReason: "day_transition",
      loadingError: null,
      retryContext: { kind: "day_transition", game: next },
      game: next,
      pendingDayEvent: null,
      debugSeed: Date.now(),
    });
    try {
      const preparedDayEvent = await prepareDayEvent(next);
      await waitForMinimumLoading(startedAt);
      set((store) => {
        if (store.screen !== "loading" || store.loadingReason !== "day_transition") return {};
        return {
          screen: "main",
          loadingReason: null,
          loadingError: null,
          retryContext: null,
          pendingDayEvent: preparedDayEvent.event,
          game: persist({
            ...next,
            ...preparedDayEvent.gameMutation,
            dayEventDebug: preparedDayEvent.debug,
          }),
        };
      });
      runDiaryEnhancement(next, persist, set);
    } catch (error) {
      console.error("[resolveEvent] failed to prepare next day event", error);
      const failure = toLoadingFailure(`Day ${next.day} 事件生成失败`, error);
      set((store) => {
        if (store.screen !== "loading" || store.loadingReason !== "day_transition") return {};
        return {
          loadingError: failure,
          game: persist({
            ...next,
            dayEventDebug: createDayEventFailureDebug(next, error, failure, "day_event_failed"),
          }),
        };
      });
    }
  },

  submitFreeText: async (text) => {
    const game = get().game;
    const currentEvent = game.currentEvent;
    if (!currentEvent || currentEvent.interactionType !== "RESOURCE_PICK") return;

    const triggerChain = Math.random() < 0.5;
    const startedAt = Date.now();
    set({
      screen: "loading",
      loadingReason: "free_text",
      loadingError: null,
      retryContext: { kind: "free_text", text, triggerChain, game },
      game: persist({
        ...game,
        ui: {
          ...game.ui,
          freeTextJudgement: null,
        },
      }),
    });
    try {
      const { judgeFreeText } = await loadLlmModule();
      const judgement = await judgeFreeText(currentEvent, text, game, triggerChain);
      await waitForMinimumLoading(startedAt);
      set((store) => ({
        screen: "main",
        loadingReason: null,
        loadingError: null,
        retryContext: null,
        game: persist({
          ...store.game,
          ui: {
            ...store.game.ui,
            freeTextJudgement: judgement,
          },
        }),
      }));
    } catch (error) {
      console.error("[submitFreeText] failed", error);
      const failure = toLoadingFailure("自由文本裁定失败", error);
      set((store) => ({
        loadingError: failure,
        game: persist({
          ...store.game,
          dayEventDebug: createDayEventFailureDebug(store.game, error, failure, "free_text_failed"),
        }),
      }));
    }
  },

  confirmFreeTextJudgement: async (text) => {
    const next = persist(resolveFreeTextJudgement(get().game, text));
    if (next.phase !== "diary" && next.phase !== "game_over") {
      console.error("[confirmFreeTextJudgement] resolveFreeTextJudgement did not advance phase", {
        phase: next.phase,
        day: next.day,
      });
      set({
        screen: "main",
        loadingReason: null,
        loadingError: {
          title: "事件结算失败",
          message: "事件未能正常结算，请重试。",
          detail: `当前阶段: ${next.phase}`,
        },
        game: next,
        pendingDayEvent: null,
      });
      return;
    }
    if (next.phase === "game_over") {
      set({
        screen: "main",
        loadingReason: null,
        game: next,
        pendingDayEvent: null,
        debugSeed: Date.now(),
      });
      return;
    }

    const startedAt = Date.now();
    set({
      screen: "loading",
      loadingReason: "day_transition",
      loadingError: null,
      retryContext: { kind: "day_transition", game: next },
      game: next,
      pendingDayEvent: null,
      debugSeed: Date.now(),
    });
    try {
      const preparedDayEvent = await prepareDayEvent(next);
      await waitForMinimumLoading(startedAt);
      set((store) => {
        if (store.screen !== "loading" || store.loadingReason !== "day_transition") return {};
        return {
          screen: "main",
          loadingReason: null,
          loadingError: null,
          retryContext: null,
          pendingDayEvent: preparedDayEvent.event,
          game: persist({
            ...next,
            ...preparedDayEvent.gameMutation,
            dayEventDebug: preparedDayEvent.debug,
          }),
        };
      });
      runDiaryEnhancement(next, persist, set);
    } catch (error) {
      console.error("[confirmFreeTextJudgement] failed to prepare next day event", error);
      const failure = toLoadingFailure(`Day ${next.day} 事件生成失败`, error);
      set((store) => {
        if (store.screen !== "loading" || store.loadingReason !== "day_transition") return {};
        return {
          loadingError: failure,
          game: persist({
            ...next,
            dayEventDebug: createDayEventFailureDebug(next, error, failure, "day_event_failed"),
          }),
        };
      });
    }
  },

  restart: () => {
    clearGameState();
    const game = createInitialGame("enabled", [], undefined);
    set({
      screen: "cover",
      loadingReason: null,
      loadingError: null,
      retryContext: null,
      game,
      pendingDayEvent: null,
      debugSeed: Date.now(),
    });
  },

  loadFromSave: async () => {
    const saved = normalizeLoadedGame(loadGameState());
    if (!saved) return;
    if (saved.phase === "game_over" || (saved.phase === "event" && saved.currentEvent)) {
      set({
        screen: "main",
        loadingReason: null,
        game: saved,
        pendingDayEvent: null,
        debugSeed: Date.now(),
      });
      return;
    }

    const startedAt = Date.now();
    set({
      screen: "loading",
      loadingReason: "day_transition",
      loadingError: null,
      retryContext: { kind: "load_save", game: saved },
      game: saved,
      pendingDayEvent: null,
      debugSeed: Date.now(),
    });

    try {
      const preparedDayEvent = await prepareDayEvent(saved);
      const hydratedGame = persist({
        ...saved,
        ...preparedDayEvent.gameMutation,
        dayEventDebug: preparedDayEvent.debug,
      });
      const readyGame = hydratedGame.phase === "event" ? persist(enterEventPhase(hydratedGame, preparedDayEvent.event)) : hydratedGame;
      await waitForMinimumLoading(startedAt);
      set((store) => {
        if (store.screen !== "loading" || store.loadingReason !== "day_transition") return {};
        return {
          screen: "main",
          loadingReason: null,
          loadingError: null,
          retryContext: null,
          game: readyGame,
          pendingDayEvent: readyGame.phase === "event" ? null : preparedDayEvent.event,
          debugSeed: Date.now(),
        };
      });
      if (readyGame.phase === "diary") {
        runDiaryEnhancement(readyGame, persist, set);
      }
    } catch (error) {
      console.error("[loadFromSave] failed", error);
      const failure = toLoadingFailure("读取存档后生成事件失败", error);
      set((store) => {
        if (store.screen !== "loading" || store.loadingReason !== "day_transition") return {};
        return {
          loadingError: failure,
          game: persist({
            ...saved,
            dayEventDebug: createDayEventFailureDebug(saved, error, failure, "load_save_failed"),
          }),
        };
      });
    }
  },

  retryLoading: async () => {
    const retryContext = get().retryContext;
    if (!retryContext) return;
    if (retryContext.kind === "new_game") {
      await get().startNewGame();
      return;
    }
    if (retryContext.kind === "day_transition") {
      const startedAt = Date.now();
      set({
        screen: "loading",
        loadingReason: "day_transition",
        loadingError: null,
        game: retryContext.game,
        pendingDayEvent: null,
      });
      try {
        const preparedDayEvent = await prepareDayEvent(retryContext.game);
        await waitForMinimumLoading(startedAt);
        set({
          screen: "main",
          loadingReason: null,
          loadingError: null,
          retryContext: null,
          pendingDayEvent: preparedDayEvent.event,
          game: persist({
            ...retryContext.game,
            ...preparedDayEvent.gameMutation,
            dayEventDebug: preparedDayEvent.debug,
          }),
        });
        runDiaryEnhancement(retryContext.game, persist, set);
      } catch (error) {
        console.error("[retryLoading/day_transition] failed", error);
        const failure = toLoadingFailure(`Day ${retryContext.game.day} 事件生成失败`, error);
        set({
          loadingError: failure,
          game: persist({
            ...retryContext.game,
            dayEventDebug: createDayEventFailureDebug(retryContext.game, error, failure, "day_event_failed"),
          }),
        });
      }
      return;
    }
    if (retryContext.kind === "free_text") {
      const currentEvent = retryContext.game.currentEvent;
      if (!currentEvent) return;
      const startedAt = Date.now();
      set({
        screen: "loading",
        loadingReason: "free_text",
        loadingError: null,
        game: retryContext.game,
      });
      try {
        const { judgeFreeText } = await loadLlmModule();
        const judgement = await judgeFreeText(currentEvent, retryContext.text, retryContext.game, retryContext.triggerChain);
        await waitForMinimumLoading(startedAt);
        set({
          screen: "main",
          loadingReason: null,
          loadingError: null,
          retryContext: null,
          game: persist({
            ...retryContext.game,
            ui: {
              ...retryContext.game.ui,
              freeTextJudgement: judgement,
            },
          }),
        });
      } catch (error) {
        console.error("[retryLoading/free_text] failed", error);
        set({
          loadingError: toLoadingFailure("自由文本裁定失败", error),
        });
      }
      return;
    }
    if (retryContext.kind === "load_save") {
      await get().loadFromSave();
    }
  },

  getDebugSnapshot: () => buildDebugSnapshot(get().game),
}));

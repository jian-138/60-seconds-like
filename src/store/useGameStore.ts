import { create } from "zustand";
import { buildInitialRandomInventoryItems, buildInventoryItem, fixedDay1Event } from "@/data/gameData";
import {
  applyExpeditionPlan,
  applySupplySelection,
  buildDebugSnapshot,
  createInitialGame,
  createNarrativeChain,
  formatResourceStock,
  pickEventForState,
  resolveEventChoice,
  resolveFreeTextJudgement,
} from "@/lib/gameEngine";
import { clearGameState, loadGameState, saveGameState } from "@/lib/save";
import type { DayEventDebug, ExpeditionPlan, GameOverlay, GameState, LlmGeneratedEvent, LoadingReason, SupplySelection } from "@/types/game";

type AppScreen = "cover" | "loading" | "main";

type LoadingFailure = {
  title: string;
  message: string;
  detail: string | null;
};

type RetryContext =
  | { kind: "new_game" }
  | { kind: "day_transition"; game: GameState }
  | { kind: "free_text"; text: string; triggerChain: boolean; game: GameState }
  | { kind: "load_save"; game: GameState }
  | null;

type PreparedLoadout = {
  items: string[];
  pet: GameState["pets"][number];
  ok: boolean;
  reason: string | null;
  status: GameState["loadoutStatus"];
};

type LlmModule = typeof import("@/lib/llm");
type LlmGenerationErrorLike = Error & {
  code: string;
  detail: string | null;
};

const MIN_LOADING_MS = 800;
let llmModulePromise: Promise<LlmModule> | null = null;

function loadLlmModule() {
  // Cache the dynamic import so every LLM entrypoint shares one module instance.
  if (!llmModulePromise) {
    llmModulePromise = import("@/lib/llm");
  }
  return llmModulePromise;
}

function isLlmGenerationError(error: unknown): error is LlmGenerationErrorLike {
  return (
    error instanceof Error
    && error.name === "LlmGenerationError"
    && typeof (error as { code?: unknown }).code === "string"
    && "detail" in (error as object)
  );
}

function createLlmGenerationError(code: string, message: string, detail: string | null): LlmGenerationErrorLike {
  const error = new Error(message) as LlmGenerationErrorLike;
  error.name = "LlmGenerationError";
  error.code = code;
  error.detail = detail;
  return error;
}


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

async function waitForMinimumLoading(startedAt: number) {
  const elapsed = Date.now() - startedAt;
  const remaining = MIN_LOADING_MS - elapsed;
  if (remaining > 0) {
    await new Promise((resolve) => window.setTimeout(resolve, remaining));
  }
}

function createIdleDayEventDebug(): DayEventDebug {
  return {
    source: "idle",
    status: "idle",
    reason: null,
    detail: null,
    attempts: 0,
    lastRequestedDay: null,
    eventTitle: null,
    interactionType: null,
  };
}

function createFixedDay1EventDebug(): DayEventDebug {
  return {
    source: "idle",
    status: "idle",
    reason: "fixed_day1_event",
    detail: "Day 1 使用静态开篇事件。",
    attempts: 0,
    lastRequestedDay: 1,
    eventTitle: fixedDay1Event.title,
    interactionType: fixedDay1Event.interactionType,
  };
}

function toLoadingFailure(title: string, error: unknown): LoadingFailure {
  if (isLlmGenerationError(error)) {
    return {
      title,
      message: error.message,
      detail: error.detail,
    };
  }
  const message = error instanceof Error ? error.message : String(error);
  return {
    title,
    message,
    detail: null,
  };
}

function runDiaryEnhancement(game: GameState, set: (fn: (store: GameStore) => Partial<GameStore>) => void) {
  void loadLlmModule()
    .then(({ enhanceDiaryCopy }) => enhanceDiaryCopy(game.report, game))
    .then((text) => {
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
    })
    .catch((error) => {
      console.warn("[runDiaryEnhancement] skipped", error);
    });
}

async function prepareDayEvent(game: GameState) {
  if (game.day === 1) {
    return {
      event: fixedDay1Event,
      debug: createFixedDay1EventDebug(),
    };
  }
  if (game.llmMode !== "enabled") {
    throw createLlmGenerationError("llm_disabled", "当前对局未开启 LLM，无法生成当天事件。", "请先在封面开启 LLM 模式。");
  }
  const { generateDayEvent } = await loadLlmModule();
  return generateDayEvent(game, game.narrativeChain);
}

function applyPreparedLoadout(game: GameState, prepared: PreparedLoadout) {
  const randomItems = buildInitialRandomInventoryItems(prepared.items, game.resources.medkit);
  return {
    ...game,
    itemsGenerated: prepared.ok,
    loadoutStatus: prepared.status,
    loadoutError: prepared.reason,
    inventory: {
      items: [...game.inventory.items.filter((item) => item.kind !== "random"), ...randomItems],
    },
    pets: [game.pets[0], prepared.pet],
    report: {
      ...game.report,
      highlights: [
        `初始库存：${formatResourceStock("food", game.resources.food)}，${formatResourceStock("water", game.resources.water)}`,
        `固定道具：${game.inventory.items.filter((item) => item.kind !== "random" && item.owned).map((item) => item.name).join("、")}`,
        prepared.ok
          ? `随机道具示例：${prepared.items.slice(0, 3).join("、")}`
          : prepared.status === "disabled"
            ? `随机道具示例：${prepared.items.slice(0, 3).join("、")}（本局使用校内备份物资）`
            : `随机道具示例：${prepared.items.slice(0, 3).join("、")}（本局由校内备份清单接管）`,
      ],
    },
  };
}

const fallbackGame = createInitialGame("enabled", [], undefined);

function normalizeLoadedGame(game: GameState | null | undefined) {
  if (!game) return null;
  const inventoryItems =
    "items" in game.inventory && Array.isArray(game.inventory.items)
      ? game.inventory.items
      : [
          ...((game.inventory as unknown as { randomItems?: string[] }).randomItems ?? []).map((name) => buildInventoryItem(name)),
          ...((game.inventory as unknown as { fixedItems?: string[] }).fixedItems ?? []).map((name) =>
            buildInventoryItem(name, {
              kind: name === "医疗箱" ? "medical" : "fixed",
              owned: name === "医疗箱" ? Boolean(game.resources?.medkit) : true,
              sourceLabel: "初始获得",
            }),
          ),
        ];
  const hasGeneratedItems = inventoryItems.some((item) => item.kind === "random" && item.owned);
  const normalizedLoadoutStatus = game.loadoutStatus === "disabled" ? (hasGeneratedItems ? "ready" : "pending") : game.loadoutStatus;
  return {
    ...game,
    llmMode: "enabled" as const,
    expeditionPrepared: game.expeditionPrepared ?? false,
    dayContentLoading: game.dayContentLoading ?? false,
    dayEventDebug: game.dayEventDebug ?? createIdleDayEventDebug(),
    itemsGenerated: game.itemsGenerated ?? hasGeneratedItems,
    loadoutStatus: normalizedLoadoutStatus ?? (hasGeneratedItems ? "ready" : "pending"),
    loadoutError: game.loadoutError ?? null,
    narrativeChain: game.narrativeChain ?? null,
    inventory: {
      items: inventoryItems,
    },
    ui: {
      activeOverlay: game.ui?.activeOverlay ?? (game.phase === "game_over" ? "game_over" : game.phase),
      hasUnreadDiary: game.ui?.hasUnreadDiary ?? game.phase === "diary",
      selectedCharacterId: game.ui?.selectedCharacterId ?? null,
      debugOpen: game.ui?.debugOpen ?? false,
      diaryEnhanced: game.ui?.diaryEnhanced ?? null,
      eventEnhanced: game.ui?.eventEnhanced ?? null,
      freeTextJudgement: game.ui?.freeTextJudgement ?? null,
    },
  };
}

function enterEventPhase(game: GameState, pendingDayEvent: LlmGeneratedEvent | null) {
  const currentEvent = pickEventForState(game, pendingDayEvent);
  const narrativeChain =
    currentEvent &&
    !game.narrativeChain &&
    currentEvent.chain?.isPartOfChain &&
    currentEvent.chain.arcId &&
    currentEvent.chain.arcTheme &&
    currentEvent.chain.totalEventsInArc
      ? createNarrativeChain(
          {
            arcId: currentEvent.chain.arcId,
            theme: currentEvent.chain.arcTheme,
            maxDays: currentEvent.chain.totalEventsInArc,
          },
          game,
        )
      : game.narrativeChain;

  return persist({
    ...game,
    phase: "event",
    currentEvent,
    narrativeChain,
    ui: {
      ...game.ui,
      activeOverlay: "event",
      eventEnhanced: null,
      freeTextJudgement: null,
      selectedCharacterId: null,
    },
  });
}

export const useGameStore = create<GameStore>((set, get) => ({
  screen: "cover",
  loadingReason: null,
  loadingError: null,
  retryContext: null,
  game: normalizeLoadedGame(loadGameState()) ?? fallbackGame,
  pendingDayEvent: null,
  debugSeed: Date.now(),

  startNewGame: async () => {
    const baseGame = persist(createInitialGame("enabled", [], undefined));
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
      const { generateInitialLoadout } = await loadLlmModule();
      const loadout = await generateInitialLoadout();
      const preparedLoadout: PreparedLoadout = {
        items: loadout.items,
        pet: loadout.pet,
        ok: true,
        reason: null,
        status: "ready",
      };
      const dayEvent = await prepareDayEvent(baseGame);
      const readyGame = persist({
        ...applyPreparedLoadout(baseGame, preparedLoadout),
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
      runDiaryEnhancement(readyGame, set);
    } catch (error) {
      console.error("[startNewGame] failed", error);
      const failure = toLoadingFailure("新游戏初始化失败", error);
      baseGame.dayEventDebug = {
        source: "error",
        status: "failed",
        reason: isLlmGenerationError(error) ? error.code : "new_game_failed",
        detail: failure.detail ?? failure.message,
        attempts: 0,
        lastRequestedDay: 1,
        eventTitle: null,
        interactionType: null,
      };
      set((store) => {
        if (store.screen !== "loading" || store.loadingReason !== "new_game") return {};
        return {
          loadingError: failure,
          game: persist(baseGame),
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
    const next = enterEventPhase(base, get().pendingDayEvent);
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
    const next = enterEventPhase(base, get().pendingDayEvent);
    set({ game: next, pendingDayEvent: null });
  },

  confirmExpedition: (plan) => {
    const planned = applyExpeditionPlan(get().game, plan);
    const next = enterEventPhase(planned, get().pendingDayEvent);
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
        if (store.screen !== "loading" || store.loadingReason !== "day_transition" || store.game.day !== next.day) return {};
        return {
          screen: "main",
          loadingReason: null,
          loadingError: null,
          retryContext: null,
          pendingDayEvent: preparedDayEvent.event,
          game: persist({
            ...next,
            dayEventDebug: preparedDayEvent.debug,
          }),
        };
      });
      runDiaryEnhancement(next, set);
    } catch (error) {
      console.error("[resolveEvent] failed to prepare next day event", error);
      const failure = toLoadingFailure(`Day ${next.day} 事件生成失败`, error);
      set((store) => {
        if (store.screen !== "loading" || store.loadingReason !== "day_transition" || store.game.day !== next.day) return {};
        return {
          loadingError: failure,
          game: persist({
            ...next,
            dayEventDebug: {
              source: "error",
              status: "failed",
              reason: isLlmGenerationError(error) ? error.code : "day_event_failed",
              detail: failure.detail ?? failure.message,
              attempts: 0,
              lastRequestedDay: next.day,
              eventTitle: null,
              interactionType: null,
            },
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
          dayEventDebug: {
            ...store.game.dayEventDebug,
            source: "error",
            status: "failed",
            reason: isLlmGenerationError(error) ? error.code : "free_text_failed",
            detail: failure.detail ?? failure.message,
          },
        }),
      }));
    }
  },

  confirmFreeTextJudgement: async (text) => {
    const next = persist(resolveFreeTextJudgement(get().game, text));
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
        if (store.screen !== "loading" || store.loadingReason !== "day_transition" || store.game.day !== next.day) return {};
        return {
          screen: "main",
          loadingReason: null,
          loadingError: null,
          retryContext: null,
          pendingDayEvent: preparedDayEvent.event,
          game: persist({
            ...next,
            dayEventDebug: preparedDayEvent.debug,
          }),
        };
      });
      runDiaryEnhancement(next, set);
    } catch (error) {
      console.error("[confirmFreeTextJudgement] failed to prepare next day event", error);
      const failure = toLoadingFailure(`Day ${next.day} 事件生成失败`, error);
      set((store) => {
        if (store.screen !== "loading" || store.loadingReason !== "day_transition" || store.game.day !== next.day) return {};
        return {
          loadingError: failure,
          game: persist({
            ...next,
            dayEventDebug: {
              source: "error",
              status: "failed",
              reason: isLlmGenerationError(error) ? error.code : "day_event_failed",
              detail: failure.detail ?? failure.message,
              attempts: 0,
              lastRequestedDay: next.day,
              eventTitle: null,
              interactionType: null,
            },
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
        dayEventDebug: preparedDayEvent.debug,
      });
      const readyGame = hydratedGame.phase === "event" ? enterEventPhase(hydratedGame, preparedDayEvent.event) : hydratedGame;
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
        runDiaryEnhancement(readyGame, set);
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
            dayEventDebug: {
              source: "error",
              status: "failed",
              reason: isLlmGenerationError(error) ? error.code : "load_save_failed",
              detail: failure.detail ?? failure.message,
              attempts: 0,
              lastRequestedDay: saved.day,
              eventTitle: null,
              interactionType: null,
            },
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
            dayEventDebug: preparedDayEvent.debug,
          }),
        });
        runDiaryEnhancement(retryContext.game, set);
      } catch (error) {
        console.error("[retryLoading/day_transition] failed", error);
        const failure = toLoadingFailure(`Day ${retryContext.game.day} 事件生成失败`, error);
        set({
          loadingError: failure,
          game: persist({
            ...retryContext.game,
            dayEventDebug: {
              source: "error",
              status: "failed",
              reason: isLlmGenerationError(error) ? error.code : "day_event_failed",
              detail: failure.detail ?? failure.message,
              attempts: 0,
              lastRequestedDay: retryContext.game.day,
              eventTitle: null,
              interactionType: null,
            },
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

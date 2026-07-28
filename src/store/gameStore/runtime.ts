import { buildInitialRandomInventoryItems, buildInventoryItem, fixedDay1Event, getFixedEndingTemplate } from "@/data/gameData";
import { createNarrativeChain, formatResourceStock, pickEventForState } from "@/lib/engine";
import type { DayEventDebug, EndingLine, GameState, LlmGeneratedEvent, LoadingReason, PoolEventSlot } from "@/types/game";

export type AppScreen = "cover" | "loading" | "main";

export type LoadingFailure = {
  title: string;
  message: string;
  detail: string | null;
  code?: string;
};

export type RetryContext =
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

export function loadLlmModule() {
  // Cache the dynamic import so every LLM entrypoint shares one module instance.
  if (!llmModulePromise) {
    llmModulePromise = import("@/lib/llm");
  }
  return llmModulePromise;
}

export function isLlmGenerationError(error: unknown): error is LlmGenerationErrorLike {
  return (
    error instanceof Error
    && error.name === "LlmGenerationError"
    && typeof (error as { code?: unknown }).code === "string"
    && "detail" in (error as object)
  );
}

export function toLoadingFailure(title: string, error: unknown): LoadingFailure {
  if (isLlmGenerationError(error)) {
    return {
      title,
      message: error.message,
      detail: error.detail,
      code: error.code,
    };
  }

  const message = error instanceof Error ? error.message : String(error);
  return {
    title,
    message,
    detail: null,
  };
}

export async function waitForMinimumLoading(startedAt: number) {
  const elapsed = Date.now() - startedAt;
  const remaining = MIN_LOADING_MS - elapsed;
  if (remaining > 0) {
    await new Promise((resolve) => window.setTimeout(resolve, remaining));
  }
}

export function createIdleDayEventDebug(): GameState["dayEventDebug"] {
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

function createFixedDay1EventDebug(): GameState["dayEventDebug"] {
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

export function createDayEventFailureDebug(
  game: GameState,
  error: unknown,
  failure: LoadingFailure,
  fallbackReason: string,
): GameState["dayEventDebug"] {
  return {
    source: "error",
    status: "failed",
    reason: isLlmGenerationError(error) ? error.code : fallbackReason,
    detail: failure.detail ?? failure.message,
    attempts: 0,
    lastRequestedDay: game.day,
    eventTitle: null,
    interactionType: null,
  };
}

export function runDiaryEnhancement(
  game: GameState,
  persist: (game: GameState) => GameState,
  set: (updater: (store: { game: GameState }) => { game?: GameState }) => void,
) {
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

export async function prepareDayEvent(game: GameState): Promise<{
  event: LlmGeneratedEvent;
  debug: DayEventDebug;
  gameMutation: Partial<GameState>;
}> {
  if (game.day === 1) {
    return {
      event: fixedDay1Event,
      debug: createFixedDay1EventDebug(),
      gameMutation: {},
    };
  }

  if (game.llmMode !== "enabled") {
    const { LlmGenerationError } = await loadLlmModule();
    throw new LlmGenerationError("llm_disabled", "当前对局未开启 LLM，无法生成当天事件。", "请先在封面开启 LLM 模式。");
  }

  // --- Pool event selection ---
  const eligibleSlots = getEligibleSlots(game);

  if (eligibleSlots.length > 0 && Math.random() < getPoolProbability(game)) {
    const picked = pickSlot(eligibleSlots);
    let resolvedSlot = picked;

    if (!picked.generated) {
      const { generatePoolEvent } = await loadLlmModule();
      const sameLineHistory = getSameLineEvents(game, picked.endingKey);
      const poolEvent = await generatePoolEvent(picked, sameLineHistory, game);
      resolvedSlot = { ...picked, generated: true, event: poolEvent };
    }

    return {
      event: resolvedSlot.event!,
      debug: {
        source: "llm",
        status: "success",
        reason: `pool_${resolvedSlot.endingKey}_stage_${resolvedSlot.stage}`,
        detail: `结局池事件：${resolvedSlot.endingKey} stage ${resolvedSlot.stage}`,
        attempts: 1,
        lastRequestedDay: game.day,
        eventTitle: resolvedSlot.event!.title,
        interactionType: resolvedSlot.event!.interactionType,
      } satisfies DayEventDebug,
      gameMutation: {
        daysSinceLastPoolEvent: 0,
        endingEventSlots: game.endingEventSlots.map((s) =>
          s.id === picked.id ? resolvedSlot : s,
        ),
      },
    };
  }

  // --- Normal LLM generation ---
  const { generateDayEvent } = await loadLlmModule();
  const result = await generateDayEvent(game, game.narrativeChain);

  return {
    event: result.event,
    debug: result.debug,
    gameMutation: { daysSinceLastPoolEvent: game.daysSinceLastPoolEvent + 1 },
  };
}

function getEligibleSlots(game: GameState): PoolEventSlot[] {
  return game.endingEventSlots.filter((slot) => {
    if (slot.minDay > game.day) return false;
    if (slot.stage === 99) {
      // Final events only eligible when all precursors done
      const precursors = game.endingEventSlots.filter(
        (s) => s.endingKey === slot.endingKey && s.stage !== 99,
      );
      if (!precursors.every((s) => s.generated && s.event)) return false;
    }
    return true;
  });
}

function getPoolProbability(game: GameState): number {
  if (game.endingEventSlots.length === 0) return 0;
  const bonus = Math.max(0, (game.daysSinceLastPoolEvent - 5) * 0.15);
  return Math.min(0.85, 0.20 + bonus);
}

function pickSlot(eligibleSlots: PoolEventSlot[]): PoolEventSlot {
  const byStage = [...eligibleSlots].sort((a, b) => a.stage - b.stage);
  // Weight earlier stages higher
  const weights = byStage.map((s) => (s.stage === 1 ? 3 : s.stage === 2 ? 2 : 1));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  let r = Math.random() * totalWeight;
  for (let i = 0; i < byStage.length; i++) {
    r -= weights[i];
    if (r <= 0) return byStage[i];
  }
  return byStage[byStage.length - 1];
}

function getSameLineEvents(
  game: GameState,
  endingKey: string,
): Array<{ title: string; description: string; choices: Array<{ label: string; result: string }> }> {
  return game.endingEventSlots
    .filter((s) => s.endingKey === endingKey && s.generated && s.event)
    .sort((a, b) => a.stage - b.stage)
    .map((s) => ({
      title: s.event!.title,
      description: s.event!.description,
      choices: s.event!.choices.map((c) => ({ label: c.label, result: c.result })),
    }));
}

export function createPoolPlaceholderSlots(lines: EndingLine[]): PoolEventSlot[] {
  const slots: PoolEventSlot[] = [];
  for (const line of lines) {
    for (const stage of [1, 2, 3] as const) {
      slots.push({
        id: `${line.endingKey}_stage_${stage}`,
        endingKey: line.endingKey,
        stage,
        generated: false,
        event: null,
        minDay: stage * 3 + Math.floor(Math.random() * 3),
      });
    }
    const finalEvent = line.isFixed ? getFixedEndingTemplate(line.endingKey) : null;
    slots.push({
      id: `${line.endingKey}_final`,
      endingKey: line.endingKey,
      stage: 99,
      generated: line.isFixed,
      event: finalEvent,
      minDay: 12 + Math.floor(Math.random() * 5),
    });
  }
  return slots;
}

export function applyPreparedLoadout(game: GameState, prepared: PreparedLoadout): GameState {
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

export function normalizeLoadedGame(game: GameState | null | undefined) {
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
    endingLines: game.endingLines ?? [],
    endingEventSlots: game.endingEventSlots ?? [],
    daysSinceLastPoolEvent: game.daysSinceLastPoolEvent ?? 0,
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

export function enterEventPhase(game: GameState, pendingDayEvent: LlmGeneratedEvent | null): GameState {
  const currentEvent = pickEventForState(game, pendingDayEvent);
  const narrativeChain =
    currentEvent
    && !game.narrativeChain
    && currentEvent.chain?.isPartOfChain
    && currentEvent.chain.arcId
    && currentEvent.chain.arcTheme
    && currentEvent.chain.totalEventsInArc
      ? createNarrativeChain(
          {
            arcId: currentEvent.chain.arcId,
            theme: currentEvent.chain.arcTheme,
            maxDays: currentEvent.chain.totalEventsInArc,
          },
          game,
          undefined,
          currentEvent.chain.endingKey,
        )
      : game.narrativeChain;

  return {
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
  };
}

export function getLoadingCopy(loadingReason: LoadingReason | null, seed: number) {
  const variants =
    loadingReason === "free_text"
      ? ["你的方案正在被纳入考量", "广播系统已收到你的提案", "教学楼的秩序正在重新平衡"]
      : ["深海之下，暗流正在涌动", "水压稳定中，请稍候", "广播系统正在接收信号", "教学楼走廊传来微弱的回音", "海平面的另一端，有什么正在靠近"];

  return variants[seed % variants.length];
}

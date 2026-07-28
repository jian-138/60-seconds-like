import { cn } from "@/lib/utils";
import type { ExpeditionPlan, GameState } from "@/types/game";

export function ExpeditionOverlay({
  game,
  inventoryItems,
  expeditionDecision,
  expeditionPlan,
  onSetPreparation,
  onSkip,
  onSetDecision,
  onSelectCharacter,
  onToggleItem,
  onConfirm,
}: {
  game: GameState;
  inventoryItems: string[];
  expeditionDecision: boolean | null;
  expeditionPlan: ExpeditionPlan;
  onSetPreparation: (prepare: boolean) => void;
  onSkip: () => void;
  onSetDecision: (value: boolean) => void;
  onSelectCharacter: (characterId: string) => void;
  onToggleItem: (itemId: string) => void;
  onConfirm: () => void;
}) {
  return (
    <div className="space-y-6">
      {game.expedition?.active ? (
        <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
          <p className="text-lg leading-8 text-zinc-100">当前有角色在外探索中，预计 Day {game.expedition.returnDay} 返回。探索通道暂时关闭。</p>
          <div className="mt-5">
            <button
              type="button"
              onClick={onSkip}
              className="rounded-full border border-cyan-200/40 bg-cyan-300/15 px-5 py-3 text-sm text-white transition hover:-translate-y-0.5 hover:bg-cyan-300/20"
            >
              跳过探索
            </button>
          </div>
        </div>
      ) : null}

      {!game.expedition?.active && !game.expeditionPrepared ? (
        <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
          <p className="text-lg leading-8 text-zinc-100">今天是否为明天的外出探索做准备？</p>
          <p className="mt-3 text-sm leading-7 text-zinc-300">未准备时，今天只能决定“是”或“否”；不能直接把人派出去。</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onSetPreparation(true)}
              className="rounded-full border border-cyan-200/40 bg-cyan-300/15 px-5 py-3 text-sm text-white transition hover:-translate-y-0.5 hover:bg-cyan-300/20"
            >
              是
            </button>
            <button
              type="button"
              onClick={() => onSetPreparation(false)}
              className="rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm text-zinc-200 transition hover:bg-white/10"
            >
              否
            </button>
          </div>
        </div>
      ) : null}

      {!game.expedition?.active && game.expeditionPrepared ? (
        <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
          <p className="text-lg leading-8 text-zinc-100">昨天已经准备完毕，今天是否外出探索？</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onSetDecision(true)}
              className={cn(
                "rounded-full border px-5 py-3 text-sm transition",
                expeditionDecision ? "border-cyan-200/40 bg-cyan-300/15 text-white" : "border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10",
              )}
            >
              是
            </button>
            <button
              type="button"
              onClick={onSkip}
              className="rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm text-zinc-200 transition hover:bg-white/10"
            >
              否
            </button>
          </div>
        </div>
      ) : null}

      {!game.expedition?.active && game.expeditionPrepared && expeditionDecision ? (
        <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
          <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
            <p className="text-sm uppercase tracking-[0.28em] text-zinc-500">选择探索者</p>
            <div className="mt-4 grid gap-3">
              {game.characters
                .filter((character) => character.state === "home")
                .map((character) => (
                  <button
                    key={character.id}
                    type="button"
                    onClick={() => onSelectCharacter(character.id)}
                    className={cn(
                      "rounded-[20px] border px-4 py-4 text-left transition",
                      expeditionPlan.characterId === character.id
                        ? "border-cyan-200/40 bg-cyan-300/12 text-white"
                        : "border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10",
                    )}
                  >
                    <p className="font-display text-2xl">{character.name}</p>
                    <p className="mt-1 text-sm text-zinc-300">{character.ability}</p>
                  </button>
                ))}
            </div>
          </div>
          <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
            <p className="text-sm uppercase tracking-[0.28em] text-zinc-500">携带道具</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {inventoryItems.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => onToggleItem(item)}
                  className={cn(
                    "rounded-full px-4 py-2 text-sm transition",
                    expeditionPlan.itemIds.includes(item) ? "bg-cyan-200 text-slate-950" : "bg-white/5 text-zinc-300 hover:bg-white/10",
                  )}
                >
                  {item}
                </button>
              ))}
              {inventoryItems.length === 0 ? (
                <p className="text-sm leading-7 text-zinc-400">没有适合带出门的道具。医疗箱留在避难所内用于分配阶段。</p>
              ) : null}
            </div>
            <div className="mt-6">
              <button
                type="button"
                disabled={!expeditionPlan.characterId}
                onClick={onConfirm}
                className={cn(
                  "rounded-full border px-5 py-3 text-sm transition",
                  expeditionPlan.characterId
                    ? "border-cyan-200/40 bg-cyan-300/15 text-white hover:-translate-y-0.5 hover:bg-cyan-300/20"
                    : "cursor-not-allowed border-white/10 bg-white/5 text-zinc-500",
                )}
              >
                确认出发
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

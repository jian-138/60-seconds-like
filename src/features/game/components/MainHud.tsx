import { Bug, Compass, HeartPulse, Soup, Waves } from "lucide-react";
import { ENDING_THRESHOLD, formatResourceStock } from "@/lib/engine";
import { cn } from "@/lib/utils";
import type { GameState } from "@/types/game";
import { HudPill, phaseMeta } from "@/features/game/ui";

export function MainHud({
  game,
  dayEventDebugLabel,
  onToggleDebug,
  onShowCover,
}: {
  game: GameState;
  dayEventDebugLabel: string;
  onToggleDebug: () => void;
  onShowCover: () => void;
}) {
  const endingProgress = game.endingLines
    .map((line) => ({
      key: line.endingKey,
      name: line.name,
      value: Math.min(ENDING_THRESHOLD, game.endings[line.endingKey] ?? 0),
    }))
    .sort((left, right) => right.value - left.value)
    .slice(0, 3);

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 p-6">
      <div className="rounded-[28px] border border-white/10 bg-black/14 px-5 py-4 backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.38em] text-cyan-200/65">主场景 / 深海教学楼</p>
            <h2 className="mt-2 font-display text-3xl text-white">海平面上升一万米，但是学校没说放假</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <HudPill icon={Soup} label="Food" value={formatResourceStock("food", game.resources.food).replace(/^Food\s+/, "")} />
            <HudPill icon={Waves} label="Water" value={formatResourceStock("water", game.resources.water).replace(/^Water\s+/, "")} />
            <HudPill icon={HeartPulse} label="医疗箱" value={game.resources.medkit ? "可用" : "已用"} />
            <HudPill icon={Compass} label="探索" value={game.expedition?.active ? `Day ${game.expedition.returnDay} 归来` : game.expeditionPrepared ? "已准备" : "未准备"} />
          </div>
        </div>

        {endingProgress.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {endingProgress.map((ending) => (
              <div key={ending.key} className="min-w-36 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs text-zinc-200">
                <span className="text-cyan-100/80">{ending.name}</span>
                <span className="ml-2 text-zinc-400">{ending.value}/{ENDING_THRESHOLD}</span>
              </div>
            ))}
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {Object.entries(phaseMeta).map(([key, label]) => (
              <div
                key={key}
                className={cn(
                  "rounded-full border px-4 py-2 text-sm",
                  game.phase === key ? "border-cyan-200/35 bg-cyan-300/14 text-white" : "border-white/10 bg-white/5 text-zinc-400",
                )}
              >
                {label}
              </div>
            ))}
          </div>
          <div className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-zinc-200">
            {game.loadoutStatus === "ready" ? "本局物资已浮出水面" : null}
            {game.loadoutStatus === "failed" ? "本局物资由备份清单接管" : null}
          </div>
          <div
            title={game.dayEventDebug.detail ?? undefined}
            className={cn(
              "rounded-full border px-4 py-2 text-sm",
              game.dayEventDebug.status === "failed"
                ? "border-amber-300/25 bg-amber-300/10 text-amber-100"
                : game.dayEventDebug.status === "success"
                  ? "border-emerald-300/20 bg-emerald-300/10 text-emerald-100"
                  : "border-white/10 bg-white/5 text-zinc-200",
            )}
          >
            {dayEventDebugLabel}
          </div>
          <div className="flex flex-wrap gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={onToggleDebug}
              className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-zinc-200 transition hover:bg-white/10"
            >
              <span className="inline-flex items-center gap-2">
                <Bug className="h-4 w-4" />
                调试
              </span>
            </button>
            <button
              type="button"
              onClick={onShowCover}
              className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-zinc-200 transition hover:bg-white/10"
            >
              返回封面
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

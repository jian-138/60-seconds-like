import type { GameState } from "@/types/game";

export function DiaryOverlay({
  game,
  onContinue,
}: {
  game: GameState;
  onContinue: () => void;
}) {
  return (
    <div className="flex min-h-[520px] flex-col">
      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
          <p className="text-lg leading-8 text-zinc-100">{game.ui.diaryEnhanced ?? game.report.summary}</p>
        </div>
        <div className="space-y-3">
          {game.report.highlights.map((item) => (
            <div key={item} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-zinc-200">
              {item}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-auto flex items-center justify-between border-t border-white/10 pt-6">
        <div className="text-sm text-zinc-400">
          <span className="uppercase tracking-[0.28em] text-zinc-500">Page 01</span>
          <p className="mt-2">阅读完本日总结后，在这里继续翻到下一阶段。</p>
        </div>
        <button
          type="button"
          onClick={onContinue}
          className="rounded-full border border-cyan-200/40 bg-cyan-300/15 px-6 py-3 text-sm text-white transition hover:-translate-y-0.5 hover:bg-cyan-300/20"
        >
          进入物资分配
        </button>
      </div>
    </div>
  );
}

import type { GameState } from "@/types/game";

export function GameOverOverlay({
  game,
  onRestart,
  onShowCover,
}: {
  game: GameState;
  onRestart: () => void;
  onShowCover: () => void;
}) {
  const topEndings = game.endingLines
    .map((line) => ({ ...line, value: game.endings[line.endingKey] ?? 0 }))
    .sort((left, right) => right.value - left.value)
    .slice(0, 6);

  return (
    <div className="flex min-h-[calc(100vh-7rem)] items-end">
      <div className="grid w-full gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="rounded-[28px] border border-white/10 bg-black/35 p-6 backdrop-blur-xl">
          <p className="text-lg leading-8 text-zinc-100">{game.report.summary}</p>
          <p className="mt-4 text-sm text-zinc-300">
            坚持到 Day {game.report.day}。幸存人数：{game.characters.filter((character) => character.state !== "dead").length}
          </p>
        </div>
        <div className="space-y-3 rounded-[28px] border border-white/10 bg-black/30 p-5 backdrop-blur-xl">
          {game.report.highlights.map((item) => (
            <div key={item} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-zinc-200">
              {item}
            </div>
          ))}
        </div>
        {topEndings.length > 0 ? (
          <div className="rounded-[28px] border border-white/10 bg-black/30 p-5 backdrop-blur-xl lg:col-span-2">
            <p className="text-sm uppercase tracking-[0.28em] text-zinc-500">结局线</p>
            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {topEndings.map((ending) => (
                <div key={ending.endingKey} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-zinc-200">
                  <div className="flex items-center justify-between gap-3">
                    <span>{ending.name}</span>
                    <span className="text-cyan-100">{ending.value}/10</span>
                  </div>
                  <p className="mt-2 text-xs leading-6 text-zinc-400">{ending.theme}</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-3 lg:col-span-2">
          <button
            type="button"
            onClick={onRestart}
            className="rounded-full border border-cyan-200/40 bg-cyan-300/15 px-5 py-3 text-sm text-white transition hover:-translate-y-0.5 hover:bg-cyan-300/20"
          >
            再来一局
          </button>
          <button
            type="button"
            onClick={onShowCover}
            className="rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm text-zinc-200 transition hover:bg-white/10"
          >
            返回封面
          </button>
        </div>
      </div>
    </div>
  );
}

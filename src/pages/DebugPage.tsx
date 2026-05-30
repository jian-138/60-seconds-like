import { useMemo } from "react";
import { Link } from "react-router-dom";
import { buildDebugSnapshot } from "@/lib/gameEngine";
import { useGameStore } from "@/store/useGameStore";

export default function DebugPage() {
  const game = useGameStore((store) => store.game);
  const snapshot = useMemo(() => buildDebugSnapshot(game), [game]);

  return (
    <div className="mx-auto min-h-screen max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.35em] text-cyan-200/60">Debug Console</p>
          <h1 className="mt-3 font-display text-4xl text-white">运行时状态快照</h1>
        </div>
        <Link to="/" className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-zinc-200 transition hover:bg-white/10">
          返回主界面
        </Link>
      </div>

      <div className="mt-6 rounded-[28px] border border-white/10 bg-zinc-950/60 p-6">
        <pre className="overflow-x-auto text-sm leading-7 text-zinc-200">{JSON.stringify(snapshot, null, 2)}</pre>
      </div>
    </div>
  );
}

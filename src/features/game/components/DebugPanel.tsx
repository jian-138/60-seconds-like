import { X } from "lucide-react";

export function DebugPanel({
  snapshot,
  onClose,
}: {
  snapshot: unknown;
  onClose: () => void;
}) {
  return (
    <div className="absolute left-6 top-40 z-20 w-[360px] rounded-[28px] border border-white/10 bg-zinc-950/80 p-5 backdrop-blur-xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.34em] text-cyan-200/60">Debug</p>
          <h3 className="mt-2 font-display text-2xl text-white">运行时状态</h3>
        </div>
        <button type="button" onClick={onClose} className="rounded-full border border-white/10 p-2 text-zinc-300 transition hover:bg-white/10">
          <X className="h-4 w-4" />
        </button>
      </div>
      <pre className="mt-4 max-h-[360px] overflow-auto rounded-2xl bg-black/30 p-4 text-xs leading-6 text-zinc-200">{JSON.stringify(snapshot, null, 2)}</pre>
    </div>
  );
}

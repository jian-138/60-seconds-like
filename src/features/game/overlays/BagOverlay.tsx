import type { InventoryItem } from "@/types/game";

export function BagOverlay({
  ownedItems,
  unavailableItems,
  missingItems,
  onClose,
}: {
  ownedItems: InventoryItem[];
  unavailableItems: InventoryItem[];
  missingItems: InventoryItem[];
  onClose: () => void;
}) {
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
        <p className="text-sm uppercase tracking-[0.28em] text-zinc-500">已拥有</p>
        <div className="mt-4 space-y-3">
          {ownedItems.map((item) => (
            <div key={item.id} className="rounded-2xl border border-cyan-200/15 bg-cyan-300/6 px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-base text-zinc-50">{item.name}</p>
                <span className="text-sm text-emerald-200">✓</span>
              </div>
              <p className="mt-2 text-sm text-zinc-300">{item.sourceLabel}</p>
            </div>
          ))}
          {ownedItems.length === 0 ? <p className="text-sm text-zinc-500">书包里暂时空得像周一早读。</p> : null}
        </div>
      </div>
      <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
        <p className="text-sm uppercase tracking-[0.28em] text-zinc-500">暂不可用</p>
        <div className="mt-4 space-y-3">
          {unavailableItems.map((item) => (
            <div key={item.id} className="rounded-2xl border border-amber-200/15 bg-amber-300/6 px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-base text-zinc-100">{item.name}</p>
                <span className="text-sm text-amber-200">!</span>
              </div>
              <p className="mt-2 text-sm text-zinc-300">{item.sourceLabel}</p>
            </div>
          ))}
          {unavailableItems.length === 0 ? <p className="text-sm text-zinc-500">没有被带走、用掉或遗失的道具。</p> : null}
        </div>
      </div>
      <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
        <p className="text-sm uppercase tracking-[0.28em] text-zinc-500">未获得</p>
        <div className="mt-4 space-y-3">
          {missingItems.map((item) => (
            <div key={item.id} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 opacity-70">
              <div className="flex items-center justify-between gap-3">
                <p className="text-base text-zinc-200">{item.name}</p>
                <span className="text-sm text-zinc-500">✗</span>
              </div>
              <p className="mt-2 text-sm text-zinc-500">{item.sourceLabel}</p>
            </div>
          ))}
          {missingItems.length === 0 ? <p className="text-sm text-zinc-500">暂无尚未发现的道具。</p> : null}
        </div>
      </div>
      <div className="lg:col-span-3">
        <button
          type="button"
          onClick={onClose}
          className="rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm text-zinc-200 transition hover:bg-white/10"
        >
          关闭书包
        </button>
      </div>
    </div>
  );
}

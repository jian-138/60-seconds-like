import { cn } from "@/lib/utils";
import type { ActiveEvent, GameState } from "@/types/game";

export function EventOverlay({
  game,
  eventCopy,
  freeTextInput,
  submittedFreeText,
  onFreeTextInputChange,
  onSubmitFreeText,
  onConfirmFreeTextJudgement,
  onResolveEvent,
}: {
  game: GameState;
  eventCopy: ActiveEvent | null;
  freeTextInput: string;
  submittedFreeText: string;
  onFreeTextInputChange: (value: string) => void;
  onSubmitFreeText: () => Promise<void>;
  onConfirmFreeTextJudgement: () => void;
  onResolveEvent: (choiceId: string) => void;
}) {
  if (!eventCopy) {
    return (
      <div className="rounded-[24px] border border-white/10 bg-black/25 px-6 py-10 text-center text-zinc-200">
        <p className="text-lg text-zinc-100">今天的动静还没真正靠近这层楼。</p>
        <p className="mt-3 text-sm text-zinc-400">如果这里短暂空白，通常说明存档恢复后还没把当日内容重新接上。</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
        {game.narrativeChain?.active ? (
          <div className="mb-3 flex flex-wrap gap-2">
            <span className="rounded-full border border-cyan-200/30 bg-cyan-300/10 px-3 py-1 text-xs text-cyan-50">
              {game.narrativeChain.theme} 第 {game.narrativeChain.currentDay}/{game.narrativeChain.maxDays} 天
            </span>
            {game.narrativeChain.triggeredByFreeText ? (
              <span className="rounded-full border border-cyan-200/20 bg-cyan-300/5 px-3 py-1 text-xs text-cyan-100/80">由你的选择引发的事件</span>
            ) : null}
          </div>
        ) : null}
        <p className="text-sm uppercase tracking-[0.28em] text-zinc-500">{game.currentEvent?.category ?? "事件"}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {game.currentEvent?.tags.map((tag) => (
            <span key={tag} className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-zinc-300">
              {tag}
            </span>
          ))}
        </div>
        <p className="mt-3 text-lg leading-8 text-zinc-100">{eventCopy.description}</p>
      </div>

      {game.currentEvent?.interactionType === "YES_NO" ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[eventCopy.choices[0], eventCopy.choices[1]].filter(Boolean).map((choice, index) => (
            <button
              key={choice.id}
              type="button"
              disabled={Boolean(choice.disabledReason)}
              onClick={() => onResolveEvent(choice.id)}
              className={cn(
                "rounded-[24px] border px-5 py-4 text-left transition",
                choice.disabledReason
                  ? "cursor-not-allowed border-white/10 bg-white/5 text-zinc-500"
                  : "border-cyan-300/20 bg-cyan-300/8 hover:-translate-y-1 hover:border-cyan-200/40 hover:bg-cyan-300/14",
              )}
            >
              <p className="text-[11px] uppercase tracking-[0.35em] text-cyan-200/60">{index === 0 ? "是" : "否"}</p>
              <p className="mt-2 text-base text-zinc-50">{choice.label}</p>
            </button>
          ))}
        </div>
      ) : null}

      {game.currentEvent?.interactionType === "ITEM_SELECT" ? (
        <div className="grid gap-4">
          {eventCopy.choices.map((choice) => (
            <button
              key={choice.id}
              type="button"
              disabled={Boolean(choice.disabledReason)}
              onClick={() => onResolveEvent(choice.id)}
              className={cn(
                "rounded-[24px] border px-5 py-4 text-left transition",
                choice.disabledReason
                  ? "cursor-not-allowed border-white/10 bg-white/5 text-zinc-500"
                  : "border-cyan-300/20 bg-cyan-300/8 hover:-translate-y-1 hover:border-cyan-200/40 hover:bg-cyan-300/14",
              )}
            >
              <p className="text-lg text-zinc-50">{choice.label}</p>
              {choice.disabledReason ? <p className="mt-2 text-xs text-rose-200/80">{choice.disabledReason}</p> : null}
            </button>
          ))}
        </div>
      ) : null}

      {game.currentEvent?.interactionType === "NONE" ? (
        <button
          type="button"
          onClick={() => onResolveEvent(eventCopy.choices[0].id)}
          className="rounded-full border border-cyan-200/40 bg-cyan-300/15 px-5 py-3 text-sm text-white transition hover:-translate-y-0.5 hover:bg-cyan-300/20"
        >
          继续
        </button>
      ) : null}

      {game.currentEvent?.interactionType === "RESOURCE_PICK" ? (
        <div className="space-y-5">
          <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
            <p className="text-sm uppercase tracking-[0.28em] text-zinc-500">快速通道</p>
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              {eventCopy.choices.map((choice) => (
                <button
                  key={choice.id}
                  type="button"
                  disabled={Boolean(choice.disabledReason)}
                  onClick={() => onResolveEvent(choice.id)}
                  className={cn(
                    "rounded-[20px] border px-4 py-4 text-left transition",
                    choice.disabledReason
                      ? "cursor-not-allowed border-white/10 bg-white/5 text-zinc-500"
                      : "border-cyan-300/20 bg-cyan-300/8 hover:-translate-y-1 hover:border-cyan-200/40 hover:bg-cyan-300/14",
                  )}
                >
                  <p className="text-base text-zinc-50">{choice.label}</p>
                  {choice.disabledReason ? <p className="mt-2 text-xs text-rose-200/80">{choice.disabledReason}</p> : null}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
            <p className="text-center text-sm uppercase tracking-[0.3em] text-zinc-500">或者，写下你的方案</p>
            <textarea
              value={submittedFreeText || freeTextInput}
              onChange={(event) => onFreeTextInputChange(event.target.value.slice(0, 50))}
              readOnly={Boolean(submittedFreeText)}
              placeholder="描述你的解决方法..."
              className="mt-4 min-h-32 w-full rounded-[20px] border border-white/10 bg-white/5 px-4 py-3 text-sm leading-7 text-zinc-100 outline-none placeholder:text-zinc-500"
            />
            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="text-xs text-zinc-500">{(submittedFreeText || freeTextInput).length}/50</span>
              <button
                type="button"
                disabled={Boolean(submittedFreeText) || freeTextInput.trim().length === 0}
                onClick={() => void onSubmitFreeText()}
                className={cn(
                  "rounded-full border px-5 py-3 text-sm transition",
                  Boolean(submittedFreeText) || freeTextInput.trim().length === 0
                    ? "cursor-not-allowed border-white/10 bg-white/5 text-zinc-500"
                    : "border-cyan-200/40 bg-cyan-300/15 text-white hover:-translate-y-0.5 hover:bg-cyan-300/20",
                )}
              >
                提交方案
              </button>
            </div>

            {game.ui.freeTextJudgement ? (
              <div
                className={cn(
                  "mt-4 rounded-[20px] border px-4 py-4",
                  game.ui.freeTextJudgement.passed ? "border-emerald-300/25 bg-emerald-300/8" : "border-rose-300/25 bg-rose-300/8",
                )}
              >
                <p className="text-sm leading-7 text-zinc-100">{game.ui.freeTextJudgement.narrative}</p>
                <div className="mt-4 flex flex-wrap gap-2 text-xs text-zinc-200">
                  <span className="rounded-full border border-white/10 px-3 py-1">
                    Food {game.ui.freeTextJudgement.resourcePreserved.food ? "✓" : "✗"}
                  </span>
                  <span className="rounded-full border border-white/10 px-3 py-1">
                    Water {game.ui.freeTextJudgement.resourcePreserved.water ? "✓" : "✗"}
                  </span>
                  <span className="rounded-full border border-white/10 px-3 py-1">
                    医疗箱 {game.ui.freeTextJudgement.resourcePreserved.medkit ? "✓" : "✗"}
                  </span>
                </div>
                {game.ui.freeTextJudgement.triggersChain ? (
                  <p className="mt-3 text-xs text-cyan-100/80">这个选择引发了连锁反应...</p>
                ) : null}
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={onConfirmFreeTextJudgement}
                    className="rounded-full border border-cyan-200/40 bg-cyan-300/15 px-5 py-3 text-sm text-white transition hover:-translate-y-0.5 hover:bg-cyan-300/20"
                  >
                    确认
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

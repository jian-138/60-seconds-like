import { Soup } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CharacterState, GameOverlay } from "@/types/game";

export const phaseMeta: Record<Exclude<GameOverlay, null>, string> = {
  diary: "日记总结",
  supply: "物资分配",
  expedition: "外出探索",
  event: "当日事件",
  game_over: "结局",
  bag: "书包",
};

const characterArtMap: Record<string, string> = {
  laoma: "char_laoma_default",
  meili: "char_liuli_default",
  tiezhu: "char_wangtz_default",
  xiaoyu: "char_zhaoxy_default",
};

export function HudPill({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Soup;
  label: string;
  value: string;
}) {
  return (
    <div className="inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-zinc-100">
      <Icon className="h-4 w-4 text-cyan-100/75" />
      <span className="text-zinc-300">{label}</span>
      <span>{value}</span>
    </div>
  );
}

export function StatusLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
      <span className="text-zinc-400">{label}</span>
      <span className="text-right text-zinc-100">{value}</span>
    </div>
  );
}

export function getCharacterAssetId(characterId: string) {
  return characterArtMap[characterId] ?? "char_laoma_default";
}

export function getCharacterStateLabel(character: CharacterState) {
  if (character.state === "away") return "外出探索中";
  if (character.state === "mad") return "疯狂";
  if (character.state === "dead") return "已死亡";
  return "在场";
}

export function getEndingAssetId(currentEnding: string | null) {
  if (currentEnding === "《终于放假》") return "ending_vacation";
  if (currentEnding === "《高考取消》") return "ending_cancel_exam";
  if (currentEnding === "《宠物占领学校》") return "ending_pet_takeover";
  if (currentEnding === "全员死亡") return "ending_all_dead";
  return "ending_vacation";
}

export function SceneArtFallback({ label }: { label: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_top,rgba(72,229,255,0.16),transparent_28%),linear-gradient(180deg,rgba(3,13,20,0.84),rgba(2,8,14,0.98))] px-8 text-center">
      <div>
        <p className="text-xs uppercase tracking-[0.34em] text-cyan-200/60">Art Placeholder</p>
        <p className="mt-3 text-base text-zinc-100">{label}</p>
      </div>
    </div>
  );
}

export function CharacterArtFallback({
  label,
  compact = false,
}: {
  label: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex h-full w-full items-center justify-center bg-[linear-gradient(180deg,rgba(10,27,41,0.75),rgba(4,11,19,0.92))] px-4 text-center text-zinc-200",
        compact ? "text-xs" : "text-sm",
      )}
    >
      <div>
        <p className="uppercase tracking-[0.28em] text-cyan-100/55">Portrait</p>
        <p className="mt-2">{label}</p>
      </div>
    </div>
  );
}

export function getOverlayTitle(
  activeOverlay: GameOverlay,
  phase: string,
  game: { report: { title: string }; currentEvent: { title: string } | null; currentEnding: string | null },
) {
  if (activeOverlay === "diary") return game.report.title;
  if (activeOverlay === "event") return game.currentEvent?.title ?? "事件";
  if (activeOverlay === "game_over") return game.currentEnding ?? "广播结束";
  if (activeOverlay === "bag") return "本局书包";
  if (activeOverlay === "supply") return "今天谁还能继续扛";
  if (activeOverlay === "expedition") return phase === "expedition" ? "外出状态锁" : "探索";
  return "覆盖层";
}

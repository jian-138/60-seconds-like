import { X } from "lucide-react";
import { ArtImage } from "@/components/ArtImage";
import { cn } from "@/lib/utils";
import type { GameOverlay } from "@/types/game";
import { SceneArtFallback, getOverlayTitle, getEndingAssetId, phaseMeta } from "@/features/game/ui";

export function OverlayShell({
  activeOverlay,
  phase,
  game,
  onClose,
  children,
}: {
  activeOverlay: Exclude<GameOverlay, null>;
  phase: string;
  game: { report: { title: string }; currentEvent: { title: string } | null; currentEnding: string | null };
  onClose: () => void;
  children: React.ReactNode;
}) {
  const isGameOver = activeOverlay === "game_over";
  const gameOverAssetId = getEndingAssetId(game.currentEnding);

  return (
    <div
      className={cn(
        "absolute inset-0 z-40 flex bg-slate-950/45 backdrop-blur-sm",
        isGameOver ? "items-stretch justify-stretch p-0" : "items-center justify-center p-2 sm:p-4",
      )}
    >
      <div
        className={cn(
          "relative w-full border border-white/10 shadow-[0_30px_120px_rgba(0,0,0,0.45)]",
          isGameOver
            ? "overflow-hidden rounded-none bg-[#07111c]"
            : "max-w-4xl rounded-[32px] bg-[#07111c]/96 p-6",
        )}
      >
        {isGameOver ? (
          <>
            <ArtImage
              assetId={gameOverAssetId}
              alt="结局背景"
              className="absolute inset-0"
              imgClassName="object-cover"
              fallback={<SceneArtFallback label="结局图待放入" />}
            />
            <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(2,8,14,0.18),rgba(2,8,14,0.62)_42%,rgba(2,8,14,0.92)),radial-gradient(circle_at_top,rgba(72,229,255,0.12),transparent_26%)]" />
          </>
        ) : null}
        <div
          className={cn(
            "flex items-start justify-between gap-4",
            isGameOver && "relative z-10 px-6 pt-6 sm:px-10 sm:pt-10",
          )}
        >
          <div>
            <p className="text-[11px] uppercase tracking-[0.34em] text-cyan-200/60">
              {phaseMeta[activeOverlay] ?? "覆盖层"}
            </p>
            <h3 className="mt-2 font-display text-3xl text-white">{getOverlayTitle(activeOverlay, phase, game)}</h3>
          </div>
          {!isGameOver ? (
            <button type="button" onClick={onClose} className="rounded-full border border-white/10 p-2 text-zinc-300 transition hover:bg-white/10">
              <X className="h-5 w-5" />
            </button>
          ) : null}
        </div>

        <div className={cn("mt-6", isGameOver && "relative z-10 px-6 pb-10 sm:px-10 sm:pb-12")}>
          {children}
        </div>
      </div>
    </div>
  );
}

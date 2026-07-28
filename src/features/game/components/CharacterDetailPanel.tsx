import { X } from "lucide-react";
import { ArtImage } from "@/components/ArtImage";
import { getMoodText } from "@/lib/engine";
import { cn } from "@/lib/utils";
import type { CharacterState } from "@/types/game";
import { CharacterArtFallback, StatusLine, getCharacterAssetId, getCharacterStateLabel } from "@/features/game/ui";

export function CharacterDetailPanel({
  character,
  onClose,
}: {
  character: CharacterState;
  onClose: () => void;
}) {
  return (
    <div className="absolute right-6 top-40 z-20 w-[min(340px,calc(100vw-3rem))] rounded-[28px] border border-white/10 bg-zinc-950/60 p-5 backdrop-blur-xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.34em] text-cyan-200/60">角色状态</p>
          <h3 className="mt-2 font-display text-2xl text-white">{character.name}</h3>
        </div>
        <button type="button" onClick={onClose} className="rounded-full border border-white/10 p-2 text-zinc-300 transition hover:bg-white/10">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-4 overflow-hidden rounded-[24px] border border-white/10 bg-[linear-gradient(180deg,rgba(10,27,41,0.6),rgba(4,11,19,0.9))]">
        <ArtImage
          assetId={getCharacterAssetId(character.id)}
          alt={`${character.name} 完整立绘`}
          className="h-[360px] w-full"
          imgClassName={cn("object-contain object-top px-4 pt-4", character.state === "away" && "grayscale")}
          fallback={<CharacterArtFallback label={`${character.name} 立绘待放入`} />}
        />
      </div>
      <div className="mt-4 space-y-3 text-sm text-zinc-200">
        <StatusLine label="身份" value={character.title} />
        <StatusLine label="能力" value={character.ability} />
        <StatusLine label="状态" value={getCharacterStateLabel(character)} />
        <StatusLine label="健康" value={`${character.health} / 6`} />
        <StatusLine label="饥饿" value={`${character.hunger} / 6`} />
        <StatusLine label="口渴" value={`${character.thirst} / 6`} />
        <StatusLine label="疾病" value={`${character.sick} / 6`} />
        <StatusLine label="心态" value={`${character.mood} / 3 · ${getMoodText(character.mood)}`} />
      </div>
    </div>
  );
}

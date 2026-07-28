import { ArtImage } from "@/components/ArtImage";
import { getCharacterConditionText } from "@/lib/engine";
import { cn } from "@/lib/utils";
import type { CharacterState } from "@/types/game";
import { CharacterArtFallback, getCharacterAssetId } from "@/features/game/ui";

export function CharacterRoster({
  visibleCharacters,
  selectedCharacterId,
  onSelectCharacter,
}: {
  visibleCharacters: CharacterState[];
  selectedCharacterId: string | null;
  onSelectCharacter: (characterId: string) => void;
}) {
  return (
    <div className="absolute inset-x-0 bottom-0 z-10 px-6 pb-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {visibleCharacters.map((character) => (
          <button
            key={character.id}
            type="button"
            onClick={() => onSelectCharacter(character.id)}
            className={cn(
              "group rounded-[28px] border bg-zinc-950/34 p-4 text-left backdrop-blur-xl transition hover:-translate-y-1",
              selectedCharacterId === character.id ? "border-cyan-200/35 shadow-[0_0_40px_rgba(64,208,255,0.12)]" : "border-white/10",
              character.state === "mad" && "animate-pulse border-rose-300/30",
              character.state === "away" && "border-zinc-300/10 bg-black/45 opacity-80",
            )}
          >
            <div className="relative overflow-hidden rounded-[22px] border border-white/10 bg-[linear-gradient(180deg,rgba(10,27,41,0.55),rgba(4,11,19,0.82))]">
              <ArtImage
                assetId={getCharacterAssetId(character.id)}
                alt={`${character.name} 立绘`}
                className="h-40 w-full"
                imgClassName={cn("object-contain object-top px-3 pt-3", character.state === "away" && "grayscale")}
                fallback={<CharacterArtFallback compact label={`${character.name} 立绘待放入`} />}
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#07111c] to-transparent" />
            </div>
            <div className="flex items-start justify-between gap-3">
              <div className="mt-4">
                <p className="font-display text-2xl text-white">{character.name}</p>
                <p className="text-sm text-cyan-100/65">{character.title}</p>
              </div>
              <span
                className={cn(
                  "mt-4 rounded-full border px-3 py-1 text-xs",
                  character.state === "away"
                    ? "border-zinc-300/15 bg-white/5 text-zinc-300"
                    : character.state === "mad"
                      ? "border-rose-300/20 bg-rose-300/10 text-rose-100"
                      : "border-white/10 text-zinc-300",
                )}
              >
                {character.state === "away" ? "外出中" : character.state === "mad" ? "疯狂" : "在场"}
              </span>
            </div>
            <p className="mt-3 text-sm leading-7 text-zinc-200/75">{character.quote}</p>
            <p className="mt-3 text-sm text-zinc-100">{getCharacterConditionText(character)}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

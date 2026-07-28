import type { PetState } from "@/types/game";

export function SceneFooter({
  pets,
  onOpenBag,
}: {
  pets: PetState[];
  onOpenBag: () => void;
}) {
  return (
    <div className="absolute left-6 bottom-6 z-20 flex flex-wrap items-end gap-3">
      <button
        type="button"
        onClick={onOpenBag}
        className="rounded-full border border-white/10 bg-black/35 px-5 py-3 text-sm text-white transition hover:bg-white/10"
      >
        书包
      </button>
      <div className="flex flex-wrap gap-2">
        {pets.map((pet) => (
          <div key={pet.id} className="rounded-full border border-white/10 bg-black/35 px-4 py-2 text-sm text-zinc-200">
            {pet.name} {pet.adopted ? "已领养" : `${pet.progress}%`}
          </div>
        ))}
      </div>
    </div>
  );
}

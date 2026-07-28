import { formatResourceStock, getCharacterConditionText } from "@/lib/engine";
import { cn } from "@/lib/utils";
import type { CharacterState, GameState, SupplySelection } from "@/types/game";

export function SupplyOverlay({
  game,
  homeCharacters,
  inventoryItems,
  selection,
  onToggleSelection,
  onConfirm,
}: {
  game: GameState;
  homeCharacters: CharacterState[];
  inventoryItems: string[];
  selection: SupplySelection;
  onToggleSelection: (characterId: string, resource: "food" | "water" | "medkit") => void;
  onConfirm: () => void;
}) {
  return (
    <div>
      <div className="mb-5 flex flex-wrap gap-3 rounded-[24px] border border-white/10 bg-black/25 p-4 text-sm text-zinc-200">
        <span>{formatResourceStock("food", game.resources.food)}</span>
        <span>{formatResourceStock("water", game.resources.water)}</span>
        <span>医疗箱：{game.resources.medkit ? "可用" : "无"}</span>
        <span>高考卷：{inventoryItems.includes("高考试卷") ? "已持有" : "无"}</span>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        {homeCharacters.map((character) => (
          <div key={character.id} className="rounded-[24px] border border-white/10 bg-black/25 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-2xl text-white">{character.name}</p>
                <p className="text-sm text-cyan-100/65">{character.title}</p>
              </div>
              <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-zinc-300">
                {character.state === "mad" ? "疯狂" : "正常"}
              </span>
            </div>
            <p className="mt-3 text-sm text-zinc-100">{getCharacterConditionText(character)}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {[
                { key: "food", label: "Food" },
                { key: "water", label: "Water" },
                { key: "medkit", label: "医疗箱" },
              ].map((option) => {
                const resourceKey = option.key as "food" | "water" | "medkit";
                const disabled = resourceKey === "medkit" && (!game.resources.medkit || character.state === "mad");
                return (
                  <button
                    key={option.key}
                    type="button"
                    disabled={disabled}
                    onClick={() => onToggleSelection(character.id, resourceKey)}
                    className={cn(
                      "rounded-full px-4 py-2 text-sm transition",
                      selection[character.id]?.[resourceKey]
                        ? "bg-cyan-200 text-slate-950"
                        : "bg-white/5 text-zinc-300 hover:bg-white/10",
                      disabled && "cursor-not-allowed opacity-40",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-6">
        <button
          type="button"
          onClick={onConfirm}
          className="rounded-full border border-cyan-200/40 bg-cyan-300/15 px-5 py-3 text-sm text-white transition hover:-translate-y-0.5 hover:bg-cyan-300/20"
        >
          确认分配
        </button>
      </div>
    </div>
  );
}

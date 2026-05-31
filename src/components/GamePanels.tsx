import { BrainCircuit, BriefcaseBusiness, HeartPulse, RadioTower, ShieldAlert, Soup, Waves } from "lucide-react";
import { cn } from "@/lib/utils";
import { getCharacterConditionText } from "@/lib/gameEngine";
import type { CharacterState, EventChoice, GameState } from "@/types/game";

const resourceCards = [
  { key: "food", label: "Food", icon: Soup, color: "from-amber-400/30 to-orange-500/10" },
  { key: "water", label: "Water", icon: Waves, color: "from-cyan-400/30 to-blue-500/10" },
];

export function SectionShell({
  eyebrow,
  title,
  children,
  className,
}: {
  eyebrow: string;
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-[28px] border border-white/10 bg-white/5 p-6 shadow-[0_20px_80px_rgba(0,0,0,0.25)] backdrop-blur-xl", className)}>
      <p className="text-[11px] uppercase tracking-[0.35em] text-cyan-200/60">{eyebrow}</p>
      <h2 className="mt-3 font-display text-3xl text-zinc-50">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function ResourceSidebar({ game }: { game: GameState }) {
  return (
    <aside className="space-y-4">
      <SectionShell eyebrow="生存快照" title={`Day ${game.day}`}>
        <div className="grid gap-3">
          {resourceCards.map(({ key, label, icon: Icon, color }) => (
            <div key={key} className={cn("rounded-3xl border border-white/10 bg-gradient-to-br p-4", color)}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-[0.28em] text-zinc-300/70">{label}</p>
                  <p className="mt-2 font-display text-3xl text-white">{game.resources[key as "food" | "water"]}</p>
                </div>
                <Icon className="h-6 w-6 text-cyan-100/70" />
              </div>
            </div>
          ))}
          <MiniStat icon={HeartPulse} label="医疗箱" value={game.resources.medkit ? "可用" : "已耗尽"} />
          <MiniStat icon={BriefcaseBusiness} label="探索状态" value={game.expedition?.active ? `归来日 Day ${game.expedition.returnDay}` : "无人外出"} />
          <MiniStat icon={RadioTower} label="结局线" value={`${Object.values(game.endings).filter((value) => value > 0).length} 条已启动`} />
          <MiniStat icon={ShieldAlert} label="宠物进度" value={game.pets.map((pet) => `${pet.name} ${pet.progress}%`).join(" / ")} />
        </div>
      </SectionShell>
      <SectionShell eyebrow="库存" title="关键道具">
        <div className="flex flex-wrap gap-2">
          {game.inventory.items
            .filter((item) => item.owned)
            .map((item) => (
            <span key={item.id} className="rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1 text-sm text-cyan-50">
              {item.name}
            </span>
          ))}
        </div>
      </SectionShell>
    </aside>
  );
}

function MiniStat({ icon: Icon, label, value }: { icon: typeof BrainCircuit; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-zinc-950/50 p-4">
      <div className="flex items-center gap-3">
        <div className="rounded-2xl bg-white/5 p-2">
          <Icon className="h-4 w-4 text-cyan-100/80" />
        </div>
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-zinc-400">{label}</p>
          <p className="mt-1 text-sm text-zinc-100">{value}</p>
        </div>
      </div>
    </div>
  );
}

export function CharacterCard({
  character,
  children,
  dimmed,
}: {
  character: CharacterState;
  children?: React.ReactNode;
  dimmed?: boolean;
}) {
  return (
    <div className={cn("rounded-[26px] border border-white/10 bg-zinc-950/50 p-4 transition", dimmed && "opacity-50")}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-display text-2xl text-white">{character.name}</p>
          <p className="text-sm text-cyan-100/65">{character.title}</p>
          <p className="mt-2 text-xs uppercase tracking-[0.28em] text-zinc-500">{character.state}</p>
        </div>
        <div className="rounded-full border border-white/10 px-3 py-1 text-xs text-zinc-300">{character.ability}</div>
      </div>
      <p className="mt-4 text-sm text-zinc-300">{character.quote}</p>
      <p className="mt-3 text-sm text-zinc-100">{getCharacterConditionText(character)}</p>
      {children ? <div className="mt-4">{children}</div> : null}
    </div>
  );
}

export function ChoiceButton({
  choice,
  index,
  onClick,
}: {
  choice: EventChoice;
  index: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={Boolean(choice.disabledReason)}
      onClick={onClick}
      className={cn(
        "group rounded-[24px] border px-5 py-4 text-left transition duration-200",
        choice.disabledReason
          ? "cursor-not-allowed border-white/10 bg-white/5 text-zinc-500"
          : "border-cyan-300/20 bg-cyan-300/8 hover:-translate-y-1 hover:border-cyan-200/40 hover:bg-cyan-300/14",
      )}
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.35em] text-cyan-200/60">选项 {index + 1}</p>
          <p className="mt-2 text-lg text-zinc-50">{choice.label}</p>
          <p className="mt-2 text-sm text-zinc-300">{choice.result}</p>
        </div>
        <div className="text-right text-xs text-zinc-400">{choice.disabledReason ?? "可执行"}</div>
      </div>
    </button>
  );
}

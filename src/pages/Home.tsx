import { useEffect, useMemo, useState } from "react";
import {
  BookOpenText,
  Bug,
  Compass,
  HeartPulse,
  Play,
  RadioTower,
  RotateCcw,
  Save,
  Settings2,
  ShieldAlert,
  Soup,
  UserRound,
  Waves,
  X,
} from "lucide-react";
import { buildDebugSnapshot, getCharacterConditionText, getHomeCharacters, getMoodText } from "@/lib/gameEngine";
import { cn } from "@/lib/utils";
import { useGameStore } from "@/store/useGameStore";
import type { ExpeditionPlan, GameOverlay, SupplySelection } from "@/types/game";

const phaseMeta: Record<Exclude<GameOverlay, null>, string> = {
  diary: "日记总结",
  supply: "物资分配",
  expedition: "外出探索",
  event: "当日事件",
  game_over: "结局",
};

export default function Home() {
  const {
    screen,
    game,
    startNewGame,
    showCover,
    openOverlay,
    closeOverlay,
    selectCharacter,
    toggleDebug,
    goToSupply,
    confirmSupply,
    setExpeditionPreparation,
    skipExpedition,
    confirmExpedition,
    resolveEvent,
    loadFromSave,
    restart,
  } = useGameStore();
  const [llmMode, setLlmMode] = useState<"disabled" | "enabled">("disabled");
  const [supplySelection, setSupplySelection] = useState<SupplySelection>({});
  const [expeditionDecision, setExpeditionDecision] = useState<boolean | null>(null);
  const [expeditionPlan, setExpeditionPlan] = useState<ExpeditionPlan>({
    enabled: true,
    characterId: null,
    itemIds: [],
  });

  const homeCharacters = useMemo(() => getHomeCharacters(game), [game]);
  const visibleCharacters = useMemo(
    () => game.characters.filter((character) => character.state === "home" || character.state === "mad"),
    [game.characters],
  );
  const awayCharacters = useMemo(() => game.characters.filter((character) => character.state === "away"), [game.characters]);
  const inventoryItems = [...game.inventory.fixedItems, ...game.inventory.randomItems];
  const selectedCharacter = visibleCharacters.find((character) => character.id === game.ui.selectedCharacterId) ?? null;
  const snapshot = useMemo(() => buildDebugSnapshot(game), [game]);

  useEffect(() => {
    const next: SupplySelection = {};
    homeCharacters.forEach((character) => {
      next[character.id] = { food: false, water: false, medkit: false };
    });
    setSupplySelection(next);
  }, [game.day, game.phase, homeCharacters]);

  useEffect(() => {
    setExpeditionDecision(null);
    setExpeditionPlan({
      enabled: true,
      characterId: null,
      itemIds: [],
    });
  }, [game.day, game.phase, game.expeditionPrepared]);

  const eventCopy = game.ui.eventEnhanced
    ? {
        title: game.ui.eventEnhanced.title,
        description: game.ui.eventEnhanced.description,
        choices: game.currentEvent?.choices.map((choice, index) => ({
          ...choice,
          label: game.ui.eventEnhanced?.choices[index]?.label ?? choice.label,
          result: game.ui.eventEnhanced?.choices[index]?.result ?? choice.result,
        })),
      }
    : game.currentEvent;

  if (screen === "cover") {
    return (
      <div className="min-h-screen px-4 py-5 sm:px-6 lg:px-8">
        <div className="relative mx-auto flex min-h-[calc(100vh-2.5rem)] max-w-7xl overflow-hidden rounded-[40px] border border-cyan-200/10 bg-[#040912] shadow-[0_30px_120px_rgba(0,0,0,0.45)]">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(72,229,255,0.18),transparent_28%),linear-gradient(180deg,rgba(2,12,20,0.72),rgba(2,8,14,0.96))]" />
          <div className="absolute inset-x-[12%] bottom-0 top-[28%] rounded-t-[46px] border border-cyan-200/10 bg-[linear-gradient(180deg,rgba(10,27,41,0.9),rgba(4,11,19,0.95))] shadow-[0_0_80px_rgba(0,180,255,0.08)]" />
          <div className="absolute inset-x-[18%] top-[18%] h-32 rounded-[999px] bg-cyan-300/10 blur-3xl" />
          <div className="relative z-10 grid w-full gap-10 px-8 py-10 lg:grid-cols-[1.15fr_0.85fr] lg:px-14 lg:py-14">
            <div className="flex flex-col justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.42em] text-cyan-200/65">2077 / 海景第一高中 / 深海值班系统</p>
                <h1 className="mt-6 max-w-3xl font-display text-5xl leading-tight text-white sm:text-6xl">60s like</h1>
                <p className="mt-5 max-w-2xl text-base leading-8 text-zinc-200/80">
                  海平面上涨以后，学校完整地坐进了海底。教育局仍然要求按时上课，广播仍然要求按时早操，而你要决定谁今天还能活着参加晚自习。
                </p>
                <div className="mt-8 flex flex-wrap gap-3 text-sm">
                  <span className="rounded-full border border-cyan-300/20 bg-cyan-300/10 px-4 py-2 text-cyan-50">封面先行</span>
                  <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-zinc-200">单主场景</span>
                  <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-zinc-200">覆盖层流程</span>
                </div>
              </div>

              <div className="mt-10 rounded-[28px] border border-white/10 bg-black/25 p-5">
                <p className="text-xs uppercase tracking-[0.34em] text-zinc-500">LLM 模式</p>
                <div className="mt-3 flex gap-2">
                  {["disabled", "enabled"].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setLlmMode(mode as "disabled" | "enabled")}
                      className={cn(
                        "rounded-full px-4 py-2 text-sm transition",
                        llmMode === mode ? "bg-cyan-200 text-slate-950" : "bg-white/5 text-zinc-300 hover:bg-white/10",
                      )}
                    >
                      {mode === "enabled" ? "开启" : "关闭"}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center">
              <div className="w-full rounded-[32px] border border-white/10 bg-zinc-950/55 p-6 backdrop-blur-xl">
                <p className="text-xs uppercase tracking-[0.34em] text-zinc-500">主菜单</p>
                <div className="mt-6 grid gap-3">
                  <button
                    type="button"
                    onClick={() => startNewGame(llmMode)}
                    className="flex items-center justify-between rounded-[24px] border border-cyan-300/25 bg-cyan-300/12 px-5 py-4 text-left text-white transition hover:-translate-y-0.5 hover:bg-cyan-300/18"
                  >
                    <span>开始游戏</span>
                    <Play className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={loadFromSave}
                    className="flex items-center justify-between rounded-[24px] border border-white/10 bg-white/5 px-5 py-4 text-left text-zinc-200 transition hover:bg-white/10"
                  >
                    <span>读取存档</span>
                    <Save className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    className="flex items-center justify-between rounded-[24px] border border-white/10 bg-white/5 px-5 py-4 text-left text-zinc-200 transition hover:bg-white/10"
                  >
                    <span>设置（开发中）</span>
                    <Settings2 className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={restart}
                    className="flex items-center justify-between rounded-[24px] border border-white/10 bg-white/5 px-5 py-4 text-left text-zinc-200 transition hover:bg-white/10"
                  >
                    <span>清空并重置</span>
                    <RotateCcw className="h-5 w-5" />
                  </button>
                </div>
                <p className="mt-5 text-sm leading-7 text-zinc-400">当前版本先重建“封面 + 主场景 + 覆盖层”结构，方便后续接背景图、角色立绘和状态交互。</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen px-4 py-5 sm:px-6 lg:px-8">
      <div className="relative mx-auto min-h-[calc(100vh-2.5rem)] max-w-7xl overflow-hidden rounded-[40px] border border-cyan-200/10 bg-[#040912] shadow-[0_30px_120px_rgba(0,0,0,0.45)]">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(72,229,255,0.14),transparent_24%),linear-gradient(180deg,rgba(3,13,20,0.82),rgba(2,8,14,0.98))]" />
        <div className="absolute inset-x-[12%] bottom-[-8%] top-[24%] rounded-t-[44px] border border-cyan-200/10 bg-[linear-gradient(180deg,rgba(8,28,42,0.95),rgba(4,10,18,0.98))]" />
        <div className="absolute left-[16%] right-[16%] top-[28%] h-px bg-cyan-200/10" />
        <div className="absolute left-[20%] right-[20%] top-[42%] h-px bg-cyan-200/10" />
        <div className="absolute left-[24%] right-[24%] top-[56%] h-px bg-cyan-200/10" />
        <div className="absolute inset-x-[18%] top-[16%] h-36 rounded-[999px] bg-cyan-300/10 blur-3xl" />

        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 p-6">
          <div className="rounded-[28px] border border-white/10 bg-black/22 px-5 py-4 backdrop-blur-xl">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.38em] text-cyan-200/65">主场景 / 深海教学楼</p>
                <h2 className="mt-2 font-display text-3xl text-white">海景第一高中深海值班台</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <HudPill icon={Soup} label="Food" value={`${game.resources.food} 罐`} />
                <HudPill icon={Waves} label="Water" value={`${game.resources.water} 瓶`} />
                <HudPill icon={HeartPulse} label="医疗箱" value={game.resources.medkit ? "可用" : "已用"} />
                <HudPill icon={Compass} label="探索" value={game.expedition?.active ? `Day ${game.expedition.returnDay} 归来` : game.expeditionPrepared ? "已准备" : "未准备"} />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {Object.entries(phaseMeta).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => openOverlay(key as Exclude<GameOverlay, null>)}
                    className={cn(
                      "rounded-full border px-4 py-2 text-sm transition",
                      game.phase === key
                        ? "border-cyan-200/35 bg-cyan-300/14 text-white"
                        : "border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={toggleDebug}
                  className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-zinc-200 transition hover:bg-white/10"
                >
                  <span className="inline-flex items-center gap-2">
                    <Bug className="h-4 w-4" />
                    调试
                  </span>
                </button>
                <button
                  type="button"
                  onClick={showCover}
                  className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-zinc-200 transition hover:bg-white/10"
                >
                  返回封面
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-0 z-10 px-6 pb-6">
          {awayCharacters.length > 0 ? (
            <div className="mb-4 flex flex-wrap gap-2">
              {awayCharacters.map((character) => (
                <span key={character.id} className="rounded-full border border-cyan-300/20 bg-cyan-300/10 px-4 py-2 text-sm text-cyan-50">
                  {character.name} 外出中
                </span>
              ))}
            </div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {visibleCharacters.map((character) => (
              <button
                key={character.id}
                type="button"
                onClick={() => selectCharacter(character.id)}
                className={cn(
                  "rounded-[26px] border bg-zinc-950/55 p-4 text-left backdrop-blur-xl transition hover:-translate-y-1",
                  game.ui.selectedCharacterId === character.id ? "border-cyan-200/35 shadow-[0_0_40px_rgba(64,208,255,0.12)]" : "border-white/10",
                  character.state === "mad" && "animate-pulse border-rose-300/30",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-2xl text-white">{character.name}</p>
                    <p className="text-sm text-cyan-100/65">{character.title}</p>
                  </div>
                  <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-zinc-300">
                    {character.state === "mad" ? "疯狂" : "在场"}
                  </span>
                </div>
                <p className="mt-3 text-sm leading-7 text-zinc-200/75">{character.quote}</p>
                <p className="mt-3 text-sm text-zinc-100">{getCharacterConditionText(character)}</p>
              </button>
            ))}
          </div>
        </div>

        {selectedCharacter ? (
          <div className="absolute right-6 top-40 z-20 w-[320px] rounded-[28px] border border-white/10 bg-zinc-950/80 p-5 backdrop-blur-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.34em] text-cyan-200/60">角色状态</p>
                <h3 className="mt-2 font-display text-2xl text-white">{selectedCharacter.name}</h3>
              </div>
              <button type="button" onClick={() => selectCharacter(null)} className="rounded-full border border-white/10 p-2 text-zinc-300 transition hover:bg-white/10">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm text-zinc-200">
              <StatusLine label="身份" value={selectedCharacter.title} />
              <StatusLine label="能力" value={selectedCharacter.ability} />
              <StatusLine label="健康" value={`${selectedCharacter.health} / 6`} />
              <StatusLine label="饥饿" value={`${selectedCharacter.hunger} / 6`} />
              <StatusLine label="口渴" value={`${selectedCharacter.thirst} / 6`} />
              <StatusLine label="疾病" value={`${selectedCharacter.sick} / 6`} />
              <StatusLine label="心态" value={`${selectedCharacter.mood} / 3 · ${getMoodText(selectedCharacter.mood)}`} />
            </div>
          </div>
        ) : null}

        <div className="absolute left-6 bottom-6 z-20 flex flex-wrap gap-2">
          {game.pets.map((pet) => (
            <div key={pet.id} className="rounded-full border border-white/10 bg-black/35 px-4 py-2 text-sm text-zinc-200">
              {pet.name} {pet.adopted ? "已领养" : `${pet.progress}%`}
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => openOverlay("diary")}
          disabled={game.phase === "event" || game.phase === "game_over"}
          className={cn(
            "absolute bottom-6 right-6 z-30 rounded-full border px-5 py-3 text-sm text-white shadow-[0_12px_40px_rgba(0,0,0,0.28)] transition",
            game.ui.hasUnreadDiary ? "animate-pulse border-cyan-200/40 bg-cyan-300/18" : "border-white/10 bg-black/35 hover:bg-white/10",
            (game.phase === "event" || game.phase === "game_over") && "cursor-not-allowed opacity-45",
          )}
        >
          <span className="inline-flex items-center gap-2">
            <BookOpenText className="h-4 w-4" />
            日记
          </span>
        </button>

        {game.ui.debugOpen ? (
          <div className="absolute left-6 top-40 z-20 w-[360px] rounded-[28px] border border-white/10 bg-zinc-950/80 p-5 backdrop-blur-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.34em] text-cyan-200/60">Debug</p>
                <h3 className="mt-2 font-display text-2xl text-white">运行时状态</h3>
              </div>
              <button type="button" onClick={toggleDebug} className="rounded-full border border-white/10 p-2 text-zinc-300 transition hover:bg-white/10">
                <X className="h-4 w-4" />
              </button>
            </div>
            <pre className="mt-4 max-h-[360px] overflow-auto rounded-2xl bg-black/30 p-4 text-xs leading-6 text-zinc-200">{JSON.stringify(snapshot, null, 2)}</pre>
          </div>
        ) : null}

        {game.ui.activeOverlay ? (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
            <div className="w-full max-w-4xl rounded-[32px] border border-white/10 bg-[#07111c]/96 p-6 shadow-[0_30px_120px_rgba(0,0,0,0.45)]">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.34em] text-cyan-200/60">
                    {phaseMeta[game.ui.activeOverlay as Exclude<GameOverlay, null>] ?? "覆盖层"}
                  </p>
                  <h3 className="mt-2 font-display text-3xl text-white">{getOverlayTitle(game.ui.activeOverlay, game.phase, game)}</h3>
                </div>
                {game.ui.activeOverlay !== "game_over" ? (
                  <button type="button" onClick={closeOverlay} className="rounded-full border border-white/10 p-2 text-zinc-300 transition hover:bg-white/10">
                    <X className="h-5 w-5" />
                  </button>
                ) : null}
              </div>

              <div className="mt-6">
                {game.ui.activeOverlay === "diary" ? (
                  <div className="flex min-h-[520px] flex-col">
                    <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
                      <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
                        <p className="text-lg leading-8 text-zinc-100">{game.ui.diaryEnhanced ?? game.report.summary}</p>
                      </div>
                      <div className="space-y-3">
                        {game.report.highlights.map((item) => (
                          <div key={item} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-zinc-200">
                            {item}
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="mt-auto flex items-center justify-between border-t border-white/10 pt-6">
                      <div className="text-sm text-zinc-400">
                        <span className="uppercase tracking-[0.28em] text-zinc-500">Page 01</span>
                        <p className="mt-2">阅读完本日总结后，在这里继续翻到下一阶段。</p>
                      </div>
                      <button
                        type="button"
                        onClick={goToSupply}
                        className="rounded-full border border-cyan-200/40 bg-cyan-300/15 px-6 py-3 text-sm text-white transition hover:-translate-y-0.5 hover:bg-cyan-300/20"
                      >
                        下一页
                      </button>
                    </div>
                  </div>
                ) : null}

                {game.ui.activeOverlay === "supply" ? (
                  <div>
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
                              const disabled = option.key === "medkit" && (!game.resources.medkit || character.state === "mad");
                              return (
                                <button
                                  key={option.key}
                                  type="button"
                                  disabled={disabled}
                                  onClick={() =>
                                    setSupplySelection((prev) => ({
                                      ...prev,
                                      [character.id]: {
                                        ...prev[character.id],
                                        [option.key]: !prev[character.id]?.[option.key as "food" | "water" | "medkit"],
                                      },
                                    }))
                                  }
                                  className={cn(
                                    "rounded-full px-4 py-2 text-sm transition",
                                    supplySelection[character.id]?.[option.key as "food" | "water" | "medkit"]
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
                        onClick={() => confirmSupply(supplySelection)}
                        className="rounded-full border border-cyan-200/40 bg-cyan-300/15 px-5 py-3 text-sm text-white transition hover:-translate-y-0.5 hover:bg-cyan-300/20"
                      >
                        确认分配
                      </button>
                    </div>
                  </div>
                ) : null}

                {game.ui.activeOverlay === "expedition" ? (
                  <div className="space-y-6">
                    {!game.expeditionPrepared ? (
                      <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
                        <p className="text-lg leading-8 text-zinc-100">今天是否为明天的外出探索做准备？</p>
                        <p className="mt-3 text-sm leading-7 text-zinc-300">未准备时，今天只能决定“是”或“否”；不能直接把人派出去。</p>
                        <div className="mt-6 flex flex-wrap gap-3">
                          <button
                            type="button"
                            onClick={() => setExpeditionPreparation(true)}
                            className="rounded-full border border-cyan-200/40 bg-cyan-300/15 px-5 py-3 text-sm text-white transition hover:-translate-y-0.5 hover:bg-cyan-300/20"
                          >
                            是
                          </button>
                          <button
                            type="button"
                            onClick={() => setExpeditionPreparation(false)}
                            className="rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm text-zinc-200 transition hover:bg-white/10"
                          >
                            否
                          </button>
                        </div>
                      </div>
                    ) : null}

                    {game.expeditionPrepared ? (
                      <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
                        <p className="text-lg leading-8 text-zinc-100">昨天已经准备完毕，今天是否外出探索？</p>
                        <div className="mt-5 flex flex-wrap gap-3">
                          <button
                            type="button"
                            onClick={() => setExpeditionDecision(true)}
                            className={cn(
                              "rounded-full border px-5 py-3 text-sm transition",
                              expeditionDecision ? "border-cyan-200/40 bg-cyan-300/15 text-white" : "border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10",
                            )}
                          >
                            是
                          </button>
                          <button
                            type="button"
                            onClick={skipExpedition}
                            className="rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm text-zinc-200 transition hover:bg-white/10"
                          >
                            否
                          </button>
                        </div>
                      </div>
                    ) : null}

                    {game.expeditionPrepared && expeditionDecision ? (
                      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
                        <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
                          <p className="text-sm uppercase tracking-[0.28em] text-zinc-500">选择探索者</p>
                          <div className="mt-4 grid gap-3">
                            {game.characters
                              .filter((character) => character.state === "home")
                              .map((character) => (
                                <button
                                  key={character.id}
                                  type="button"
                                  onClick={() => setExpeditionPlan((prev) => ({ ...prev, characterId: character.id }))}
                                  className={cn(
                                    "rounded-[20px] border px-4 py-4 text-left transition",
                                    expeditionPlan.characterId === character.id
                                      ? "border-cyan-200/40 bg-cyan-300/12 text-white"
                                      : "border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10",
                                  )}
                                >
                                  <p className="font-display text-2xl">{character.name}</p>
                                  <p className="mt-1 text-sm text-zinc-300">{character.ability}</p>
                                </button>
                              ))}
                          </div>
                        </div>
                        <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
                          <p className="text-sm uppercase tracking-[0.28em] text-zinc-500">携带道具</p>
                          <div className="mt-4 flex flex-wrap gap-2">
                            {inventoryItems.map((item) => (
                              <button
                                key={item}
                                type="button"
                                onClick={() =>
                                  setExpeditionPlan((prev) => ({
                                    ...prev,
                                    itemIds: prev.itemIds.includes(item)
                                      ? prev.itemIds.filter((entry) => entry !== item)
                                      : [...prev.itemIds, item].slice(-2),
                                  }))
                                }
                                className={cn(
                                  "rounded-full px-4 py-2 text-sm transition",
                                  expeditionPlan.itemIds.includes(item) ? "bg-cyan-200 text-slate-950" : "bg-white/5 text-zinc-300 hover:bg-white/10",
                                )}
                              >
                                {item}
                              </button>
                            ))}
                          </div>
                          <div className="mt-6">
                            <button
                              type="button"
                              disabled={!expeditionPlan.characterId}
                              onClick={() => confirmExpedition(expeditionPlan)}
                              className={cn(
                                "rounded-full border px-5 py-3 text-sm transition",
                                expeditionPlan.characterId
                                  ? "border-cyan-200/40 bg-cyan-300/15 text-white hover:-translate-y-0.5 hover:bg-cyan-300/20"
                                  : "cursor-not-allowed border-white/10 bg-white/5 text-zinc-500",
                              )}
                            >
                              确认出发
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {game.ui.activeOverlay === "event" && eventCopy ? (
                  <div className="space-y-5">
                    <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
                      <p className="text-sm uppercase tracking-[0.28em] text-zinc-500">{game.currentEvent?.category ?? "事件"}</p>
                      <p className="mt-3 text-lg leading-8 text-zinc-100">{eventCopy.description}</p>
                    </div>

                    {game.currentEvent?.interactionType === "YES_NO" ? (
                      <div className="grid gap-4 md:grid-cols-2">
                        {[eventCopy.choices[0], eventCopy.choices[1]].filter(Boolean).map((choice, index) => (
                          <button
                            key={choice.id}
                            type="button"
                            disabled={Boolean(choice.disabledReason)}
                            onClick={() => resolveEvent(choice.id)}
                            className={cn(
                              "rounded-[24px] border px-5 py-4 text-left transition",
                              choice.disabledReason
                                ? "cursor-not-allowed border-white/10 bg-white/5 text-zinc-500"
                                : "border-cyan-300/20 bg-cyan-300/8 hover:-translate-y-1 hover:border-cyan-200/40 hover:bg-cyan-300/14",
                            )}
                          >
                            <p className="text-[11px] uppercase tracking-[0.35em] text-cyan-200/60">{index === 0 ? "是" : "否"}</p>
                            <p className="mt-2 text-lg text-zinc-50">{choice.result}</p>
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
                            onClick={() => resolveEvent(choice.id)}
                            className={cn(
                              "rounded-[24px] border px-5 py-4 text-left transition",
                              choice.disabledReason
                                ? "cursor-not-allowed border-white/10 bg-white/5 text-zinc-500"
                                : "border-cyan-300/20 bg-cyan-300/8 hover:-translate-y-1 hover:border-cyan-200/40 hover:bg-cyan-300/14",
                            )}
                          >
                            <p className="text-lg text-zinc-50">{choice.label}</p>
                            <p className="mt-2 text-sm text-zinc-300">{choice.result}</p>
                            {choice.disabledReason ? <p className="mt-2 text-xs text-rose-200/80">{choice.disabledReason}</p> : null}
                          </button>
                        ))}
                      </div>
                    ) : null}

                    {game.currentEvent?.interactionType === "NONE" ? (
                      <button
                        type="button"
                        onClick={() => resolveEvent(eventCopy.choices[0].id)}
                        className="rounded-full border border-cyan-200/40 bg-cyan-300/15 px-5 py-3 text-sm text-white transition hover:-translate-y-0.5 hover:bg-cyan-300/20"
                      >
                        继续
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {game.ui.activeOverlay === "game_over" ? (
                  <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
                    <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
                      <p className="text-lg leading-8 text-zinc-100">{game.report.summary}</p>
                      <p className="mt-4 text-sm text-zinc-400">
                        坚持到 Day {game.report.day}。幸存人数：{game.characters.filter((character) => character.state !== "dead").length}
                      </p>
                    </div>
                    <div className="space-y-3">
                      {game.report.highlights.map((item) => (
                        <div key={item} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-zinc-200">
                          {item}
                        </div>
                      ))}
                    </div>
                    <div className="lg:col-span-2 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => startNewGame(llmMode)}
                        className="rounded-full border border-cyan-200/40 bg-cyan-300/15 px-5 py-3 text-sm text-white transition hover:-translate-y-0.5 hover:bg-cyan-300/20"
                      >
                        再来一局
                      </button>
                      <button
                        type="button"
                        onClick={showCover}
                        className="rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm text-zinc-200 transition hover:bg-white/10"
                      >
                        返回封面
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function HudPill({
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

function StatusLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
      <span className="text-zinc-400">{label}</span>
      <span className="text-right text-zinc-100">{value}</span>
    </div>
  );
}

function getOverlayTitle(activeOverlay: GameOverlay, phase: string, game: { report: { title: string }; currentEvent: { title: string } | null; currentEnding: string | null }) {
  if (activeOverlay === "diary") return game.report.title;
  if (activeOverlay === "event") return game.currentEvent?.title ?? "事件";
  if (activeOverlay === "game_over") return game.currentEnding ?? "广播结束";
  if (activeOverlay === "supply") return "今天谁还能继续扛";
  if (activeOverlay === "expedition") return phase === "expedition" ? "外出状态锁" : "探索";
  return "覆盖层";
}

import { useEffect, useMemo, useState } from "react";
import {
  BookOpenText,
  Bug,
  Compass,
  HeartPulse,
  Play,
  RotateCcw,
  Save,
  Settings2,
  Soup,
  Waves,
  X,
} from "lucide-react";
import { ArtImage } from "@/components/ArtImage";
import { buildDebugSnapshot, getCharacterConditionText, getHomeCharacters, getMoodText } from "@/lib/gameEngine";
import { cn } from "@/lib/utils";
import { useGameStore } from "@/store/useGameStore";
import type { LoadingReason } from "@/types/game";
import type { CharacterState, ExpeditionPlan, GameOverlay, SupplySelection } from "@/types/game";

const phaseMeta: Record<Exclude<GameOverlay, null>, string> = {
  diary: "日记总结",
  supply: "物资分配",
  expedition: "外出探索",
  event: "当日事件",
  game_over: "结局",
  bag: "书包",
};

const TITLE_ASSET_ID = "title_main";
const MAIN_BACKGROUND_ASSET_ID = "bg_classroom_interior";

const characterArtMap: Record<string, string> = {
  laoma: "char_laoma_default",
  meili: "char_liuli_default",
  tiezhu: "char_wangtz_default",
  xiaoyu: "char_zhaoxy_default",
};

export default function Home() {
  const {
    screen,
    loadingReason,
    loadingError,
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
    submitFreeText,
    confirmFreeTextJudgement,
    loadFromSave,
    restart,
    retryLoading,
  } =
    useGameStore();
  const [supplySelection, setSupplySelection] = useState<SupplySelection>({});
  const [expeditionDecision, setExpeditionDecision] = useState<boolean | null>(null);
  const [freeTextInput, setFreeTextInput] = useState("");
  const [submittedFreeText, setSubmittedFreeText] = useState("");
  const [expeditionPlan, setExpeditionPlan] = useState<ExpeditionPlan>({
    enabled: true,
    characterId: null,
    itemIds: [],
  });

  const homeCharacters = useMemo(() => getHomeCharacters(game), [game]);
  const visibleCharacters = useMemo(
    () => game.characters.filter((character) => character.state !== "dead"),
    [game.characters],
  );
  const inventoryItems = useMemo(() => game.inventory.items.filter((item) => item.owned).map((item) => item.name), [game.inventory.items]);
  const ownedBagItems = useMemo(() => game.inventory.items.filter((item) => item.owned), [game.inventory.items]);
  const missingBagItems = useMemo(() => game.inventory.items.filter((item) => !item.owned), [game.inventory.items]);
  const selectedCharacter = visibleCharacters.find((character) => character.id === game.ui.selectedCharacterId) ?? null;
  const snapshot = useMemo(() => buildDebugSnapshot(game), [game]);
  const dayEventDebugLabel = useMemo(() => {
    if (game.dayEventDebug.status === "success") return `事件：LLM · ${game.dayEventDebug.interactionType ?? "未知类型"}`;
    if (game.dayEventDebug.status === "failed") return `事件：错误 · ${game.dayEventDebug.reason ?? "未知原因"}`;
    return "事件：等待生成";
  }, [game.dayEventDebug]);
  const gameOverAssetId = useMemo(() => getEndingAssetId(game.currentEnding), [game.currentEnding]);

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

  useEffect(() => {
    setFreeTextInput("");
    setSubmittedFreeText("");
  }, [game.day, game.currentEvent?.id]);

  const eventCopy = game.currentEvent;

  if (screen === "cover") {
    return (
      <div className="min-h-screen px-4 py-5 sm:px-6 lg:px-8">
        <div className="relative mx-auto flex min-h-[calc(100vh-2.5rem)] max-w-7xl overflow-hidden rounded-[40px] border border-cyan-200/10 bg-[#040912] shadow-[0_30px_120px_rgba(0,0,0,0.45)]">
          <ArtImage
            assetId={TITLE_ASSET_ID}
            alt="标题页主视觉"
            loading="eager"
            className="absolute inset-0"
            imgClassName="object-cover brightness-[0.9] contrast-110 saturate-110"
            fallback={<SceneArtFallback label="标题页主视觉待放入" />}
          />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(2,8,14,0.08),rgba(2,8,14,0.38)_45%,rgba(2,8,14,0.64)),radial-gradient(circle_at_top,rgba(72,229,255,0.16),transparent_34%)]" />
          <div className="relative z-10 grid w-full gap-10 px-8 py-10 lg:grid-cols-[1.15fr_0.85fr] lg:px-14 lg:py-14">
            <div className="flex flex-col justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.42em] text-cyan-200/65">2077 / 海景第一高中 / 深海值班系统</p>
                <h1 className="mt-6 max-w-4xl font-display text-4xl leading-tight text-white sm:text-5xl">
                  海平面上升一万米，但是学校没说放假
                </h1>
                <p className="mt-5 max-w-2xl text-base leading-8 text-zinc-200/80">
                  海平面上涨以后，学校完整地坐进了海底。教育局仍然要求按时上课，广播仍然要求按时早操，而你要决定谁今天还能活着参加晚自习。
                </p>
              </div>
            </div>

            <div className="flex items-center">
              <div className="w-full rounded-[32px] border border-white/10 bg-zinc-950/38 p-6 backdrop-blur-xl">
                <p className="text-xs uppercase tracking-[0.34em] text-zinc-500">主菜单</p>
                <div className="mt-6 grid gap-3">
                  <button
                    type="button"
                    onClick={startNewGame}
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

  if (screen === "loading") {
    return <LoadingScreen loadingReason={loadingReason} loadingError={loadingError} onRetry={retryLoading} onExit={showCover} />;
  }

  return (
    <div className="min-h-screen px-4 py-5 sm:px-6 lg:px-8">
      <div className="relative mx-auto min-h-[calc(100vh-2.5rem)] max-w-7xl overflow-hidden rounded-[40px] border border-cyan-200/10 bg-[#040912] shadow-[0_30px_120px_rgba(0,0,0,0.45)]">
        <ArtImage
          assetId={MAIN_BACKGROUND_ASSET_ID}
          alt="深海教室背景"
          className="absolute inset-0"
          imgClassName="object-cover brightness-[1.05] contrast-110 saturate-110 scale-[1.02]"
          fallback={<SceneArtFallback label="主场景背景待放入" />}
        />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(3,13,20,0.14),rgba(2,8,14,0.36)_32%,rgba(2,8,14,0.64)),radial-gradient(circle_at_top,rgba(72,229,255,0.16),transparent_30%)]" />

        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 p-6">
          <div className="rounded-[28px] border border-white/10 bg-black/14 px-5 py-4 backdrop-blur-xl">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.38em] text-cyan-200/65">主场景 / 深海教学楼</p>
                <h2 className="mt-2 font-display text-3xl text-white">海平面上升一万米，但是学校没说放假</h2>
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
                  <div
                    key={key}
                    className={cn(
                      "rounded-full border px-4 py-2 text-sm",
                      game.phase === key ? "border-cyan-200/35 bg-cyan-300/14 text-white" : "border-white/10 bg-white/5 text-zinc-400",
                    )}
                  >
                    {label}
                  </div>
                ))}
              </div>
              <div className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-zinc-200">
                {game.loadoutStatus === "ready" ? "本局物资已浮出水面" : null}
                {game.loadoutStatus === "failed" ? "本局物资由备份清单接管" : null}
              </div>
              <div
                title={game.dayEventDebug.detail ?? undefined}
                className={cn(
                  "rounded-full border px-4 py-2 text-sm",
                  game.dayEventDebug.status === "failed"
                    ? "border-amber-300/25 bg-amber-300/10 text-amber-100"
                    : game.dayEventDebug.status === "success"
                      ? "border-emerald-300/20 bg-emerald-300/10 text-emerald-100"
                      : "border-white/10 bg-white/5 text-zinc-200",
                )}
              >
                {dayEventDebugLabel}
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
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {visibleCharacters.map((character) => (
              <button
                key={character.id}
                type="button"
                onClick={() => selectCharacter(character.id)}
                className={cn(
                  "group rounded-[28px] border bg-zinc-950/34 p-4 text-left backdrop-blur-xl transition hover:-translate-y-1",
                  game.ui.selectedCharacterId === character.id ? "border-cyan-200/35 shadow-[0_0_40px_rgba(64,208,255,0.12)]" : "border-white/10",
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

        {selectedCharacter ? (
          <div className="absolute right-6 top-40 z-20 w-[340px] rounded-[28px] border border-white/10 bg-zinc-950/60 p-5 backdrop-blur-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.34em] text-cyan-200/60">角色状态</p>
                <h3 className="mt-2 font-display text-2xl text-white">{selectedCharacter.name}</h3>
              </div>
              <button type="button" onClick={() => selectCharacter(null)} className="rounded-full border border-white/10 p-2 text-zinc-300 transition hover:bg-white/10">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 overflow-hidden rounded-[24px] border border-white/10 bg-[linear-gradient(180deg,rgba(10,27,41,0.6),rgba(4,11,19,0.9))]">
              <ArtImage
                assetId={getCharacterAssetId(selectedCharacter.id)}
                alt={`${selectedCharacter.name} 完整立绘`}
                className="h-[360px] w-full"
                imgClassName={cn("object-contain object-top px-4 pt-4", selectedCharacter.state === "away" && "grayscale")}
                fallback={<CharacterArtFallback label={`${selectedCharacter.name} 立绘待放入`} />}
              />
            </div>
            <div className="mt-4 space-y-3 text-sm text-zinc-200">
              <StatusLine label="身份" value={selectedCharacter.title} />
              <StatusLine label="能力" value={selectedCharacter.ability} />
              <StatusLine label="状态" value={getCharacterStateLabel(selectedCharacter)} />
              <StatusLine label="健康" value={`${selectedCharacter.health} / 6`} />
              <StatusLine label="饥饿" value={`${selectedCharacter.hunger} / 6`} />
              <StatusLine label="口渴" value={`${selectedCharacter.thirst} / 6`} />
              <StatusLine label="疾病" value={`${selectedCharacter.sick} / 6`} />
              <StatusLine label="心态" value={`${selectedCharacter.mood} / 3 · ${getMoodText(selectedCharacter.mood)}`} />
            </div>
          </div>
        ) : null}

        <div className="absolute left-6 bottom-6 z-20 flex flex-wrap items-end gap-3">
          <button
            type="button"
            onClick={() => openOverlay("bag")}
            className="rounded-full border border-white/10 bg-black/35 px-5 py-3 text-sm text-white transition hover:bg-white/10"
          >
            书包
          </button>
          <div className="flex flex-wrap gap-2">
            {game.pets.map((pet) => (
              <div key={pet.id} className="rounded-full border border-white/10 bg-black/35 px-4 py-2 text-sm text-zinc-200">
                {pet.name} {pet.adopted ? "已领养" : `${pet.progress}%`}
              </div>
            ))}
          </div>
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
          <div
            className={cn(
              "absolute inset-0 z-40 flex bg-slate-950/45 backdrop-blur-sm",
              game.ui.activeOverlay === "game_over" ? "items-stretch justify-stretch p-0" : "items-center justify-center p-4",
            )}
          >
            <div
              className={cn(
                "relative w-full border border-white/10 shadow-[0_30px_120px_rgba(0,0,0,0.45)]",
                game.ui.activeOverlay === "game_over"
                  ? "overflow-hidden rounded-none bg-[#07111c]"
                  : "max-w-4xl rounded-[32px] bg-[#07111c]/96 p-6",
              )}
            >
              {game.ui.activeOverlay === "game_over" ? (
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
                  game.ui.activeOverlay === "game_over" && "relative z-10 px-6 pt-6 sm:px-10 sm:pt-10",
                )}
              >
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

              <div className={cn("mt-6", game.ui.activeOverlay === "game_over" && "relative z-10 px-6 pb-10 sm:px-10 sm:pb-12")}>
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
                        进入物资分配
                      </button>
                    </div>
                  </div>
                ) : null}

                {game.ui.activeOverlay === "bag" ? (
                  <div className="grid gap-5 lg:grid-cols-2">
                    <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
                      <p className="text-sm uppercase tracking-[0.28em] text-zinc-500">已拥有</p>
                      <div className="mt-4 space-y-3">
                        {ownedBagItems.map((item) => (
                          <div key={item.id} className="rounded-2xl border border-cyan-200/15 bg-cyan-300/6 px-4 py-3">
                            <div className="flex items-center justify-between gap-3">
                              <p className="text-base text-zinc-50">{item.name}</p>
                              <span className="text-sm text-emerald-200">✓</span>
                            </div>
                            <p className="mt-2 text-sm text-zinc-300">{item.sourceLabel}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
                      <p className="text-sm uppercase tracking-[0.28em] text-zinc-500">未获得</p>
                      <div className="mt-4 space-y-3">
                        {missingBagItems.map((item) => (
                          <div key={item.id} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 opacity-70">
                            <div className="flex items-center justify-between gap-3">
                              <p className="text-base text-zinc-200">{item.name}</p>
                              <span className="text-sm text-zinc-500">✗</span>
                            </div>
                            <p className="mt-2 text-sm text-zinc-500">{item.sourceLabel}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="lg:col-span-2">
                      <button
                        type="button"
                        onClick={closeOverlay}
                        className="rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm text-zinc-200 transition hover:bg-white/10"
                      >
                        关闭书包
                      </button>
                    </div>
                  </div>
                ) : null}

                {game.ui.activeOverlay === "supply" ? (
                  <div>
                    <div className="mb-5 flex flex-wrap gap-3 rounded-[24px] border border-white/10 bg-black/25 p-4 text-sm text-zinc-200">
                      <span>Food：{game.resources.food} 罐</span>
                      <span>Water：{game.resources.water} 瓶</span>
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
                    {game.expedition?.active ? (
                      <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
                        <p className="text-lg leading-8 text-zinc-100">当前有角色在外探索中，预计 Day {game.expedition.returnDay} 返回。探索通道暂时关闭。</p>
                        <div className="mt-5">
                          <button
                            type="button"
                            onClick={skipExpedition}
                            className="rounded-full border border-cyan-200/40 bg-cyan-300/15 px-5 py-3 text-sm text-white transition hover:-translate-y-0.5 hover:bg-cyan-300/20"
                          >
                            跳过探索
                          </button>
                        </div>
                      </div>
                    ) : null}

                    {!game.expedition?.active && !game.expeditionPrepared ? (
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

                    {!game.expedition?.active && game.expeditionPrepared ? (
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

                    {!game.expedition?.active && game.expeditionPrepared && expeditionDecision ? (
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
                            onClick={() => resolveEvent(choice.id)}
                            className={cn(
                              "rounded-[24px] border px-5 py-4 text-left transition",
                              choice.disabledReason
                                ? "cursor-not-allowed border-white/10 bg-white/5 text-zinc-500"
                                : "border-cyan-300/20 bg-cyan-300/8 hover:-translate-y-1 hover:border-cyan-200/40 hover:bg-cyan-300/14",
                            )}
                          >
                            <p className="text-[11px] uppercase tracking-[0.35em] text-cyan-200/60">{index === 0 ? "是" : "否"}</p>
                            <p className="mt-2 text-base text-zinc-50">{choice.label}</p>
                            <p className="mt-2 text-sm leading-7 text-zinc-300">{choice.result}</p>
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
                                onClick={() => resolveEvent(choice.id)}
                                className={cn(
                                  "rounded-[20px] border px-4 py-4 text-left transition",
                                  choice.disabledReason
                                    ? "cursor-not-allowed border-white/10 bg-white/5 text-zinc-500"
                                    : "border-cyan-300/20 bg-cyan-300/8 hover:-translate-y-1 hover:border-cyan-200/40 hover:bg-cyan-300/14",
                                )}
                              >
                                <p className="text-base text-zinc-50">{choice.label}</p>
                                <p className="mt-2 text-sm text-zinc-300">{choice.result}</p>
                                {choice.disabledReason ? <p className="mt-2 text-xs text-rose-200/80">{choice.disabledReason}</p> : null}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="rounded-[24px] border border-white/10 bg-black/25 p-5">
                          <p className="text-center text-sm uppercase tracking-[0.3em] text-zinc-500">或者，写下你的方案</p>
                          <textarea
                            value={submittedFreeText || freeTextInput}
                            onChange={(event) => setFreeTextInput(event.target.value.slice(0, 50))}
                            readOnly={Boolean(submittedFreeText)}
                            placeholder="描述你的解决方法..."
                            className="mt-4 min-h-32 w-full rounded-[20px] border border-white/10 bg-white/5 px-4 py-3 text-sm leading-7 text-zinc-100 outline-none placeholder:text-zinc-500"
                          />
                          <div className="mt-3 flex items-center justify-between gap-3">
                            <span className="text-xs text-zinc-500">{(submittedFreeText || freeTextInput).length}/50</span>
                            <button
                              type="button"
                              disabled={Boolean(submittedFreeText) || freeTextInput.trim().length === 0}
                              onClick={async () => {
                                const text = freeTextInput.trim();
                                if (!text) return;
                                setSubmittedFreeText(text);
                                await submitFreeText(text);
                              }}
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
                                  onClick={() => confirmFreeTextJudgement(submittedFreeText || freeTextInput)}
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
                ) : null}

                {game.ui.activeOverlay === "event" && !eventCopy ? (
                  <div className="rounded-[24px] border border-white/10 bg-black/25 px-6 py-10 text-center text-zinc-200">
                    <p className="text-lg text-zinc-100">今天的动静还没真正靠近这层楼。</p>
                    <p className="mt-3 text-sm text-zinc-400">如果这里短暂空白，通常说明存档恢复后还没把当日内容重新接上。</p>
                  </div>
                ) : null}

                {game.ui.activeOverlay === "game_over" ? (
                  <div className="flex min-h-[calc(100vh-7rem)] items-end">
                    <div className="grid w-full gap-5 lg:grid-cols-[1.15fr_0.85fr]">
                      <div className="rounded-[28px] border border-white/10 bg-black/35 p-6 backdrop-blur-xl">
                        <p className="text-lg leading-8 text-zinc-100">{game.report.summary}</p>
                        <p className="mt-4 text-sm text-zinc-300">
                          坚持到 Day {game.report.day}。幸存人数：{game.characters.filter((character) => character.state !== "dead").length}
                        </p>
                      </div>
                      <div className="space-y-3 rounded-[28px] border border-white/10 bg-black/30 p-5 backdrop-blur-xl">
                        {game.report.highlights.map((item) => (
                          <div key={item} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-zinc-200">
                            {item}
                          </div>
                        ))}
                      </div>
                      <div className="lg:col-span-2 flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={startNewGame}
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

function getCharacterAssetId(characterId: string) {
  return characterArtMap[characterId] ?? "char_laoma_default";
}

function getCharacterStateLabel(character: CharacterState) {
  if (character.state === "away") return "外出探索中";
  if (character.state === "mad") return "疯狂";
  if (character.state === "dead") return "已死亡";
  return "在场";
}

function getEndingAssetId(currentEnding: string | null) {
  if (currentEnding === "《终于放假》") return "ending_vacation";
  if (currentEnding === "《高考取消》") return "ending_cancel_exam";
  if (currentEnding === "《宠物占领学校》") return "ending_pet_takeover";
  if (currentEnding === "全员死亡") return "ending_all_dead";
  return "ending_vacation";
}

function SceneArtFallback({ label }: { label: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_top,rgba(72,229,255,0.16),transparent_28%),linear-gradient(180deg,rgba(3,13,20,0.84),rgba(2,8,14,0.98))] px-8 text-center">
      <div>
        <p className="text-xs uppercase tracking-[0.34em] text-cyan-200/60">Art Placeholder</p>
        <p className="mt-3 text-base text-zinc-100">{label}</p>
      </div>
    </div>
  );
}

function CharacterArtFallback({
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

function LoadingScreen({
  loadingReason,
  loadingError,
  onRetry,
  onExit,
}: {
  loadingReason: LoadingReason | null;
  loadingError: { title: string; message: string; detail: string | null } | null;
  onRetry: () => void;
  onExit: () => void;
}) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const startedAt = Date.now();
    const intervalId = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 250);
    return () => window.clearInterval(intervalId);
  }, []);

  const copy = useMemo(() => {
    const variants =
      loadingReason === "free_text"
        ? ["你的方案正在被纳入考量", "广播系统已收到你的提案", "教学楼的秩序正在重新平衡"]
        : ["深海之下，暗流正在涌动", "水压稳定中，请稍候", "广播系统正在接收信号", "教学楼走廊传来微弱的回音", "海平面的另一端，有什么正在靠近"];
    return variants[Math.floor(Math.random() * variants.length)];
  }, [loadingReason]);
  const isSlowLoading = !loadingError && elapsedMs >= 30_000;
  const elapsedSeconds = (elapsedMs / 1000).toFixed(1);

  return (
    <div className="min-h-screen px-4 py-5 sm:px-6 lg:px-8">
      <div className="relative mx-auto flex min-h-[calc(100vh-2.5rem)] max-w-7xl items-center justify-center overflow-hidden rounded-[40px] border border-cyan-200/10 bg-[#040912] shadow-[0_30px_120px_rgba(0,0,0,0.45)]">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(72,229,255,0.16),transparent_26%),linear-gradient(180deg,rgba(3,13,20,0.88),rgba(2,8,14,0.98))]" />
        <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(rgba(255,255,255,0.18)_0.6px,transparent_0.6px)] [background-size:18px_18px]" />
        {[0, 1, 2, 3, 4].map((index) => (
          <span
            key={index}
            className="absolute rounded-full bg-cyan-100/10 blur-[1px] animate-[float_9s_ease-in-out_infinite]"
            style={{
              width: `${28 + index * 10}px`,
              height: `${28 + index * 10}px`,
              left: `${14 + index * 16}%`,
              top: `${26 + (index % 3) * 14}%`,
              animationDelay: `${index * 0.8}s`,
            }}
          />
        ))}
        <div className="relative z-10 w-[min(92vw,680px)] rounded-[32px] border border-cyan-200/10 bg-black/20 px-8 py-10 text-center backdrop-blur-xl">
          <p className="text-xs uppercase tracking-[0.42em] text-cyan-200/60">海景第一高中 / 今日回响</p>
          {!loadingError ? <p className="mt-6 font-display text-3xl leading-tight text-white sm:text-4xl">{copy}</p> : null}
          {isSlowLoading ? (
            <div className="mt-6 rounded-2xl border border-amber-200/15 bg-amber-100/5 p-4 text-left">
              <p className="text-sm text-amber-100/90">调试：本次初始化已等待 {elapsedSeconds}s，已超过 30s。</p>
              <p className="mt-2 text-sm leading-7 text-amber-50/75">
                当前会继续等待请求返回；如果最终失败，下面的错误详情会显示每次尝试的耗时、总耗时和 timeout 轨迹。
              </p>
            </div>
          ) : null}
          {loadingError ? (
            <div className="mt-6 text-left">
              <p className="font-display text-3xl leading-tight text-white sm:text-4xl">{loadingError.title}</p>
              <p className="mt-4 text-base leading-8 text-rose-100/90">{loadingError.message}</p>
              {loadingError.detail ? (
                <pre className="mt-4 overflow-x-auto rounded-2xl border border-rose-300/15 bg-rose-950/20 p-4 text-sm leading-7 text-rose-100/80">
                  {loadingError.detail}
                </pre>
              ) : null}
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onRetry}
                  className="rounded-full border border-cyan-200/40 bg-cyan-300/15 px-5 py-3 text-sm text-white transition hover:-translate-y-0.5 hover:bg-cyan-300/20"
                >
                  重试
                </button>
                <button
                  type="button"
                  onClick={onExit}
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
  );
}

function getOverlayTitle(activeOverlay: GameOverlay, phase: string, game: { report: { title: string }; currentEvent: { title: string } | null; currentEnding: string | null }) {
  if (activeOverlay === "diary") return game.report.title;
  if (activeOverlay === "event") return game.currentEvent?.title ?? "事件";
  if (activeOverlay === "game_over") return game.currentEnding ?? "广播结束";
  if (activeOverlay === "bag") return "本局书包";
  if (activeOverlay === "supply") return "今天谁还能继续扛";
  if (activeOverlay === "expedition") return phase === "expedition" ? "外出状态锁" : "探索";
  return "覆盖层";
}

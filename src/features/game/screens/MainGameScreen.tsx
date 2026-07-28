import { BookOpenText } from "lucide-react";
import { ArtImage } from "@/components/ArtImage";
import { cn } from "@/lib/utils";
import {
  SceneArtFallback,
} from "@/features/game/ui";
import { MainHud } from "@/features/game/components/MainHud";
import { CharacterRoster } from "@/features/game/components/CharacterRoster";
import { CharacterDetailPanel } from "@/features/game/components/CharacterDetailPanel";
import { SceneFooter } from "@/features/game/components/SceneFooter";
import { DebugPanel } from "@/features/game/components/DebugPanel";
import { OverlayShell } from "@/features/game/components/OverlayShell";
import { OverlayRouter } from "@/features/game/components/OverlayRouter";
import { useMainGameScene } from "@/features/game/hooks/useMainGameScene";

const MAIN_BACKGROUND_ASSET_ID = "bg_classroom_interior";

export function MainGameScreen() {
  const scene = useMainGameScene();

  return (
    <div className="min-h-screen px-2 py-5 sm:px-6 lg:px-8">
      <div className="relative mx-auto min-h-[calc(100vh-2.5rem)] max-w-7xl overflow-hidden rounded-[40px] border border-cyan-200/10 bg-[#040912] shadow-[0_30px_120px_rgba(0,0,0,0.45)]">
        <ArtImage
          assetId={MAIN_BACKGROUND_ASSET_ID}
          alt="深海教室背景"
          className="absolute inset-0"
          imgClassName="object-cover brightness-[1.05] contrast-110 saturate-110 scale-[1.02]"
          fallback={<SceneArtFallback label="主场景背景待放入" />}
        />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(3,13,20,0.14),rgba(2,8,14,0.36)_32%,rgba(2,8,14,0.64)),radial-gradient(circle_at_top,rgba(72,229,255,0.16),transparent_30%)]" />

        <MainHud game={scene.game} dayEventDebugLabel={scene.dayEventDebugLabel} onToggleDebug={scene.toggleDebug} onShowCover={scene.showCover} />

        <CharacterRoster
          visibleCharacters={scene.visibleCharacters}
          selectedCharacterId={scene.game.ui.selectedCharacterId}
          onSelectCharacter={scene.selectCharacter}
        />

        {scene.selectedCharacter ? (
          <CharacterDetailPanel character={scene.selectedCharacter} onClose={() => scene.selectCharacter(null)} />
        ) : null}

        <SceneFooter pets={scene.game.pets} onOpenBag={() => scene.openOverlay("bag")} />

        <button
          type="button"
          onClick={() => scene.openOverlay("diary")}
          disabled={scene.game.phase === "event" || scene.game.phase === "game_over"}
          className={cn(
            "absolute bottom-6 right-6 z-30 rounded-full border px-5 py-3 text-sm text-white shadow-[0_12px_40px_rgba(0,0,0,0.28)] transition",
            scene.game.ui.hasUnreadDiary ? "animate-pulse border-cyan-200/40 bg-cyan-300/18" : "border-white/10 bg-black/35 hover:bg-white/10",
            (scene.game.phase === "event" || scene.game.phase === "game_over") && "cursor-not-allowed opacity-45",
          )}
        >
          <span className="inline-flex items-center gap-2">
            <BookOpenText className="h-4 w-4" />
            日记
          </span>
        </button>

        {scene.game.ui.debugOpen ? (
          <DebugPanel snapshot={scene.snapshot} onClose={scene.toggleDebug} />
        ) : null}

        {scene.game.ui.activeOverlay ? (
          <OverlayShell activeOverlay={scene.game.ui.activeOverlay} phase={scene.game.phase} game={scene.game} onClose={scene.closeOverlay}>
            <OverlayRouter
              game={scene.game}
              homeCharacters={scene.homeCharacters}
              inventoryItems={scene.inventoryItems}
              ownedBagItems={scene.ownedBagItems}
              unavailableBagItems={scene.unavailableBagItems}
              missingBagItems={scene.missingBagItems}
              supplySelection={scene.supplySelection}
              expeditionDecision={scene.expeditionDecision}
              expeditionPlan={scene.expeditionPlan}
              eventCopy={scene.eventCopy}
              freeTextInput={scene.freeTextInput}
              submittedFreeText={scene.submittedFreeText}
              onClose={scene.closeOverlay}
              onGoToSupply={scene.goToSupply}
              onConfirmSupply={() => scene.confirmSupply(scene.supplySelection)}
              onToggleSupplySelection={scene.toggleSupplySelection}
              onSetPreparation={scene.setExpeditionPreparation}
              onSkipExpedition={scene.skipExpedition}
              onSetExpeditionDecision={scene.setExpeditionDecision}
              onSelectExpeditionCharacter={(characterId) => scene.setExpeditionPlan((prev) => ({ ...prev, characterId }))}
              onToggleExpeditionItem={scene.toggleExpeditionItem}
              onConfirmExpedition={() => scene.confirmExpedition(scene.expeditionPlan)}
              onSetFreeTextInput={scene.setFreeTextInput}
              onSubmitFreeText={scene.handleSubmitFreeText}
              onConfirmFreeText={() => void scene.confirmFreeTextJudgement(scene.submittedFreeText || scene.freeTextInput)}
              onResolveEvent={(choiceId) => void scene.resolveEvent(choiceId)}
              onRestart={scene.startNewGame}
              onShowCover={scene.showCover}
            />
          </OverlayShell>
        ) : null}
      </div>
    </div>
  );
}

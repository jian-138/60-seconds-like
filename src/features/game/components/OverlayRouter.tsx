import type { CharacterState, ExpeditionPlan, GameState, InventoryItem, SupplySelection } from "@/types/game";
import { DiaryOverlay } from "@/features/game/overlays/DiaryOverlay";
import { BagOverlay } from "@/features/game/overlays/BagOverlay";
import { SupplyOverlay } from "@/features/game/overlays/SupplyOverlay";
import { ExpeditionOverlay } from "@/features/game/overlays/ExpeditionOverlay";
import { EventOverlay } from "@/features/game/overlays/EventOverlay";
import { GameOverOverlay } from "@/features/game/overlays/GameOverOverlay";

export function OverlayRouter({
  game,
  homeCharacters,
  inventoryItems,
  ownedBagItems,
  unavailableBagItems,
  missingBagItems,
  supplySelection,
  expeditionDecision,
  expeditionPlan,
  eventCopy,
  freeTextInput,
  submittedFreeText,
  onClose,
  onGoToSupply,
  onConfirmSupply,
  onToggleSupplySelection,
  onSetPreparation,
  onSkipExpedition,
  onSetExpeditionDecision,
  onSelectExpeditionCharacter,
  onToggleExpeditionItem,
  onConfirmExpedition,
  onSetFreeTextInput,
  onSubmitFreeText,
  onConfirmFreeText,
  onResolveEvent,
  onRestart,
  onShowCover,
}: {
  game: GameState;
  homeCharacters: CharacterState[];
  inventoryItems: string[];
  ownedBagItems: InventoryItem[];
  unavailableBagItems: InventoryItem[];
  missingBagItems: InventoryItem[];
  supplySelection: SupplySelection;
  expeditionDecision: boolean | null;
  expeditionPlan: ExpeditionPlan;
  eventCopy: GameState["currentEvent"];
  freeTextInput: string;
  submittedFreeText: string;
  onClose: () => void;
  onGoToSupply: () => void;
  onConfirmSupply: () => void;
  onToggleSupplySelection: (characterId: string, resource: "food" | "water" | "medkit") => void;
  onSetPreparation: (prepare: boolean) => void;
  onSkipExpedition: () => void;
  onSetExpeditionDecision: (value: boolean) => void;
  onSelectExpeditionCharacter: (characterId: string) => void;
  onToggleExpeditionItem: (itemId: string) => void;
  onConfirmExpedition: () => void;
  onSetFreeTextInput: (value: string) => void;
  onSubmitFreeText: () => Promise<void>;
  onConfirmFreeText: () => void;
  onResolveEvent: (choiceId: string) => void;
  onRestart: () => void;
  onShowCover: () => void;
}) {
  if (game.ui.activeOverlay === "diary") {
    return <DiaryOverlay game={game} onContinue={onGoToSupply} />;
  }

  if (game.ui.activeOverlay === "bag") {
    return <BagOverlay ownedItems={ownedBagItems} unavailableItems={unavailableBagItems} missingItems={missingBagItems} onClose={onClose} />;
  }

  if (game.ui.activeOverlay === "supply") {
    return (
      <SupplyOverlay
        game={game}
        homeCharacters={homeCharacters}
        inventoryItems={inventoryItems}
        selection={supplySelection}
        onToggleSelection={onToggleSupplySelection}
        onConfirm={onConfirmSupply}
      />
    );
  }

  if (game.ui.activeOverlay === "expedition") {
    return (
      <ExpeditionOverlay
        game={game}
        inventoryItems={inventoryItems}
        expeditionDecision={expeditionDecision}
        expeditionPlan={expeditionPlan}
        onSetPreparation={onSetPreparation}
        onSkip={onSkipExpedition}
        onSetDecision={onSetExpeditionDecision}
        onSelectCharacter={onSelectExpeditionCharacter}
        onToggleItem={onToggleExpeditionItem}
        onConfirm={onConfirmExpedition}
      />
    );
  }

  if (game.ui.activeOverlay === "event") {
    return (
      <EventOverlay
        game={game}
        eventCopy={eventCopy}
        freeTextInput={freeTextInput}
        submittedFreeText={submittedFreeText}
        onFreeTextInputChange={onSetFreeTextInput}
        onSubmitFreeText={onSubmitFreeText}
        onConfirmFreeTextJudgement={onConfirmFreeText}
        onResolveEvent={onResolveEvent}
      />
    );
  }

  if (game.ui.activeOverlay === "game_over") {
    return <GameOverOverlay game={game} onRestart={onRestart} onShowCover={onShowCover} />;
  }

  return null;
}

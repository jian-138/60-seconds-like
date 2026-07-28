import { useEffect, useMemo, useState } from "react";
import { buildDebugSnapshot, getHomeCharacters } from "@/lib/engine";
import { useGameStore } from "@/store/useGameStore";
import type { ExpeditionPlan, SupplySelection } from "@/types/game";

export function useMainGameScene() {
  const {
    game,
    openOverlay,
    closeOverlay,
    selectCharacter,
    toggleDebug,
    showCover,
    goToSupply,
    confirmSupply,
    setExpeditionPreparation,
    skipExpedition,
    confirmExpedition,
    resolveEvent,
    submitFreeText,
    confirmFreeTextJudgement,
    startNewGame,
  } = useGameStore();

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
  const inventoryItems = useMemo(
    () => game.inventory.items
      .filter((item) => item.owned && item.kind !== "medical")
      .map((item) => item.name),
    [game.inventory.items],
  );
  const ownedBagItems = useMemo(() => game.inventory.items.filter((item) => item.owned), [game.inventory.items]);
  const unavailableBagItems = useMemo(
    () => game.inventory.items.filter((item) => {
      if (item.owned) return false;
      return item.acquiredDay !== null || /外出|携带|探索|遗失|消耗|已用|carried|lost|used/i.test(item.sourceLabel);
    }),
    [game.inventory.items],
  );
  const missingBagItems = useMemo(
    () => game.inventory.items.filter((item) => !item.owned && !unavailableBagItems.some((entry) => entry.id === item.id)),
    [game.inventory.items, unavailableBagItems],
  );
  const selectedCharacter = visibleCharacters.find((character) => character.id === game.ui.selectedCharacterId) ?? null;
  const snapshot = useMemo(() => buildDebugSnapshot(game), [game]);
  const dayEventDebugLabel = useMemo(() => {
    if (game.dayEventDebug.status === "success") return `事件：LLM · ${game.dayEventDebug.interactionType ?? "未知类型"}`;
    if (game.dayEventDebug.status === "failed") return `事件：错误 · ${game.dayEventDebug.reason ?? "未知原因"}`;
    return "事件：等待生成";
  }, [game.dayEventDebug]);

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

  function toggleSupplySelection(characterId: string, resource: "food" | "water" | "medkit") {
    setSupplySelection((prev) => ({
      ...prev,
      [characterId]: {
        ...prev[characterId],
        [resource]: !prev[characterId]?.[resource],
      },
    }));
  }

  function toggleExpeditionItem(itemId: string) {
    setExpeditionPlan((prev) => ({
      ...prev,
      itemIds: prev.itemIds.includes(itemId)
        ? prev.itemIds.filter((entry) => entry !== itemId)
        : [...prev.itemIds, itemId].slice(-2),
    }));
  }

  async function handleSubmitFreeText() {
    const text = freeTextInput.trim();
    if (!text) return;
    setSubmittedFreeText(text);
    await submitFreeText(text);
  }

  return {
    game,
    homeCharacters,
    visibleCharacters,
    inventoryItems,
    ownedBagItems,
    unavailableBagItems,
    missingBagItems,
    selectedCharacter,
    snapshot,
    dayEventDebugLabel,
    eventCopy: game.currentEvent,
    supplySelection,
    expeditionDecision,
    freeTextInput,
    submittedFreeText,
    expeditionPlan,
    openOverlay,
    closeOverlay,
    selectCharacter,
    toggleDebug,
    showCover,
    goToSupply,
    confirmSupply,
    setExpeditionPreparation,
    skipExpedition,
    confirmExpedition,
    resolveEvent,
    confirmFreeTextJudgement,
    startNewGame,
    setFreeTextInput,
    setSubmittedFreeText,
    setExpeditionDecision,
    setExpeditionPlan,
    toggleSupplySelection,
    toggleExpeditionItem,
    handleSubmitFreeText,
  };
}

export type GamePhase =
  | "diary"
  | "supply"
  | "expedition"
  | "event"
  | "game_over";

export type GameOverlay = "diary" | "supply" | "expedition" | "event" | "game_over" | "bag" | null;

export type CharacterLocation = "home" | "away" | "dead" | "mad";
export type InteractionType = "NONE" | "YES_NO" | "ITEM_SELECT" | "RESOURCE_PICK";
export type EventCategory =
  | "HYGIENE"
  | "TRADE"
  | "EXPEDITION"
  | "PET"
  | "DANGER"
  | "CHARACTER"
  | "ENDING";

export type EndingKey = string;

export const FIXED_ENDING_KEYS = ["vacation", "cancelExam", "petTakeover"] as const;

export type LlmMode = "disabled" | "enabled";
export type LoadoutStatus = "pending" | "ready" | "failed" | "disabled";
export type LoadingReason = "new_game" | "day_transition" | "free_text";

export type GlobalResources = {
  food: number;
  water: number;
  medkit: boolean;
};

export type CharacterState = {
  id: string;
  name: string;
  title: string;
  quote: string;
  ability: string;
  health: number;
  hunger: number;
  thirst: number;
  mood: number;
  sick: number;
  state: CharacterLocation;
};

export type PetState = {
  id: string;
  name: string;
  description: string;
  adopted: boolean;
  progress: number;
};

export type InventorySourceType = "initial" | "event" | "expedition";

export type InventoryItem = {
  id: string;
  name: string;
  owned: boolean;
  kind: "fixed" | "random" | "medical";
  sourceType: InventorySourceType;
  sourceLabel: string;
  acquiredDay: number | null;
};

export type InventoryState = {
  items: InventoryItem[];
};

export type ExpeditionState = {
  active: boolean;
  characterId: string;
  itemIds: string[];
  returnDay: number;
  riskBonus: number;
  rewardBonus: number;
};

export type DayReport = {
  day: number;
  title: string;
  summary: string;
  highlights: string[];
};

export type EventHistory = {
  day: number;
  eventId: string;
  category: EventCategory;
  interactionType?: InteractionType;
  title: string;
  choiceId: string;
  result: string;
  inventoryConsumed?: string[];
};

export type CharacterEffect = {
  target: "all_home" | "random_home" | "specific";
  characterId?: string;
  health?: number;
  hunger?: number;
  thirst?: number;
  sick?: number;
  mood?: number;
};

export type EventChoice = {
  id: string;
  label: string;
  requiredItem?: string;
  consumesResource?: keyof GlobalResources;
  result: string;
  disabledReason?: string;
  isChainCorrect?: boolean;
  resourceDelta?: Partial<Record<keyof Pick<GlobalResources, "food" | "water">, number>>;
  characterEffects?: CharacterEffect[];
  inventoryAdd?: string[];
  inventoryRemove?: string[];
  petProgress?: Partial<Record<string, number>>;
  endingDelta?: Partial<Record<EndingKey, number>>;
  expeditionDelta?: {
    riskBonus?: number;
    rewardBonus?: number;
    returnDayDelta?: number;
  };
};

export type NarrativeChain = {
  active: boolean;
  arcId: string;
  dayStarted: number;
  theme: string;
  currentDay: number;
  maxDays: number;
  endingKey?: EndingKey;
  triggeredByFreeText: boolean;
  playerInput?: string;
} | null;

export type LlmGeneratedEvent = {
  id: string;
  category: EventCategory;
  interactionType: InteractionType;
  title: string;
  description: string;
  tags: string[];
  choices: EventChoice[];
  chain?: {
    isPartOfChain: boolean;
    arcId?: string;
    arcTheme?: string;
    totalEventsInArc?: number;
    endingKey?: EndingKey;
  };
};

export type EndingLine = {
  endingKey: EndingKey;
  name: string;
  theme: string;
  isFixed: boolean;
};

export type PoolEventSlot = {
  id: string;
  endingKey: EndingKey;
  stage: 1 | 2 | 3 | 99;
  generated: boolean;
  event: LlmGeneratedEvent | null;
  minDay: number;
};

export type DayEventDebug = {
  source: "llm" | "error" | "disabled" | "idle";
  status: "success" | "failed" | "disabled" | "idle";
  reason: string | null;
  detail: string | null;
  attempts: number;
  lastRequestedDay: number | null;
  eventTitle: string | null;
  interactionType: InteractionType | null;
};

export type EventTemplate = {
  id: string;
  title: string;
  description: string;
  category: EventCategory;
  interactionType: InteractionType;
  tags: string[];
  weight: number;
  repeatable?: boolean;
  cooldown?: number;
  minDay?: number;
  maxDay?: number;
  minFood?: number;
  minWater?: number;
  needsExpedition?: boolean;
  requireItem?: string;
  requireCharacterId?: string;
  requireSick?: boolean;
  beforePetAdoptionId?: string;
  choices: EventChoice[];
};

export type FreeTextJudgement = {
  passed: boolean;
  narrative: string;
  resourcePreserved: { food: boolean; water: boolean; medkit: boolean };
  sideEffects: {
    resourceDelta?: { food?: number; water?: number };
    characterEffects?: CharacterEffect[];
  };
  triggersChain: boolean;
  chain?: {
    arcId: string;
    theme: string;
    maxDays: number;
  };
};

export type ActiveEvent = {
  id: string;
  title: string;
  description: string;
  category: EventCategory;
  interactionType: InteractionType;
  tags: string[];
  choices: EventChoice[];
  chain?: LlmGeneratedEvent["chain"];
};

export type GameState = {
  day: number;
  phase: GamePhase;
  llmMode: LlmMode;
  itemsGenerated: boolean;
  loadoutStatus: LoadoutStatus;
  loadoutError: string | null;
  resources: GlobalResources;
  characters: CharacterState[];
  inventory: InventoryState;
  pets: PetState[];
  endings: Record<EndingKey, number>;
  expeditionPrepared: boolean;
  expedition: ExpeditionState | null;
  report: DayReport;
  history: EventHistory[];
  currentEvent: ActiveEvent | null;
  currentEnding: string | null;
  narrativeChain: NarrativeChain;
  endingLines: EndingLine[];
  endingEventSlots: PoolEventSlot[];
  daysSinceLastPoolEvent: number;
  dayContentLoading: boolean;
  dayEventDebug: DayEventDebug;
  ui: {
    activeOverlay: GameOverlay;
    hasUnreadDiary: boolean;
    selectedCharacterId: string | null;
    debugOpen: boolean;
    diaryEnhanced: string | null;
    eventEnhanced: {
      title: string;
      description: string;
      choices: Array<{
        label: string;
        result: string;
      }>;
    } | null;
    freeTextJudgement: FreeTextJudgement | null;
  };
};

export type SupplySelection = Record<
  string,
  {
    food: boolean;
    water: boolean;
    medkit: boolean;
  }
>;

export type ExpeditionPlan = {
  enabled: boolean;
  characterId: string | null;
  itemIds: string[];
};

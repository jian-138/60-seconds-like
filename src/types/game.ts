export type GamePhase =
  | "diary"
  | "supply"
  | "expedition"
  | "event"
  | "game_over";

export type GameOverlay = "diary" | "supply" | "expedition" | "event" | "game_over" | null;

export type CharacterLocation = "home" | "away" | "dead" | "mad";
export type InteractionType = "NONE" | "YES_NO" | "ITEM_SELECT";
export type EventCategory =
  | "HYGIENE"
  | "TRADE"
  | "EXPEDITION"
  | "PET"
  | "DANGER"
  | "CHARACTER"
  | "ENDING";

export type EndingKey =
  | "vacation"
  | "auntie"
  | "cancelExam"
  | "detention"
  | "transfer";

export type LlmMode = "disabled" | "enabled";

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

export type InventoryState = {
  fixedItems: string[];
  randomItems: string[];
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
  title: string;
  choiceId: string;
  result: string;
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
  result: string;
  disabledReason?: string;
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

export type EventTemplate = {
  id: string;
  category: EventCategory;
  interactionType: InteractionType;
  weight: number;
  title: string;
  description: string;
  tags: string[];
  minDay?: number;
  maxDay?: number;
  cooldown?: number;
  repeatable?: boolean;
  needsExpedition?: boolean;
  requireItem?: string;
  requireCharacterId?: string;
  requireSick?: boolean;
  beforePetAdoptionId?: string;
  minFood?: number;
  minWater?: number;
  choices: EventChoice[];
};

export type ActiveEvent = {
  id: string;
  title: string;
  description: string;
  category: EventCategory;
  interactionType: InteractionType;
  tags: string[];
  choices: EventChoice[];
};

export type GameState = {
  day: number;
  phase: GamePhase;
  llmMode: LlmMode;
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
  ui: {
    activeOverlay: GameOverlay;
    hasUnreadDiary: boolean;
    selectedCharacterId: string | null;
    debugOpen: boolean;
    diaryEnhanced: string | null;
    eventEnhanced: {
      title: string;
      description: string;
      choices: Array<{ label: string; result: string }>;
    } | null;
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

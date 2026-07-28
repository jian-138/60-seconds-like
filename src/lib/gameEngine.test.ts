import { describe, expect, it } from "vitest";
import {
  applyExpeditionPlan,
  applySupplySelection,
  applyFreeTextJudgement,
  buildDiaryReport,
  createInitialGame,
  pickEventForState,
  resolveEventChoice,
  resolveFreeTextJudgement,
} from "@/lib/engine";
import { generateDayEvent, judgeFreeText } from "@/lib/llm";
import type { ActiveEvent, FreeTextJudgement, GameState, SupplySelection } from "@/types/game";

const TEST_INITIAL_ITEMS = ["测试手电", "测试拖鞋", "测试门铃", "测试挂钟", "测试头盔", "测试讲义", "测试钥匙"];
const TEST_PET = {
  id: "test_pet",
  name: "测试水母",
  description: "会在走廊里发光巡逻。",
  adopted: false,
  progress: 0,
} as const;

describe("gameEngine", () => {
  it("creates a playable initial game state", () => {
    const state = createInitialGame("disabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    const ownedItems = state.inventory.items.filter((item) => item.owned);

    expect(state.day).toBe(1);
    expect(state.phase).toBe("diary");
    expect(state.characters).toHaveLength(4);
    expect(state.inventory.items.filter((item) => item.kind === "random")).toHaveLength(7);
    expect(ownedItems.length).toBeGreaterThanOrEqual(3);
    expect(ownedItems.length).toBeLessThanOrEqual(6);
    expect(state.resources.food).toBeGreaterThanOrEqual(4);
  });

  it("applies supply selections to resources and characters", () => {
    const state = createInitialGame("disabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    state.resources.medkit = true;
    const medkit = state.inventory.items.find((item) => item.name === "医疗箱");
    if (medkit) medkit.owned = true;
    state.characters[0].hunger = 2;
    state.characters[0].thirst = 2;
    state.characters[0].sick = 3;

    const selection: SupplySelection = {
      [state.characters[0].id]: { food: true, water: true, medkit: true },
    };

    const updated = applySupplySelection(state, selection);

    expect(updated.resources.food).toBe(state.resources.food - 1);
    expect(updated.resources.water).toBe(state.resources.water - 1);
    expect(updated.resources.medkit).toBe(false);
    expect(updated.characters[0].hunger).toBe(4);
    expect(updated.characters[0].thirst).toBe(4);
    expect(updated.characters[0].sick).toBe(0);
  });

  it("resolves event choice and advances to the next diary with pet adoption", () => {
    const state = createInitialGame("disabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    state.phase = "event";
    const petId = state.pets[0].id;
    state.pets[0].progress = 96;
    state.currentEvent = {
      id: "pet-test",
      title: "宠物测试",
      description: "测试事件",
      category: "PET",
      interactionType: "YES_NO",
      tags: [],
      choices: [
        {
          id: "feed",
          label: "投喂",
          result: "宠物加入了队伍。",
          petProgress: { [petId]: 4 },
        },
      ],
    };

    const updated = resolveEventChoice(state as GameState, "feed");

    expect(updated.day).toBe(2);
    expect(updated.phase).toBe("diary");
    expect(updated.pets[0].adopted).toBe(true);
    expect(updated.history).toHaveLength(1);
    expect(updated.report.summary).toBe("宠物加入了队伍。");
  });

  it("shows free text resolution on the next diary first page", () => {
    const state = createInitialGame("disabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    state.phase = "event";
    state.currentEvent = {
      id: "free-text-test",
      title: "漏水抢修",
      description: "教室后排开始往里渗海水。",
      category: "DANGER",
      interactionType: "RESOURCE_PICK",
      tags: [],
      choices: [
        { id: "resource-food", label: "先吃点东西", result: "胃里先稳住。", consumesResource: "food" },
        { id: "resource-water", label: "先喝点水", result: "嗓子先润住。", consumesResource: "water" },
        { id: "resource-medkit", label: "先翻医疗箱", result: "先止住最危险的部分。", consumesResource: "medkit" },
      ],
    };
    state.ui.freeTextJudgement = {
      passed: true,
      narrative: "你们用拖把和胶带暂时压住了裂缝，广播居然认可了这个办法。",
      resourcePreserved: { food: true, water: true, medkit: true },
      sideEffects: {},
      triggersChain: false,
    };

    const updated = resolveFreeTextJudgement(state, "我用拖把和胶带堵住裂缝");

    expect(updated.day).toBe(2);
    expect(updated.phase).toBe("diary");
    expect(updated.report.summary).toBe("你们用拖把和胶带暂时压住了裂缝，广播居然认可了这个办法。");
  });

  it("throws when event phase is entered without pending event", () => {
    const state = createInitialGame("disabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    expect(() => pickEventForState(state, null)).toThrow(/缺少 pendingDayEvent/);
  });

  it("applies free text judgement and creates narrative chain", () => {
    const state = createInitialGame("disabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    const judgement: FreeTextJudgement = {
      passed: true,
      narrative: "你们硬是靠临场发挥把漏水口糊住了。",
      resourcePreserved: { food: true, water: true, medkit: true },
      sideEffects: {
        characterEffects: [{ target: "random_home", mood: -1 }],
      },
      triggersChain: true,
      chain: {
        arcId: "chain-1",
        theme: "深海维修风波",
        maxDays: 2,
      },
    };

    const updated = applyFreeTextJudgement(state, judgement, "我用胶带和拖鞋堵住漏水口");

    expect(updated.narrativeChain?.active).toBe(true);
    expect(updated.narrativeChain?.theme).toBe("深海维修风波");
    expect(updated.ui.freeTextJudgement?.passed).toBe(true);
  });

  it("marks carried expedition items unavailable until the explorer returns", () => {
    const state = createInitialGame("disabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    const carried = state.inventory.items.find((item) => item.name === "测试拖鞋");
    if (carried) carried.owned = true;

    const planned = applyExpeditionPlan(state, {
      enabled: true,
      characterId: state.characters[0].id,
      itemIds: ["测试拖鞋"],
    });

    expect(planned.characters[0].state).toBe("away");
    expect(planned.expedition?.itemIds).toEqual(["测试拖鞋"]);
    expect(planned.inventory.items.find((item) => item.name === "测试拖鞋")?.owned).toBe(false);
    expect(planned.inventory.items.find((item) => item.name === "测试拖鞋")?.sourceLabel).toContain("外出携带");
  });

  it("ends the game when a random ending line reaches threshold during diary resolution", () => {
    const state = createInitialGame("disabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    state.day = 5;
    state.endings.random_1 = 10;
    state.endingLines = [
      { endingKey: "random_1", name: "永久留校", theme: "广播宣布所有人自动续读一年。", isFixed: false },
    ];

    const updated = buildDiaryReport(state);

    expect(updated.phase).toBe("game_over");
    expect(updated.currentEnding).toBe("《永久留校》");
    expect(updated.report.summary).toContain("永久留校");
  });

  it("breaks narrative chain on wrong choice", () => {
    const state = createInitialGame("disabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    state.phase = "event";
    state.narrativeChain = {
      active: true,
      arcId: "chain-2",
      dayStarted: 1,
      theme: "走廊夜巡",
      currentDay: 1,
      maxDays: 2,
      triggeredByFreeText: false,
    };
    state.currentEvent = {
      id: "chain-event",
      title: "链事件",
      description: "测试链断裂",
      category: "DANGER",
      interactionType: "YES_NO",
      tags: [],
      choices: [
        {
          id: "wrong",
          label: "错误选择",
          result: "你们选错了。",
          isChainCorrect: false,
        },
        {
          id: "right",
          label: "正确选择",
          result: "你们选对了。",
          isChainCorrect: true,
        },
      ],
    };

    const updated = resolveEventChoice(state as GameState, "wrong");

    expect(updated.narrativeChain).toBeNull();
    expect(updated.history[0]?.result.includes("事件链当场断裂")).toBe(true);
  });

  it("requires a DeepSeek API key for generated day events", async () => {
    const env = import.meta.env as Record<string, unknown>;
    const previousKey = env.VITE_DEEPSEEK_API_KEY;
    env.VITE_DEEPSEEK_API_KEY = "";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    state.day = 2;
    await expect(generateDayEvent(state)).rejects.toMatchObject({ code: "missing_api_key" });

    env.VITE_DEEPSEEK_API_KEY = previousKey;
  });

  it("accepts punctuation in generated labels when validating day events", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "测试事件",
                  description: "窗外传来奇怪的敲击声。",
                  category: "DANGER",
                  interactionType: "YES_NO",
                  tags: ["测试"],
                  choices: [
                    { id: "a", label: "马上去查看！", result: "你们冲了过去。" },
                    { id: "b", label: "先把门堵上。", result: "你们暂时稳住局势。" },
                  ],
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(result.event.interactionType).toBe("YES_NO");
    expect(result.event.choices).toHaveLength(2);
  });

  it("fills missing choice ids during event normalization", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "资源紧缺",
                  description: "储物柜里只剩三种能顶一天的东西。",
                  category: "DANGER",
                  interactionType: "RESOURCE_PICK",
                  tags: ["测试"],
                  choices: [
                    { label: "先啃压缩饼干", result: "你们先稳住了胃。", consumesResource: "food" },
                    { label: "先分矿泉水", result: "喉咙暂时没那么痛了。", consumesResource: "water" },
                    { label: "先拿医疗箱", result: "最虚弱的人缓过来了。", consumesResource: "medkit" },
                  ],
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(result.event.choices.map((choice) => choice.id)).toEqual(["resource-food", "resource-water", "resource-medkit"]);
  });

  it("accepts wrapped event payloads from llm responses", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  event: {
                    title: "广播室临时通知",
                    description: "天花板上的喇叭突然开始背诵值日表。",
                    category: "CHARACTER",
                    interactionType: "YES_NO",
                    tags: ["测试"],
                    choices: [
                      { id: "listen", label: "先听完广播", result: "你们听出了一个奇怪的暗号。" },
                      { id: "cut", label: "把广播线拔掉", result: "走廊终于安静了下来。" },
                    ],
                  },
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(result.event.title).toBe("广播室临时通知");
    expect(result.event.choices).toHaveLength(2);
  });

  it("extracts json payloads wrapped in explanatory text", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: `下面是事件 JSON，请直接使用：

{
  "title": "广播站误播",
  "description": "午休广播突然开始点评每个人的鞋。",
  "category": "CHARACTER",
  "interactionType": "YES_NO",
  "tags": ["测试"],
  "choices": [
    { "label": "继续听", "result": "你们听到了一句奇怪暗号。" },
    { "label": "拔电源", "result": "广播总算闭嘴了。" }
  ]
}

不要输出别的内容。`,
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(result.event.title).toBe("广播站误播");
    expect(result.event.interactionType).toBe("YES_NO");
  });

  it("parses json-like payloads with trailing commas", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: `{
  "title": "窗边渗水",
  "description": "教室窗边开始往里渗海水。",
  "category": "DANGER",
  "interactionType": "YES_NO",
  "tags": ["测试",],
  "choices": [
    { "label": "先堵住缝", "result": "你们先争取到了几分钟。", },
    { "label": "先撤桌椅", "result": "教室勉强还能站人。", }
  ],
}`,
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(result.event.title).toBe("窗边渗水");
    expect(result.event.choices).toHaveLength(2);
  });

  it("coerces enum casing and alias keys in day event payloads", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "水箱旁的脚印",
                  description: "储水箱边上出现了一串湿漉漉的鞋印。",
                  category: "danger",
                  interaction_type: "yes-no",
                  tags: "测试",
                  choices: [
                    { id: "check", label: "顺着脚印找过去", result: "你们在楼梯口发现了新的痕迹。" },
                    { id: "seal", label: "先把水箱封住", result: "你们暂时稳住了局势。" },
                  ],
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(result.event.category).toBe("DANGER");
    expect(result.event.interactionType).toBe("YES_NO");
    expect(result.event.tags).toEqual(["测试"]);
  });

  it("fills missing category and null resource markers before event validation", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "配给柜余震",
                  description: "旧配给柜里只剩三样勉强能撑过今天的东西。",
                  interactionType: "RESOURCE_PICK",
                  choices: [
                    { label: "先啃几口压缩饼", result: "胃先不闹了。", consumesResource: null },
                    { label: "先抿一点储备水", result: "嗓子终于不冒烟。", consumesResource: null },
                    { label: "先拆开急救包", result: "最难受的人先缓过来。", consumesResource: null },
                  ],
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(result.event.category).toBe("DANGER");
    expect(result.event.interactionType).toBe("RESOURCE_PICK");
    expect(result.event.choices.map((choice) => choice.consumesResource)).toEqual(["food", "water", "medkit"]);
  });

  it("falls back missing top-level event fields instead of rejecting the payload", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  choices: [
                    { label: "去门口看看", result: "你们听见门外有什么东西拖着地面移动。" },
                    { label: "先把灯关掉", result: "教室里暂时安静了下来。" },
                  ],
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    state.day = 2;
    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(result.event.title).toBe("Day 2");
    expect(result.event.description).toContain("今天似乎没什么特别的事情发生");
    expect(result.event.category).toBe("DANGER");
    expect(result.event.interactionType).toBe("YES_NO");
    expect(result.event.tags).toEqual([]);
  });

  it("supports snake_case aliases and infers item select from four choices", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  event_title: "失物招领箱",
                  summary: "广播站送来一个被海水泡发的失物招领箱。",
                  category: "trade",
                  tags: ["测试"],
                  choices: [
                    { label: "拿走雨衣", result: "你们多了一层古怪的安全感。" },
                    { label: "拿走工牌", result: "有人突然认得你们了。" },
                    { label: "拿走口哨", result: "整层楼都知道你们来了。" },
                    { label: "拿走便签", result: "上面写着下一次停电时间。" },
                  ],
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    state.day = 3;
    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(result.event.title).toBe("失物招领箱");
    expect(result.event.description).toBe("广播站送来一个被海水泡发的失物招领箱。");
    expect(result.event.category).toBe("TRADE");
    expect(result.event.interactionType).toBe("ITEM_SELECT");
    expect(result.event.choices).toHaveLength(4);
  });

  it("enforces quota by requiring a resource pick that can also consume a random item", async () => {
    const originalFetch = globalThis.fetch;
    const responses = [
      {
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "临时封门",
                  description: "走廊压力突然升高。",
                  category: "DANGER",
                  interactionType: "YES_NO",
                  choices: [
                    { id: "hold", label: "硬顶住房门", result: "门板发出危险声响。" },
                    { id: "run", label: "先退后几步", result: "水珠已经顺着门缝渗进来了。" },
                  ],
                }),
              },
            },
          ],
        }),
      },
      {
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "裂缝抢修",
                  description: "广播要求你立刻从三种方案里选一种。",
                  category: "DANGER",
                  interactionType: "RESOURCE_PICK",
                  choices: [
                    {
                      id: "food",
                      label: "拿口粮顶住裂口",
                      result: "你们先把裂口压住了。",
                      consumesResource: "food",
                      requiredItem: "测试拖鞋",
                      inventoryRemove: ["测试拖鞋"],
                    },
                    {
                      id: "water",
                      label: "泼水降温稳压",
                      result: "门框暂时没再继续变形。",
                      consumesResource: "water",
                    },
                    {
                      id: "medkit",
                      label: "拆急救包缠住接口",
                      result: "最危险的漏点先被按住了。",
                      consumesResource: "medkit",
                    },
                  ],
                }),
              },
            },
          ],
        }),
      },
    ];
    let callCount = 0;
    globalThis.fetch = async () => {
      const response = responses[callCount];
      callCount += 1;
      return response as Response;
    };

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    state.day = 2;
    state.history = [
      {
        day: 2,
        eventId: "event-1",
        category: "DANGER",
        interactionType: "YES_NO",
        title: "昨日电台",
        choiceId: "a",
        result: "广播短暂恢复。",
      },
      {
        day: 3,
        eventId: "event-2",
        category: "CHARACTER",
        interactionType: "ITEM_SELECT",
        title: "前日走廊",
        choiceId: "b",
        result: "你们临时封住了半边门。",
      },
    ];
    state.inventory.items.forEach((item) => {
      if (item.kind === "random") item.owned = true;
    });

    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(callCount).toBe(2);
    expect(result.event.interactionType).toBe("RESOURCE_PICK");
    expect(result.event.choices.some((choice) => choice.requiredItem === "测试拖鞋")).toBe(true);
    expect(result.event.choices.some((choice) => choice.inventoryRemove?.includes("测试拖鞋"))).toBe(true);
  });

  it("does not let quota block chained events from advancing to the next day", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "广播追索",
                  description: "广播顺着昨天的暗号继续逼问你们。",
                  category: "CHARACTER",
                  interactionType: "YES_NO",
                  chain: {
                    isPartOfChain: true,
                    arcId: "chain-broadcast",
                    arcTheme: "广播误报",
                    totalEventsInArc: 3,
                  },
                  choices: [
                    { id: "reply", label: "继续回应", result: "广播那头短暂沉默了下来。", isChainCorrect: true },
                    { id: "hide", label: "继续装死", result: "门外的脚步又近了一层。", isChainCorrect: false },
                  ],
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    state.day = 4;
    state.history = [
      {
        day: 2,
        eventId: "event-1",
        category: "DANGER",
        interactionType: "YES_NO",
        title: "前日回声",
        choiceId: "a",
        result: "你们稳住了局面。",
      },
      {
        day: 3,
        eventId: "event-2",
        category: "TRADE",
        interactionType: "ITEM_SELECT",
        title: "昨日交易",
        choiceId: "b",
        result: "你们换来一件没什么用的物资。",
      },
    ];
    state.narrativeChain = {
      active: true,
      arcId: "chain-broadcast",
      dayStarted: 2,
      theme: "广播误报",
      currentDay: 2,
      maxDays: 3,
      triggeredByFreeText: false,
    };

    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(result.event.interactionType).toBe("YES_NO");
    expect(result.event.chain?.isPartOfChain).toBe(true);
    expect(result.debug.reason).toBe(null);
  });

  it("deduplicates resource pick resources when text inference points to the same resource", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "配给争抢",
                  description: "广播命令你们立刻从三个补给里选一个。",
                  category: "DANGER",
                  interactionType: "RESOURCE_PICK",
                  choices: [
                    { label: "先抢最耐放的那份", result: "有人喊先留着水，别乱动。" },
                    { label: "先拿离门最近的包", result: "有人又喊先留着水，晚点再说。" },
                    { label: "先翻最硬的铁盒", result: "最虚弱的人先能包扎一下。" },
                  ],
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    state.day = 2;
    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(result.event.interactionType).toBe("RESOURCE_PICK");
    expect(result.event.choices).toHaveLength(3);
    expect(result.event.choices.map((choice) => choice.consumesResource)).toEqual(["food", "water", "medkit"]);
  });

  it("repairs resource pick choice semantics before final validation", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "配给抉择",
                  description: "广播要求你立刻消耗一种补给。",
                  category: "DANGER",
                  interactionType: "RESOURCE_PICK",
                  choices: [
                    { id: "a", label: "先顶一顶", result: "先顶一顶", consumesResource: "food" },
                    { id: "b", label: "", result: "", consumesResource: "water" },
                    { id: "c", result: "继续观察", consumesResource: "medkit" },
                  ],
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    state.day = 2;
    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(result.event.interactionType).toBe("RESOURCE_PICK");
    expect(result.event.choices.map((choice) => choice.label)).toEqual([
      "消耗1份口粮",
      "消耗1份饮水",
      "消耗 1 医疗箱",
    ]);
    expect(result.event.choices.every((choice) => Boolean(choice.result) && choice.result !== choice.label)).toBe(true);
  });

  it("coerces numeric choice ids before event schema validation", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "广播追问",
                  description: "喇叭要求你们立刻做出回应。",
                  category: "CHARACTER",
                  interactionType: "YES_NO",
                  choices: [
                    { id: 1, label: "立刻答话", result: "你们先稳住了广播那头的情绪。" },
                    { id: 2, label: "继续装死", result: "走廊里的脚步声更近了。" },
                  ],
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    state.day = 3;
    state.narrativeChain = {
      active: true,
      arcId: "chain-test",
      dayStarted: 2,
      theme: "广播误报",
      currentDay: 2,
      maxDays: 3,
      triggeredByFreeText: false,
    };
    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(result.event.choices.map((choice) => choice.id)).toEqual(["1", "2"]);
    expect(result.event.interactionType).toBe("YES_NO");
  });

  it("retries without chain context when chained event payload remains invalid", async () => {
    const originalFetch = globalThis.fetch;
    const responses = [
      {
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "坏掉的连锁事件",
                  description: "广播像是卡住了一样。",
                  category: "CHARACTER",
                  interactionType: "YES_NO",
                  choices: [],
                }),
              },
            },
          ],
        }),
      },
      {
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "广播恢复",
                  description: "喇叭终于说清了要你们做什么。",
                  category: "CHARACTER",
                  interactionType: "YES_NO",
                  choices: [
                    { id: "reply", label: "立刻回应", result: "广播那头短暂安静了一秒。" },
                    { id: "hide", label: "继续装死", result: "门外的脚步声却越来越近。" },
                  ],
                }),
              },
            },
          ],
        }),
      },
    ];
    let callCount = 0;
    globalThis.fetch = async () => {
      const response = responses[callCount];
      callCount += 1;
      return response as Response;
    };

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    state.day = 3;
    state.narrativeChain = {
      active: true,
      arcId: "chain-retry",
      dayStarted: 2,
      theme: "广播串音",
      currentDay: 2,
      maxDays: 3,
      triggeredByFreeText: false,
    };

    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(callCount).toBe(2);
    expect(result.event.title).toBe("广播恢复");
    expect(result.debug.reason).toBe("chain_context_dropped");
  });

  it("coerces aliased choice fields and numeric deltas before validation", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  event_title: 404,
                  summary: "广播要求你们立刻处理门外动静。",
                  category: "character",
                  choice_type: "yes_no",
                  labels: [1, "测试", 2],
                  options: [
                    {
                      choice_id: 101,
                      action: "开门查看",
                      description: "你们先看清了走廊外的情况。",
                      correct: "true",
                      resourcesChange: { food: "-1" },
                    },
                    {
                      option_id: 202,
                      action: "顶住房门",
                      description: "门板先替你们撑住了一阵。",
                      expedition_delta: { return_day_delta: "1" },
                    },
                  ],
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    state.day = 2;
    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(result.event.title).toBe("404");
    expect(result.event.interactionType).toBe("YES_NO");
    expect(result.event.tags).toEqual(["1", "测试", "2"]);
    expect(result.event.choices.map((choice) => choice.id)).toEqual(["101", "202"]);
    expect(result.event.choices[0]?.resourceDelta).toEqual({ food: -1 });
    expect(result.event.choices[1]?.expeditionDelta).toEqual({ returnDayDelta: 1 });
  });

  it("keeps required item consumption fields for random item events", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "门缝漏压",
                  description: "教室门缝正在往里冒细小气泡。",
                  category: "DANGER",
                  interactionType: "ITEM_SELECT",
                  choices: [
                    {
                      id: "mop",
                      label: "拿拖把顶住",
                      result: "你们用拖把把门先别住了。",
                      required_item: "测试拖鞋",
                      inventory_remove: ["测试拖鞋"],
                    },
                    {
                      id: "bell",
                      label: "摇门铃求援",
                      result: "广播那头传来一阵不耐烦的杂音。",
                      requiredItem: "测试门铃",
                      consume_items: ["测试门铃"],
                    },
                    {
                      id: "wait",
                      label: "先观察",
                      result: "你们多看出了两道裂缝。",
                    },
                    {
                      id: "rush",
                      label: "直接冲过去",
                      result: "你们差点被水流掀翻。",
                    },
                  ],
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    state.day = 2;
    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(result.event.interactionType).toBe("ITEM_SELECT");
    expect(result.event.choices[0]?.requiredItem).toBe("测试拖鞋");
    expect(result.event.choices[0]?.inventoryRemove).toEqual(["测试拖鞋"]);
    expect(result.event.choices[1]?.requiredItem).toBe("测试门铃");
    expect(result.event.choices[1]?.inventoryRemove).toEqual(["测试门铃"]);
  });

  it("removes consumed random items after resolving an item event choice", () => {
    const state = createInitialGame("disabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    state.phase = "event";
    const randomItem = state.inventory.items.find((item) => item.name === "测试拖鞋");
    if (randomItem) {
      randomItem.owned = true;
      randomItem.kind = "random";
    }
    state.currentEvent = {
      id: "item-consume-test",
      title: "裂缝临修",
      description: "门缝开始渗水。",
      category: "DANGER",
      interactionType: "ITEM_SELECT",
      tags: [],
      choices: [
        {
          id: "use-slipper",
          label: "塞进拖鞋",
          requiredItem: "测试拖鞋",
          inventoryRemove: ["测试拖鞋"],
          result: "拖鞋卡进了裂缝里，今天算是先糊弄过去了。",
        },
        {
          id: "watch",
          label: "继续观察",
          result: "你们只听见越来越近的咕嘟声。",
        },
        {
          id: "push",
          label: "拿桌子顶住",
          result: "桌腿开始发出危险的摩擦声。",
        },
        {
          id: "pray",
          label: "对着广播祈祷",
          result: "广播只回了你一串电流声。",
        },
      ],
    };

    const updated = resolveEventChoice(state as GameState, "use-slipper");
    const consumed = updated.inventory.items.find((item) => item.name === "测试拖鞋");

    expect(updated.day).toBe(2);
    expect(updated.report.summary).toBe("拖鞋卡进了裂缝里，今天算是先糊弄过去了。");
    expect(consumed?.owned).toBe(false);
  });

  it("fills missing choice labels from result text", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "走廊警报",
                  description: "广播突然催你们马上做决定。",
                  category: "DANGER",
                  interactionType: "YES_NO",
                  tags: ["测试"],
                  choices: [
                    { result: "立刻冲去检查漏水点。", id: "go" },
                    { result: "先把教室门死死顶住。", id: "hold" },
                  ],
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(result.event.choices[0]?.label.length).toBeGreaterThan(0);
    expect(result.event.choices[1]?.label.length).toBeGreaterThan(0);
    expect(result.event.choices[0]?.result).toBe("立刻冲去检查漏水点。");
  });

  it("unwraps single-key nested event payloads recursively", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  response: {
                    generatedEvent: {
                      title: "实验楼回声",
                      description: "走廊尽头不断传来重复点名的电子音。",
                      category: "CHARACTER",
                      interactionType: "YES_NO",
                      tags: ["测试"],
                      choices: [
                        { id: "answer", label: "对着回声喊到", result: "广播突然沉默了一秒。" },
                        { id: "hide", label: "先躲进教室", result: "你们观察到了回声的规律。" },
                      ],
                    },
                  },
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    const result = await generateDayEvent(state);
    globalThis.fetch = originalFetch;

    expect(result.event.title).toBe("实验楼回声");
    expect(result.event.interactionType).toBe("YES_NO");
  });

  it("normalizes incomplete free text judgement payloads", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  sideEffects: {
                    characterEffects: [{ target: "random_home", mood: -1 }],
                  },
                  triggersChain: true,
                  chain: {
                    arcId: "chain-free-text",
                    theme: "走廊抢修",
                    maxDays: 2,
                  },
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    const event: ActiveEvent = {
      id: "free-text-event",
      title: "走廊漏水",
      description: "墙缝里开始往外冒泡。",
      category: "DANGER",
      interactionType: "RESOURCE_PICK",
      tags: ["测试"],
      choices: [
        { id: "resource-food", label: "先吃点东西", result: "胃里先稳住。", consumesResource: "food" as const },
        { id: "resource-water", label: "先喝点水", result: "嗓子先润住。", consumesResource: "water" as const },
        { id: "resource-medkit", label: "先翻医疗箱", result: "先止住最危险的部分。", consumesResource: "medkit" as const },
      ],
    };

    const judgement = await judgeFreeText(event, "我拿拖把和胶带把裂缝缠住", state, true);
    globalThis.fetch = originalFetch;

    expect(judgement.passed).toBe(false);
    expect(judgement.narrative.length).toBeGreaterThan(0);
    expect(judgement.resourcePreserved).toEqual({ food: false, water: false, medkit: false });
    expect(judgement.triggersChain).toBe(true);
    expect(judgement.chain?.arcId).toBe("chain-free-text");
  });

  it("coerces alternate free text judgement field names and chain arrays", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  success: false,
                  output: "你一脚踢翻了棋盘，换来的是更大的麻烦。",
                  resourcesChange: {
                    food: -2,
                    water: -1,
                  },
                  chain: [
                    {
                      title: "触手勒索",
                      description: "章鱼盯上了你们。",
                    },
                    {
                      title: "走廊追债",
                      description: "债务开始扩散。",
                    },
                  ],
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    const event: ActiveEvent = {
      id: "free-text-alt",
      title: "珊瑚棋局",
      description: "桌上摆着一盘发光的珊瑚棋。",
      category: "DANGER",
      interactionType: "RESOURCE_PICK",
      tags: ["测试"],
      choices: [
        { id: "resource-food", label: "先吃点东西", result: "胃里先稳住。", consumesResource: "food" as const },
        { id: "resource-water", label: "先喝点水", result: "嗓子先润住。", consumesResource: "water" as const },
        { id: "resource-medkit", label: "先翻医疗箱", result: "先止住最危险的部分。", consumesResource: "medkit" as const },
      ],
    };

    const judgement = await judgeFreeText(event, "我把棋盘掀了", state, true);
    globalThis.fetch = originalFetch;

    expect(judgement.passed).toBe(false);
    expect(judgement.narrative).toContain("棋盘");
    expect(judgement.resourcePreserved).toEqual({ food: false, water: false, medkit: false });
    expect(judgement.sideEffects.resourceDelta).toEqual({ food: -2, water: -1 });
    expect(judgement.triggersChain).toBe(true);
    expect(judgement.chain?.theme).toBe("触手勒索");
    expect(judgement.chain?.maxDays).toBe(2);
  });

  it("normalizes free text chain aliases and stringly typed fields before validation", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  approved: "true",
                  result: "你把广播室的坏喇叭拍了两下，它居然真的继续工作了。",
                  resourcePreserved: {
                    food: "true",
                    water: "false",
                    medkit: 1,
                  },
                  sideEffects: {
                    resourceDelta: {
                      food: "-1",
                      water: "0",
                    },
                  },
                  trigger_chain: "true",
                  follow_up_chain: ["广播追问", "走廊回音"],
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    const event: ActiveEvent = {
      id: "free-text-chain-alias",
      title: "坏掉的喇叭",
      description: "广播室的设备正在冒着细小电火花。",
      category: "CHARACTER",
      interactionType: "YES_NO",
      tags: ["测试"],
      choices: [
        { id: "fix", label: "拍它两下", result: "喇叭似乎恢复了一点。" },
        { id: "hide", label: "转身就跑", result: "广播声反而跟了上来。" },
      ],
    };

    const judgement = await judgeFreeText(event, "我拍了拍喇叭再把线头拧紧", state, true);
    globalThis.fetch = originalFetch;

    expect(judgement.passed).toBe(true);
    expect(judgement.narrative).toContain("喇叭");
    expect(judgement.resourcePreserved).toEqual({ food: true, water: false, medkit: true });
    expect(judgement.sideEffects.resourceDelta).toEqual({ food: -1, water: 0 });
    expect(judgement.triggersChain).toBe(true);
    expect(judgement.chain?.theme).toBe("广播追问");
    expect(judgement.chain?.arcId).toBe("chain_广播追问");
    expect(judgement.chain?.maxDays).toBe(2);
  });

  it("filters malformed free text character effects and coerces valid aliases", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  passed: false,
                  narrative: "你把广播设备修得更糟，但至少知道是谁在恶作剧。",
                  sideEffects: {
                    characterEffects: [
                      "全员士气下降",
                      { scope: "all_home", mood: "-1" },
                      { target: "specific", character_id: "lin", hp: "-2" },
                      { target: "nobody", mood: -3 },
                    ],
                  },
                }),
              },
            },
          ],
        }),
      }) as Response;

    const env = import.meta.env as Record<string, unknown>;
    env.VITE_DEEPSEEK_API_KEY = "test-key";

    const state = createInitialGame("enabled", TEST_INITIAL_ITEMS, { ...TEST_PET });
    const event: ActiveEvent = {
      id: "free-text-character-effects",
      title: "失真的广播",
      description: "广播台在不停喷出电火花。",
      category: "CHARACTER",
      interactionType: "YES_NO",
      tags: ["测试"],
      choices: [
        { id: "fix", label: "硬修", result: "火花更大了。" },
        { id: "run", label: "快跑", result: "你先离开了广播室。" },
      ],
    };

    const judgement = await judgeFreeText(event, "我徒手去拽坏掉的电线", state, false);
    globalThis.fetch = originalFetch;

    expect(judgement.passed).toBe(false);
    expect(judgement.sideEffects.characterEffects).toEqual([
      { target: "all_home", mood: -1 },
      { target: "specific", characterId: "lin", health: -2 },
    ]);
  });
});

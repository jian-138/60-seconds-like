import type { CharacterState, InventoryItem, LlmGeneratedEvent, PetState } from "@/types/game";

export const fixedItems = ["高考试卷"];
const MIN_INITIAL_OWNED_ITEMS = 3;
const MAX_INITIAL_OWNED_ITEMS = 6;

function toItemId(name: string) {
  return `item_${name.replace(/\s+/g, "").replace(/[^\w\u4e00-\u9fa5]/g, "").toLowerCase()}`;
}

function shuffle<T>(items: T[]) {
  return [...items].sort(() => Math.random() - 0.5);
}

export function buildInventoryItem(
  name: string,
  options: {
    owned?: boolean;
    kind?: InventoryItem["kind"];
    sourceType?: InventoryItem["sourceType"];
    sourceLabel?: string;
    acquiredDay?: number | null;
  } = {},
): InventoryItem {
  return {
    id: toItemId(name),
    name,
    owned: options.owned ?? true,
    kind: options.kind ?? "random",
    sourceType: options.sourceType ?? "initial",
    sourceLabel: options.sourceLabel ?? "初始获得",
    acquiredDay: options.acquiredDay ?? 1,
  };
}

export function buildInitialRandomInventoryItems(itemNames: string[], hasMedkit: boolean) {
  const fixedOwnedCount = 1 + Number(hasMedkit);
  const minRandomOwned = Math.max(0, MIN_INITIAL_OWNED_ITEMS - fixedOwnedCount);
  const maxRandomOwned = Math.max(minRandomOwned, Math.min(itemNames.length, MAX_INITIAL_OWNED_ITEMS - fixedOwnedCount));
  const ownedRandomCount = minRandomOwned + Math.floor(Math.random() * (maxRandomOwned - minRandomOwned + 1));
  const ownedNames = new Set(shuffle(itemNames).slice(0, ownedRandomCount));

  return itemNames.map((name) =>
    buildInventoryItem(name, {
      owned: ownedNames.has(name),
      sourceLabel: ownedNames.has(name) ? "初始获得" : "尚未获得",
      acquiredDay: ownedNames.has(name) ? 1 : null,
    }),
  );
}

export function createInitialPets(pet2?: PetState): PetState[] {
  return [
    {
      id: "deep_dog",
      name: "深海狗大黄",
      description: "一只不知怎么出现在深海校舍的狗，鳃在耳后若隐若现，对食堂阿姨格外忠诚。",
      adopted: false,
      progress: 0,
    },
    pet2 ?? {
      id: "pet_pending",
      name: "走廊尽头的影子",
      description: "某个尚未靠近的陪伴者正绕着教学楼缓慢巡游，像是在等你们先撑过今天。",
      adopted: false,
      progress: 0,
    },
  ];
}

export const initialCharacters: CharacterState[] = [
  {
    id: "laoma",
    name: "马建国",
    title: "数学老师",
    quote: "海水淹到三楼了？先把这道导数做完。",
    ability: "高考意志：默认不会因为普通事件陷入低落",
    health: 6,
    hunger: 6,
    thirst: 6,
    mood: 3,
    sick: 0,
    state: "home",
  },
  {
    id: "meili",
    name: "刘美丽",
    title: "英语老师",
    quote: "Water everywhere, 作业照交。",
    ability: "四六级之魂：交易与沟通事件更稳定",
    health: 6,
    hunger: 6,
    thirst: 6,
    mood: 3,
    sick: 0,
    state: "home",
  },
  {
    id: "tiezhu",
    name: "王铁柱",
    title: "体育生",
    quote: "只要游得够快，海平面就追不上我。",
    ability: "野外生存：外出探索回报更高",
    health: 6,
    hunger: 6,
    thirst: 6,
    mood: 3,
    sick: 0,
    state: "home",
  },
  {
    id: "xiaoyu",
    name: "赵小鱼",
    title: "网瘾少女",
    quote: "世界毁灭可以，WiFi 不能没。",
    ability: "互联网直觉：特殊事件和结局线更容易跳出",
    health: 6,
    hunger: 6,
    thirst: 6,
    mood: 3,
    sick: 0,
    state: "home",
  },
];

export const fixedDay1Event: LlmGeneratedEvent = {
  id: "day1_intro",
  category: "CHARACTER",
  interactionType: "NONE",
  title: "海平面上升一万米，但是学校没说放假",
  description:
    "2077 年 9 月 1 日。海景第一高中沉入太平洋 3872 米深处已经七天了。"
    + "按理说你们早该死了。但教学楼的防水层是当年校长亲自盯的工程——"
    + "他在开学典礼上说过「这栋楼要撑一千年」。没人想到他指的是这个。"
    + "窗外是永恒的漆黑，偶尔有深海鮟鱇鱼贴着玻璃游过，像一盏忘了关的走廊灯。"
    + "食堂阿姨昨天在冰柜里找到了一箱还没过期的速冻水饺，所有人为此欢呼了整整五分钟。"
    + "教务处广播系统还在自动运行，每天早上六点半准时播放《运动员进行曲》。"
    + "马建国已经在黑板上写好了今天的值日表。"
    + "毕竟高考可能还会考。",
  tags: ["广播", "第一天", "世界观"],
  choices: [
    {
      id: "continue",
      label: "拿起粉笔开始值日",
      result:
        "你擦掉了黑板右下角的盐渍。只要值日表还在更新，这所学校就还没沉。"
        + "窗外，一条深海狗正在追逐一只发光的水母，尾巴摇得像螺旋桨。",
    },
  ],
};

/** 3 个固定结局事件模板 —— 在结局触发条件满足时由引擎判断是否注入 */
export const fixedEndingTemplates: LlmGeneratedEvent[] = [
  {
    id: "ending_vacation",
    category: "ENDING",
    interactionType: "YES_NO",
    title: "防水音箱突然自动开机",
    description: "广播里播放了疑似官方救援频道，后面跟着一串像考场座位号的坐标。小鱼说这可能是唯一的逃离机会。",
    tags: ["结局", "广播", "救援"],
    choices: [
      {
        id: "reply",
        label: "记录并尝试回复",
        result: "频道另一头没有回答，但逃离进度被悄悄推了一格。至少坐标被完整记下来了。",
        endingDelta: { vacation: 3 },
      },
      {
        id: "wait",
        label: "先按兵不动",
        result: "信号断断续续，但至少还记住了一部分坐标。也许下次还会收到。",
        endingDelta: { vacation: 1 },
      },
    ],
  },
  {
    id: "ending_cancel_exam",
    category: "ENDING",
    interactionType: "YES_NO",
    title: "老马在黑板上写下最后一道题",
    description: "马建国用粉笔在黑板上画了一个庞大的公式推导，声称解开它就能找到通往海面的路。他的手在抖，但粉笔字依然工整得像高考答题卡。",
    tags: ["结局", "高考", "马建国"],
    choices: [
      {
        id: "solve",
        label: "全员一起解题",
        result: "公式的最后一行指向了体育馆的排水口——那是整栋楼唯一的垂直通道。高考意志在这一刻比深海压力更硬。",
        endingDelta: { cancelExam: 3 },
        characterEffects: [{ target: "all_home", health: -1, hunger: -1, thirst: -1 }],
      },
      {
        id: "give_up",
        label: "劝老马先休息",
        result: "老马摇了摇头，把粉笔放回讲台。他的眼神像是在看一群交了白卷的学生。",
        endingDelta: { cancelExam: 1 },
      },
    ],
  },
  {
    id: "ending_pet_takeover",
    category: "ENDING",
    interactionType: "YES_NO",
    title: "广播里传来一声不属于人类的嚎叫",
    description: "深海广播频道突然被截断，取而代之的是你收养的宠物的声音——它不知怎么爬进了广播室，正对着麦克风发表某种宣言。",
    tags: ["结局", "宠物", "广播"],
    choices: [
      {
        id: "embrace",
        label: "让它继续",
        result: "它的声音穿透了 3872 米的海水，引来了更多深海生物。校舍不再是你们的避难所，而是它的王国。但这好像也不算坏事？",
        endingDelta: { petTakeover: 3 },
      },
      {
        id: "stop",
        label: "冲进广播室阻止",
        result: "你拔掉了广播线，但它已经完成了宣言。窗外的深海生物群仍然在靠近。它们听到了。",
        endingDelta: { petTakeover: 1 },
        characterEffects: [{ target: "specific", characterId: "xiaoyu", mood: -2 }],
      },
    ],
  },
];

export function getFixedEndingTemplate(endingKey: string): LlmGeneratedEvent | null {
  const idByKey: Record<string, string> = {
    vacation: "ending_vacation",
    cancelExam: "ending_cancel_exam",
    petTakeover: "ending_pet_takeover",
  };
  return fixedEndingTemplates.find((template) => template.id === (idByKey[endingKey] ?? `ending_${endingKey}`)) ?? null;
}

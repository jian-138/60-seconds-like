import type { EventHistory, GameState } from "@/types/game";
import { normalizeCharacter, cloneCharacters, getLivingCharacters } from "./characters";
import { clampResource, formatResourceStock } from "./resources";
import { resolveExpedition } from "./expedition";
import { ENDING_THRESHOLD, clampEnding } from "./endings";

function resolvePetActions(state: GameState, highlights: string[]): GameState {
  const next: GameState = {
    ...state,
    resources: { ...state.resources },
    pets: state.pets.map((pet) => ({ ...pet })),
    endings: { ...state.endings },
  };

  next.pets
    .filter((pet) => pet.adopted)
    .forEach((pet) => {
      if (Math.random() >= 0.35) return;
      const roll = Math.random();
      if (pet.id === "deep_dog") {
        if (roll < 0.5) {
          next.resources.food = clampResource(next.resources.food + 1);
          highlights.push(`${pet.name} 从走廊叼回了 1 份 Food，表情像刚交完作业。`);
        } else {
          next.resources.water = clampResource(next.resources.water + 1);
          highlights.push(`${pet.name} 在旧饮水机旁守了一夜，居然帮你们攒下了 1 份 Water。`);
        }
      } else if (roll < 0.5) {
        next.resources.food = clampResource(next.resources.food + 1);
        highlights.push(`${pet.name} 在教室角落翻出能吃的东西，Food +1。`);
      } else {
        next.endings.petTakeover = clampEnding((next.endings.petTakeover ?? 0) + 1);
        highlights.push(`${pet.name} 对着广播室方向发出奇怪信号，宠物占领学校进度上升。`);
      }
    });

  return next;
}

export function buildDiaryReport(state: GameState, previousHistory?: EventHistory): GameState {
  const highlights: string[] = [];
  const summary = previousHistory?.result ?? "窗外还是永恒黑海，广播还是按时响起。至少今天你们还在名单上。";
  const next = {
    ...state,
    resources: { ...state.resources },
    inventory: { items: state.inventory.items.map((item) => ({ ...item })) },
    pets: state.pets.map((pet) => ({ ...pet })),
    endings: { ...state.endings },
    characters: cloneCharacters(state.characters).map((character) => {
      if (character.state === "dead") return character;
      return normalizeCharacter({ ...character, hunger: character.hunger - 1, thirst: character.thirst - 1 });
    }),
  };

  if (previousHistory) highlights.push(`昨日事件：${previousHistory.title}`);

  next.characters.forEach((character) => {
    if (character.state === "dead") highlights.push(`${character.name} 已无法继续坚持。`);
    else if (character.sick >= 4) highlights.push(`${character.name} 的病情正在明显恶化。`);
    else if (character.state === "mad") highlights.push(`${character.name} 目前只剩本能反应。`);
  });

  const afterExpedition = resolveExpedition(next, highlights);
  const afterPets = resolvePetActions(afterExpedition, highlights);
  const aliveCount = getLivingCharacters(afterPets).length;
  const completedEnding = Object.entries(afterPets.endings)
    .filter(([, value]) => value >= ENDING_THRESHOLD)
    .sort((left, right) => right[1] - left[1])[0];

  if (aliveCount === 0) {
    return {
      ...afterPets,
      phase: "game_over",
      currentEnding: "全员死亡",
      report: {
        day: afterPets.day,
        title: `Day ${afterPets.day}：广播终于安静了`,
        summary: "最后一盏灯灭了，海景第一高中正式成为真正的海景。",
        highlights,
      },
      ui: { ...afterPets.ui, activeOverlay: "game_over", hasUnreadDiary: false, diaryEnhanced: null, eventEnhanced: null },
    };
  }

  if (completedEnding) {
    const [endingKey] = completedEnding;
    const line = afterPets.endingLines.find((item) => item.endingKey === endingKey);
    const endingName = line?.name ?? (endingKey === "petTakeover" ? "宠物占领学校" : "未知结局");
    const endingSummary = line?.theme ?? "深海广播把这条结局线推到了终点。";
    return {
      ...afterPets,
      phase: "game_over",
      currentEnding: `《${endingName}》`,
      report: {
        day: afterPets.day,
        title: `Day ${afterPets.day}：${endingName}`,
        summary: `结局《${endingName}》达成。${endingSummary}`,
        highlights: [...highlights, "深海广播把这件事写进了学校最后一份通报。"],
      },
      ui: { ...afterPets.ui, activeOverlay: "game_over", hasUnreadDiary: false, diaryEnhanced: null, eventEnhanced: null },
    };
  }

  return {
    ...afterPets,
    phase: "diary",
    report: { day: afterPets.day, title: `Day ${afterPets.day}：又撑过了一轮`, summary, highlights },
    ui: { ...afterPets.ui, activeOverlay: "diary", hasUnreadDiary: true, diaryEnhanced: null, eventEnhanced: null },
  };
}

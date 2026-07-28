import { fixedEndingTemplates } from "@/data/gameData";
import type { ActiveEvent, EndingKey, GameState } from "@/types/game";

export const ENDING_THRESHOLD = 10;

export function clampEnding(value: number) {
  return Math.max(0, Math.min(ENDING_THRESHOLD, value));
}

export function pickFixedEndingEvent(state: GameState): ActiveEvent | null {
  const priority: Array<{ key: EndingKey; eventId: string }> = [
    { key: "vacation", eventId: "ending_vacation" },
    { key: "cancelExam", eventId: "ending_cancel_exam" },
    { key: "petTakeover", eventId: "ending_pet_takeover" },
  ];
  const matched = priority
    .filter((item) => (state.endings[item.key] ?? 0) >= ENDING_THRESHOLD)
    .sort((left, right) => (state.endings[right.key] ?? 0) - (state.endings[left.key] ?? 0))[0];
  if (!matched) return null;
  const found = fixedEndingTemplates.find((template) => template.id === matched.eventId);
  if (!found) return null;
  if (matched.key !== "petTakeover") return found;
  const randomPet = state.pets[1];
  return {
    ...found,
    description: randomPet ? found.description.replace("你收养的宠物", `${randomPet.name} 和其他宠物`) : found.description,
  };
}

export function pickAnyEndingEvent(state: GameState): ActiveEvent | null {
  const fixed = pickFixedEndingEvent(state);
  if (fixed) return fixed;

  const reached = Object.entries(state.endings)
    .filter(([, value]) => value >= ENDING_THRESHOLD)
    .sort((left, right) => right[1] - left[1])[0];
  if (!reached) return null;

  const [endingKey] = reached;
  const line = state.endingLines.find((item) => item.endingKey === endingKey);
  const endingName = line?.name ?? "未知结局";
  const theme = line?.theme ?? "深海广播把这条支线推到了终点。";

  return {
    id: `ending_${endingKey}`,
    title: endingName,
    description: `${theme} 这条结局线已经无法回头。`,
    category: "ENDING",
    interactionType: "NONE",
    tags: ["结局", "广播"],
    choices: [
      {
        id: "accept",
        label: "听完最后一段广播",
        result: `结局《${endingName}》达成。${theme}`,
      },
    ],
  };
}

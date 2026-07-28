import type { CharacterEffect, CharacterState } from "@/types/game";

export const MAX_STAT = 6;
export const MAX_MOOD = 3;

export function clampStat(value: number) {
  return Math.max(0, Math.min(MAX_STAT, value));
}

export function clampMood(value: number) {
  return Math.max(0, Math.min(MAX_MOOD, value));
}

function sample<T>(items: T[]) {
  return items[Math.floor(Math.random() * items.length)];
}

export function cloneCharacters(characters: CharacterState[]) {
  return characters.map((character) => ({ ...character }));
}

export function normalizeCharacter(character: CharacterState): CharacterState {
  const next = { ...character };
  next.health = clampStat(next.health);
  next.hunger = clampStat(next.hunger);
  next.thirst = clampStat(next.thirst);
  next.sick = clampStat(next.sick);
  next.mood = clampMood(next.mood);
  if (next.health <= 0 || next.hunger <= 0 || next.thirst <= 0 || next.sick >= MAX_STAT) {
    next.health = 0;
    next.state = "dead";
    next.mood = 0;
    return next;
  }
  if (next.state !== "away") {
    next.state = next.mood > 0 ? "home" : "mad";
  }
  return next;
}

export function applyCharacterEffect(characters: CharacterState[], effect: CharacterEffect) {
  const targets =
    effect.target === "all_home"
      ? characters.filter((character) => character.state === "home" || character.state === "mad")
      : effect.target === "specific"
        ? characters.filter((character) => character.id === effect.characterId)
        : [sample(characters.filter((character) => character.state === "home" || character.state === "mad"))].filter(Boolean) as CharacterState[];

  targets.forEach((target) => {
    target.health = clampStat(target.health + (effect.health ?? 0));
    target.hunger = clampStat(target.hunger + (effect.hunger ?? 0));
    target.thirst = clampStat(target.thirst + (effect.thirst ?? 0));
    target.sick = clampStat(target.sick + (effect.sick ?? 0));
    if (typeof effect.mood === "number") {
      if (target.id === "laoma" && effect.mood < 0) return;
      target.mood = clampMood(target.mood + effect.mood);
    }
  });
}

export function getCharacterConditionText(character: CharacterState) {
  const hunger =
    character.hunger >= 5 ? "状态良好" : character.hunger >= 3 ? "有些饿了" : character.hunger >= 1 ? "非常饥饿" : "濒危";
  const thirst =
    character.thirst >= 5 ? "水分稳定" : character.thirst >= 3 ? "开始缺水" : character.thirst >= 1 ? "严重缺水" : "濒危";
  const mood = getMoodText(character.mood);
  const health = character.sick >= 4 ? "感染严重" : character.health >= 5 ? "身体稳定" : "状态不佳";
  return [hunger, thirst, mood, health].join(" / ");
}

export function getMoodText(mood: number) {
  if (mood >= 3) return "心态稳定";
  if (mood === 2) return "情绪低落";
  if (mood === 1) return "濒临崩溃";
  return "精神失控";
}

export function getLivingCharacters(state: { characters: CharacterState[] }) {
  return state.characters.filter((character) => character.state !== "dead");
}

export function getHomeCharacters(state: { characters: CharacterState[] }) {
  return state.characters.filter((character) => character.state === "home" || character.state === "mad");
}

import { z } from "zod";
import type { ActiveEvent, DayReport, GameState } from "@/types/game";

const eventSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  choices: z.array(
    z.object({
      label: z.string().min(1),
      result: z.string().min(1),
    }),
  ),
});

const diarySchema = z.object({
  diary: z.string().min(1),
});

function getApiKey() {
  return import.meta.env.VITE_OPENAI_API_KEY as string | undefined;
}

async function requestJson(messages: Array<{ role: "system" | "user"; content: string }>) {
  const apiKey = getApiKey();
  if (!apiKey) return null;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 4000);

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.9,
        response_format: { type: "json_object" },
        messages,
      }),
      signal: controller.signal,
    });

    if (!response.ok) return null;
    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) return null;
    return JSON.parse(content) as unknown;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function enhanceEventCopy(event: ActiveEvent, state: GameState) {
  if (state.llmMode !== "enabled") return null;

  const payload = await requestJson([
    {
      role: "system",
      content:
        "你是深海黑色幽默叙事写手。你只能输出合法 JSON，且只能改写文案，不能增加或删除选项。保持生存压力，避免鸡汤。",
    },
    {
      role: "user",
      content: JSON.stringify({
        day: state.day,
        resources: state.resources,
        event: {
          title: event.title,
          description: event.description,
          choices: event.choices.map((choice) => ({
            label: choice.label,
            result: choice.result,
          })),
        },
      }),
    },
  ]);

  return eventSchema.safeParse(payload).success ? eventSchema.parse(payload) : null;
}

export async function enhanceDiaryCopy(report: DayReport, state: GameState) {
  if (state.llmMode !== "enabled") return null;

  const payload = await requestJson([
    {
      role: "system",
      content: "你是深海校园广播站，只输出 JSON。请把摘要改写成带黑色幽默的日记，但不要改动事实。",
    },
    {
      role: "user",
      content: JSON.stringify({
        day: report.day,
        title: report.title,
        summary: report.summary,
        highlights: report.highlights,
      }),
    },
  ]);

  const parsed = diarySchema.safeParse(payload);
  return parsed.success ? parsed.data.diary : null;
}

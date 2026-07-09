# 实施计划 — 海平面上升一万米，但是学校没说放假

> 历史说明：本文记录一次 React demo / Web LLM 修复计划。当前产品权威口径以 `PROJECT_CONSTITUTION.md` 为准，开发执行方式以 `DEVELOPMENT_GUIDE.md` 为准。

## 现状

DeepSeek API 已接入（`deepseek-v4-flash`），所有静态/兜底数据已删除，校验失败直接抛错。`design.md` / `event_pool.md` / `diary.md` 已对齐。

当前 3 个 bug：

| # | 现象 | 根因 |
|---|------|------|
| 1 | 新游戏初始化超时 60s | `generateNewGameContent` 一次请求出 7 道具 + 宠物 + 完整嵌套事件 JSON，输出量太大，模型 30s 没生成完 |
| 2 | `choices.id` Zod 拒绝 | schema 要求 `id: z.string()` 必填，LLM 不擅长编 ID |
| 3 | 自由文本裁定 Zod 拒绝 | `passed`/`narrative`/`resourcePreserved` 全部必填，LLM 偶尔漏字段 |

**核心结论**：不是 API 不通，不是模型名错了，是**一次请求让 LLM 干太多事**，输出 token 量过大导致超时。

---

## 修复方案

### 修复 1：拆开初始化请求（解决超时）

**删掉** `generateNewGameContent` 函数（一次请求出所有东西，输出量爆炸，30s 超时）。

改回两路独立并行：
```ts
const [loadout, dayEvent] = await Promise.all([
  generateInitialLoadout(),   // 只出 7 道具 + 宠物，~200 tokens
  generateDayEvent(baseGame), // 只出当天事件，~300 tokens
]);
```
总耗时 = max(两路)，预计 8-15s。

### 修复 2：`choices.id` optional

`generatedChoiceSchema`：`id: z.string()` → `id: z.string().optional()`

`normalizeGeneratedEvent` 里自动补：
```ts
choices: baseChoices.map((c, i) => ({ ...c, id: c.id || `choice-${i}` }))
```

### 修复 3：自由文本裁定字段 optional

`freeTextJudgementSchema` 三个必填改 optional + 解析后补默认值：
```ts
passed: parsed.passed ?? false,
narrative: parsed.narrative ?? "深海广播没有对你的方案给出明确回复。",
resourcePreserved: parsed.resourcePreserved ?? { food: false, water: false, medkit: false },
```

### 通用原则

DeepSeek Flash 对嵌套必填字段不稳定。**所有 Zod schema 顶层字段尽量 optional，前端补默认值**。只保留 `z.array()` 和 `z.enum()` 硬校验。

---

## 实施步骤

1. `llm.ts` — Schema 全部 optional + 前端补默认值
2. `llm.ts` — 删除 `generateNewGameContent`，`startNewGame` 改为 `Promise.all`
3. `useGameStore.ts` — `startNewGame` 对应适配
4. 验证：启动 → 加载页 10s 内 → Day 1 正常 → Day 2+ 事件非 NONE → 控制台无红字

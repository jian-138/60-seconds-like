# 事件系统设计

## 职责说明

本文件定义事件系统的「生成规则 + 交互类型 + 裁定逻辑 + 叙事链 + 兜底策略」。
事件不再使用固定模板池，改为 LLM 实时生成 + 3 个固定结局模板。

**重要：每局开始时的随机道具由 LLM 根据世界观实时生成（7 件），不从固定候选池中抽取。每局独一无二。**
关联文档：[design.md]（规则与数据边界）、[diary.md]（UI 渲染协议）。

---

## 1. 事件生命周期

```
┌──────────────────────────────────────────────────────────────┐
│ Day N 事件结束                                                │
│   → 结算消耗 + 探索返回                                        │
│   → [异步] LLM 生成 Day N+1 事件（15s 超时，重试 1 次）         │
│   → 用户读日记、分配物资、规划探索（期间 LLM 在后台跑）          │
│   → 用户进入事件阶段：事件已就绪                                │
│   → LLM 失败 → 显示兜底纯文本无选择事件                         │
└──────────────────────────────────────────────────────────────┘
```

---

## 2. 事件生成规则（LLM System Prompt 核心）

### 2.1 裁判（Adjudicator）职责

给定当前游戏状态，为每个选项裁定具体数值后果：

- **情境敏感**：同一操作，Day 3 vs Day 28 的结果完全不同。第 3 天修净水器轻松成功；第 28 天弹尽粮绝时可能失败、受伤、额外消耗。
- **道具加成**：角色持有相关道具时，成功率提高，收益增大。
- **状态惩罚**：角色饥饿/口渴/感染严重时，操作可能失败或产生副作用。
- **历史基调**：玩家近期选择风格（激进/保守）影响后续事件的语气和风险。

### 2.2 导演（Director）职责

评估局势后内化到事件设计中：

| 局势 | 导演策略 |
|------|---------|
| Food + Water > 8 | 提高危险事件概率，奖励收紧 |
| 有角色 health/hunger/thirst ≤ 2 | 降低风险，增加援助类事件 |
| 某结局线 ≥ 7 点 | 提高该结局相关事件出现概率 |
| 玩家连续 3+ 次选择激进选项 | 积累隐性风险，可能在当前事件爆发 |
| 全员状态良好、进度缓慢 | 适当加压推进节奏 |
| 死亡率接近触发 | 给最后一次喘息机会 |

> 关键原则：不要让玩家明显察觉到「系统在放水」。

### 2.3 事件选项强制约束

以下三条是 LLM 生成选项时的**硬性约束**，违反则视为校验失败：

**规则 1：行为主体必须是存活角色**

所有选项的行为主体必须是当前存活的角色，不能是深海生物、宠物、食堂阿姨或其他非玩家可控实体。

- 错误：「水母主动离开水桶」（行为主体是水母）
- 正确：「你用手把水母捞出来扔回走廊」（行为主体是角色）

`choice.label` 的主语隐含为「你们 / 某个角色」，不得由外部生物主动完成动作。

**规则 2：选项必须是行为描述，不是结果描述**

选项文案（`label`）应描述玩家**将要做的事**，而非做完之后的结局。结果放在 `result` 字段中。

- 错误：`label = "水被净化了"`（这是结果）
- 正确：`label = "煮沸消毒"`（这是行为）
- 正确：`result = "水勉强能喝了，但大家的胃里像有东西在动。"`（这才是结果）

`label` 必须是动作描述（动词开头），`result` 才是后果描述。`label` 不能提前泄露结果。

**规则 3：探索锁（引擎层 + UI 层）**

当有角色处于 `away` 状态（`expedition.active === true`）时，探索功能锁定：
- 引擎层：`applyExpeditionPlan()` 若检测到 `expedition.active` 为 true，直接拒绝新探索
- UI 层：探索覆盖层显示「已有角色在外探索中，预计 Day X 返回」，不展示准备/外出选项
- 探索返回结算后（`buildDiaryReport` 中 `resolveExpedition`）释放锁

### 2.4 事件多样性约束

- 不与最近 3 条历史事件的 category 全重复
- 不连续 2 天出现同一 category
- 叙事链中的事件不适用多样性约束（链需要因果关系）

---

## 3. 交互类型

| 类型 | UI 渲染 | LLM 生成要求 |
|------|---------|-------------|
| `NONE` | 纯文本 + [继续] 按钮 | 用于兜底事件或过渡叙事 |
| `YES_NO` | 两个按钮，固定标签「是」「否」 | 必须生成恰好 2 个选项 |
| `ITEM_SELECT` | 按持有条件显示可选道具 | 选项绑定 requiredItem |
| `RESOURCE_PICK` | 三选一资源按钮 + 自由文本输入框 | 双模式（见第 4 节） |

---

## 4. RESOURCE_PICK 双模式详细规则

### 4.1 模式一：传统资源选择

- 三个按钮：`消耗 1 Food` / `消耗 1 Water` / `消耗 1 医疗箱`
- 库存不足的按钮自动置灰
- 点击即消耗，LLM 预裁定的效果同步生效
- 每种选择的 `resourceDelta`、`characterEffects` 等由 LLM 在生成事件时预裁定

### 4.2 模式二：自由文本解决方案

1. 玩家在文本框中输入方案（限 50 字）
2. 前端将 `(事件描述, 玩家输入, 游戏状态)` 发给 LLM 裁定
3. LLM 返回 `FreeTextJudgement`：
   - `passed`：方案是否可行
   - `narrative`：裁定叙事（黑色幽默风格）
   - `resourcePreserved`：哪些资源被保留
   - `sideEffects`：额外副作用
   - `triggersChain`：是否触发叙事链
4. 前端掷硬币（50% 概率）决定 `triggersChain`
5. 若 `triggersChain: true`，LLM 生成 2-3 天的叙事链信息

### 4.3 自由文本裁定原则

| 方案质量 | passed | 资源保留 | 副作用 |
|---------|--------|---------|--------|
| 优秀（有创意、善用道具） | true | 全部保留 | 无或正面收益 |
| 合理（逻辑通顺） | true | 部分保留 | 轻微副作用 |
| 敷衍（「不管它」） | false | 不保留 | 照常扣除 + 可能额外惩罚 |
| 荒谬（不符合世界观） | false | 不保留 | 额外惩罚 + 嘲讽叙事 |

---

## 5. 叙事链系统

### 5.1 触发条件
- LLM 生成的普通事件可能自动附带链信息
- RESOURCE_PICK 自由文本模式下 50% 概率触发

### 5.2 链规则
- 长度：2-3 天（由 LLM 在第一天生成时确定，不可中途改变）
- 进度跟踪：`narrativeChain.currentDay` / `narrativeChain.maxDays`
- 每天的事件由 LLM 根据前一天的上下文续写
- 链中每个事件的选项由 LLM 预设「正解」（`isChainCorrect: true`）
- 玩家选错一次 → 链立即断裂，`narrativeChain` 清除

### 5.3 链与结局
- 若链涉及结局事件（`narrativeChain.endingKey` 非空）：
  - 整条链结束后，结局进度只推进 **2 点**（不是正常数值）
  - 选错一次 → 链断裂 + **不推进任何结局进度**
- 链中可混合 `YES_NO`、`RESOURCE_PICK`、`ITEM_SELECT` 多种交互类型

### 5.4 自由文本触发的链
- 标记 `narrativeChain.triggeredByFreeText = true`
- 记录 `narrativeChain.playerInput`（触发链的玩家原始输入）
- UI 额外标记「由你的选择引发的事件」

---

## 6. 结局模板（3 个固定 + 全体死亡）

### 6.1 ending_vacation（终于放假）
- **触发条件**：结局进度 `endings["vacation"] >= 10`（进度由每日 LLM 生成的事件累积，前端不可见）
- **检测时机**：LLM 生成事件之前，引擎检查条件，满足则注入固定模板
- **模板**：防水音箱收到救援频道，选择回复或观望

### 6.2 ending_cancel_exam（高考取消）
- **触发条件**：结局进度 `endings["cancelExam"] >= 10`（进度由每日 LLM 事件累积，前端不可见）
- **检测时机**：同上
- **模板**：老马用粉笔推导通往海面的公式，全员解题或劝他休息

### 6.3 ending_pet_takeover（宠物占领学校）
- **触发条件**：结局进度 `endings["petTakeover"] >= 10`（进度由每日 LLM 事件累积，前端不可见）
- **检测时机**：同上
- **模板**：宠物闯入广播室发表宣言，让它继续或冲进去阻止
- **注意**：「宠物 2」的名称和描述根据本局随机到的宠物动态适配

### 6.4 模板优先级
- 结局事件（endings[key] >= 10）优先于普通 LLM 事件
- 同一天最多触发 1 个结局事件
- 若多个结局进度同时达标，取累计进度最高那条
- 全体死亡结局（全员 dead，无需进度）在任何时刻立即响应，不论其他结局进度

---

## 7. LLM 输出 Schema（Zod 校验）

```ts
const generatedEventSchema = z.object({
  title: z.string().min(1).max(60),
  description: z.string().min(1).max(400),
  category: z.enum(["HYGIENE","TRADE","EXPEDITION","PET","DANGER","CHARACTER","ENDING"]),
  interactionType: z.enum(["NONE","YES_NO","ITEM_SELECT","RESOURCE_PICK"]),
  tags: z.array(z.string()).max(6),
  choices: z.array(z.object({
    id: z.string(),
    label: z.string(),
    result: z.string(),
    isChainCorrect: z.boolean().optional(),
    requiredItem: z.string().optional(),
    resourceDelta: z.object({ food: z.number().optional(), water: z.number().optional() }).optional(),
    characterEffects: z.array(z.object({
      target: z.enum(["all_home","random_home","specific"]),
      characterId: z.string().optional(),
      health: z.number().optional(),
      hunger: z.number().optional(),
      thirst: z.number().optional(),
      sick: z.number().optional(),
      mood: z.number().min(0).max(3).optional(),
    })).optional(),
    inventoryAdd: z.array(z.string()).optional(),
    inventoryRemove: z.array(z.string()).optional(),
    petProgress: z.record(z.string(), z.number()).optional(),
    endingDelta: z.record(z.string(), z.number()).optional(),
  })).min(1).max(4),
  chain: z.object({
    isPartOfChain: z.boolean(),
    arcId: z.string().optional(),
    arcTheme: z.string().optional(),
    totalEventsInArc: z.number().min(2).max(3).optional(),
  }).optional(),
});
```

---

## 8. 兜底事件池（LLM 失败时使用）

LLM 调用 2 次均失败 → 从以下 5 个纯文本事件中随机选 1 个：

1. **深海静默**：今天窗外格外安静，连深海生物都放假了。你们在沉默中度过了一天。
2. **水管自愈**：食堂的水管莫名其妙自己修好了。没人能解释原理，但至少今天不用为水发愁。
3. **广播杂音**：广播喇叭里只有白噪音，偶尔夹杂一段听不清的旋律。像是很老的校歌。
4. **水压稳定日**：今天水压读数异常平稳，平稳到让人不安。但至少玻璃没裂。
5. **走廊夜光**：走廊里的发光生物今天特别亮，足够替代一半照明。省了一天的应急灯电池。

兜底事件特征：
- 交互类型：`NONE`
- 选项：1 个 `[继续]` 按钮
- 无任何资源变化、角色效果（纯推进天数）
- 叙事保持黑色幽默风格，不打破沉浸感

---

## 9. 自由文本裁定 Schema

```ts
const freeTextJudgementSchema = z.object({
  passed: z.boolean(),
  narrative: z.string().min(1).max(300),
  resourcePreserved: z.object({
    food: z.boolean(),
    water: z.boolean(),
    medkit: z.boolean(),
  }),
  sideEffects: z.object({
    resourceDelta: z.object({ food: z.number().optional(), water: z.number().optional() }).optional(),
    characterEffects: z.array(/* 同上 */).optional(),
  }),
  chain: z.object({
    arcId: z.string(),
    theme: z.string(),
    maxDays: z.number().min(2).max(3),
  }).optional(),
});
```

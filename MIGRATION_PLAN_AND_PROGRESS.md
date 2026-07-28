# 60s like Godot 优先迁移计划与进度

> 更新时间：2026-06-20  
> 当前主线：Godot 4.6 Mono + LLM 优先 + 中文玩家文本 + 本地规则校验

> 口径说明：本文是阶段进度记录。产品权威口径以 `PROJECT_CONSTITUTION.md` 为准，开发执行方式以 `DEVELOPMENT_GUIDE.md` 为准。

## 1. 当前结论

项目已从 Web 原型参考阶段切换到 Godot 主线实现阶段。Web 代码暂时保留为迁移参考，不再扩大重构范围。

当前阶段优先完成 LLM 版本，不做静默离线事件 fallback：

- LLM 负责：开局随机物资、随机宠物、每日事件、日记润色、自由文本裁定。
- 本地代码负责：JSON 解析与修复、事件协议校验、资源/角色/探索/宠物/结局结算、错误展示与重试。
- LLM 失败时：当前动作可以阻塞，界面显示可诊断、可重试的错误。未来如需非 LLM 模式，必须作为显式产品模式重新设计。

所有玩家可见文本默认中文；JSON key、协议枚举、资源字段等内部结构保持英文。

## 2. 游戏理解

游戏是一个深海校园生存状态机：

```text
封面 -> LLM 加载 -> 主场景
主场景每日循环：
日记 -> 物资分配 -> 探索准备/出发 -> LLM 当日事件 -> 选择/自由文本裁定 -> 结算 -> 下一天
```

玩家压力来自资源消耗、角色状态恶化、探索风险、事件选择代价和长期结局条件推进。LLM 提供每天的语义变化和荒诞黑色幽默文本，但不能直接绕过本地规则。

## 3. 目标架构

Godot 场景流：

```text
cover_screen.tscn
  -> loading_screen.tscn
  -> main_game.tscn
       背景层
       角色层
       HUD 层
       覆盖层：日记 / 物资 / 探索 / 事件 / 自由文本 / 结局
```

核心代码边界：

- `scripts/autoload/LLMService*.cs`：DeepSeek 请求、JSON 解析、schema repair、中文文本约束。
- `scripts/autoload/GameState*.cs`：游戏生命周期、阶段切换、事件流、自由文本流、loading/error/retry。
- `scripts/engine/GameEngine*.cs`：纯本地规则结算，不直接请求 LLM。
- `scripts/scenes/MainGame*.cs`：主场景节点绑定与 HUD/角色/详情/宠物/覆盖层刷新。
- `scripts/ui/overlays/*.cs`：具体覆盖层交互。

## 4. 已完成进度

### 项目清理

- 已删除可再生成目录：`dist/`、`node_modules/`、`godot/.godot/`。
- 已删除外部参考整包：`everything-game-dev-code/`、`godogen/`。
- 已删除根目录生成图：`Gemini_Generated_Image*.png`。
- 已删除根目录重复文档：`design.md`、`diary.md`、`event_pool.md`。
- 已新增归档说明：`game_docs/archive/external-references.md`、`game_docs/archive/legacy-notes.md`。
- 已更新 `.gitignore`，忽略 Godot/Mono 缓存、构建产物和外部参考包。

### Godot 模块化

- `LLMService.Normalize.cs` 已拆分为：
  - `LLMService.Normalize.Event.cs`
  - `LLMService.Normalize.Loadout.cs`
  - `LLMService.Normalize.FreeText.cs`
  - `LLMService.Normalize.Shared.cs`
- `GameState.cs` 已拆分为：
  - `GameState.Lifecycle.cs`
  - `GameState.Phases.cs`
  - `GameState.Events.cs`
  - `GameState.FreeText.cs`
- `MainGame.cs` 已拆分为：
  - `MainGame.Hud.cs`
  - `MainGame.Characters.cs`
  - `MainGame.Detail.cs`
  - `MainGame.Pets.cs`
  - `MainGame.Overlays.cs`

### LLM 请求与错误体验

- 开局物资、每日事件、自由文本、日记润色均走统一 JSON 请求边界。
- 每日事件收敛为首轮请求 + 一次 compact retry，不再额外丢弃叙事链重试。
- 底层 HTTP 请求不再自动追加第二轮完整请求，避免最坏等待时间过长。
- Loading/error 文案已改为明确中文状态：
  - 正在请求大模型
  - 正在修复 JSON
  - 请求超时，可重试
  - 模型输出格式不可修复，请重试
- `YES_NO` 本地归一化为固定“是 / 否”。

### 日切预取与协议同步

- 事件结算后不再全屏等待下一天 LLM 事件；Godot 会先回到主场景日记阶段，并后台预取当前 day 事件。
- 事件阶段若预取仍在进行，会在事件覆盖层显示生成中/刷新状态；预取失败显示中文错误和当前 day 重试入口。
- 新游戏初始化中开局物资和 Day 1 事件已并行请求。
- 运行时协议名已从 `ITEM_SELECT` 同步为 `SELECT`，事件分类从旧 `EXPEDITION` 同步为 `MAP_RELATED`；normalize 保留旧名兼容输入。

### 原版式探索、物品与交易骨架

- 探索准备/出发/携带物/返回已形成本地闭环：携带物出发后不可用，成功返回时归还，死亡时遗失。
- 探索成功可带回 Food/Water，并尝试发现未拥有随机物品；探索结果不占用每日事件名额。
- 物品状态新增 `usable / damaged / consumed / unique / carriedAway` 语义，唯一物品重复奖励会被本地规则转换为 Food/Water 收益。
- `TRADE` 事件进入事件覆盖层前由本地生成可交易候选；无可交易物时交易型选项禁用。

## 5. 当前验证结果

已通过：

```powershell
dotnet build .\DeepSea.csproj -v:minimal /nr:false
```

结果：0 warning，0 error。

已通过 Godot headless 场景加载：

- `res://scenes/cover_screen.tscn`
- `res://scenes/loading_screen.tscn`
- `res://scenes/main_game.tscn`

说明：删除 `godot/.godot/` 后，首次打开或执行 `--import` 会重新生成 Godot 导入缓存，这是正常行为，且已被 `.gitignore` 忽略。

## 6. 下一阶段任务

1. 补强 LLM 边界测试：
   - 裸 JSON、markdown 包裹 JSON、`data/loadout/result` 包裹。
   - 字符串数组/对象数组物资。
   - 非中文道具名过滤并触发 compact retry。
   - 超时、JSON 不可修复、缺 key 的 retry UI。
2. 深化探索玩法：
   - 明确地图单位、区域移动和地图内遭遇展示方式。
   - 将当前探索规则骨架接入更完整的地图层。
   - 补探索归来开局页，区分公开摘要与未公开遭遇正文。
3. 补齐宠物闭环：
   - 领养前置次数。
   - 领养后行动。
   - 宠物结局条件推进。
4. 补齐结局闭环：
   - 全员死亡结局：全员死亡时立即触发。
   - 宠物占领学校结局：已解锁本局随机宠物，并且 Food 与 Water 均超过 7 罐，连续保持 5 天后触发。
   - 其他 4 条随机故事线：每局随机生成名称、主题和结局文案；每条完成 4 个对应前置 `ENDING` 事件后达成。
5. 深化 UI 与美术迁移：
   - 主场景布局打磨。
   - 角色状态视觉反馈。
   - 覆盖层按钮/禁用/错误状态统一。

## 7. 必须保留的产品口径

- 不做静默离线事件 fallback。
- LLM 是当前优先实现路径，但不是永恒不可讨论的产品硬依赖。
- LLM 输出只能提供语义内容，不能直接修改本地状态。
- 玩家可见文本必须中文。
- `RESOURCE_PICK` 是正式交互类型，支持三选一资源与自由文本裁定。
- Food/Water 当前使用直接可分配“份数”模型。
- Godot 为当前实现主线；Web 仅作参考。

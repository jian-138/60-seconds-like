# 60s like

深海校园生存游戏。当前主线是 `godot/` 下的 Godot 4.6 Mono 版本；React + TypeScript + Vite 版本只作为早期 demo 和迁移参考。

## 快速运行 Godot 主线

前置环境：

- Godot 4.6 Mono
- .NET SDK 8 或更新版本
- DeepSeek 兼容 API Key

在项目根目录创建 `.env.local`：

```env
DEEPSEEK_API_KEY=your-deepseek-api-key
DEEPSEEK_MODEL=deepseek-v4-flash
DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
```

也兼容旧 Web demo 使用的 `VITE_DEEPSEEK_API_KEY`、`VITE_DEEPSEEK_MODEL`、`VITE_DEEPSEEK_BASE_URL`。

运行：

```powershell
cd "E:\60s like\godot"
dotnet build .\DeepSea.csproj -v:minimal /nr:false
godot --path .
```

场景加载检查：

```powershell
cd "E:\60s like\godot"
godot --headless --path . --script res://tools/check_scenes.gd
```

如果没有配置 API Key，新游戏或每日事件生成会停在可重试错误页；当前阶段不提供静默本地事件兜底。

## 当前玩法口径

- LLM 负责生成开局随机物品、随机宠物、每日事件、4 条随机故事线、日记润色和自由文本裁定。
- 本地 C# 规则层负责校验 JSON，并结算资源、角色、库存、探索、宠物和结局达成条件。
- 结局为 6 个槽位：全员死亡结局由全员死亡触发；宠物占领学校要求解锁随机宠物，并让 Food / Water 均超过 7 罐连续 5 天；其余 4 条为每局随机故事线，各自完成 4 个前置 `ENDING` 事件后达成。
- 每日事件分类保留 `HYGIENE / TRADE / MAP_RELATED / PET / DANGER / CHARACTER / ENDING`。
- `RESOURCE_PICK` 是正式交互类型，支持本地候选资源/物品和自由文本方案裁定。

## React Demo

React 版本仍可作为参考运行，但不是当前主线：

```powershell
npm install
npm run dev
```

## 关键文档

- `PROJECT_CONSTITUTION.md`：最高优先级产品口径
- `DEVELOPMENT_GUIDE.md`：开发与验证规则
- `MIGRATION_PLAN_AND_PROGRESS.md`：迁移进度
- `game_docs/core/design.md`：核心设计说明
- `game_docs/core/diary.md`：日记与 UI 流程
- `game_docs/core/event_pool.md`：事件协议和设计参考

## 常用验证

```powershell
cd "E:\60s like\godot"
dotnet build .\DeepSea.csproj -v:minimal /nr:false
godot --headless --path . --script res://tools/check_scenes.gd
```

## 策划调参入口

- `godot/tuning/balance.json`：策划主入口。可改初始物资数量、基础代谢间隔、探索回报、目标结局天数和随机故事线主题要求。
- `godot/tuning/README.md`：每个字段的中文说明。
- `game_docs/core/design.md`：玩法口径和数值设计说明。

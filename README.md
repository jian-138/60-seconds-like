# 海平面上升一万米，但是学校没说放假

## 🎮 [点击下载轻量版游戏 60s.html](https://github.com/jian-138/60-seconds-like/raw/refs/heads/main/60s.html)

**只下载一个 HTML 文件，双击就能启动。** 推荐使用 Chrome 或 Edge，无需安装 Godot、Node.js 或启动服务器。游玩需要联网和自己的 [DeepSeek API Key](https://platform.deepseek.com/api_keys)。

1. 点击上方下载链接，保存 `60s.html`（约 14 MB）。如果浏览器显示源码，按 **Ctrl + S**，保存时确认扩展名为 `.html`。
2. 双击打开文件，点击封面右上角的 **连接设置**，粘贴自己的 API Key，点击 **本页使用**。
3. 点击 **开始游戏**。继续之前的进度时，用同一浏览器打开原路径下的文件，重新配置密钥后点击 **读取存档**。

> [!IMPORTANT]
> 密钥只保留在当前页面的内存里，刷新或关闭后需重新输入。开局、每日事件和自拟方案会将相关游戏信息发送给 DeepSeek，按你的 API 账户计费。请勿把密钥写进 HTML 或上传到仓库。

## 轻量版玩法

2077 年，海景第一高中沉到海底。广播还在催早操，四位师生今天能分到多少水和食物，由你决定。每天翻开值日簿，安排配给和外出，再处理突发事件。点击人物照片查看状态，打开书包查看可用道具。

<details>
<summary>开发者 · 重新打包与测试轻量版</summary>

在仓库根目录执行以下命令，最后一步会生成或更新根目录的 `60s.html`。

```sh
npm ci
npm run check
npm test
node scripts/online.mjs
```

界面在 [Online.tsx](src/pages/Online.tsx)，联网逻辑在 [onlineStore.ts](src/store/onlineStore.ts)，本地结算在 [onlineRules.ts](src/lib/onlineRules.ts)。装有 Playwright 和 Chrome 时，可运行 `node scripts/check-online.cjs` 模拟事件生成与读档，无需真实密钥。

</details>

---

## Godot 版本

以下步骤只适用于 `godot/` 目录中的 Godot 工程。

### 运行 Godot 工程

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
cd godot
dotnet build .\DeepSea.csproj -v:minimal /nr:false
godot --path .
```

场景加载检查：

```powershell
cd godot
godot --headless --path . --script res://tools/check_scenes.gd
```

如果没有配置 API Key，新游戏或每日事件生成会停在可重试错误页；当前阶段不提供静默本地事件兜底。

## 当前玩法口径

- LLM 负责生成开局随机物品、随机宠物、每日事件、4 条随机故事线、日记润色和自由文本裁定。
- 本地 C# 规则层负责校验 JSON，并结算资源、角色、库存、探索、宠物、结局进度和阈值。
- 结局为 6 条线：全员死亡和宠物占领学校为固定结局，其余 4 条为每局随机故事线。
- 每日事件分类保留 `HYGIENE / TRADE / PET / DANGER / CHARACTER / ENDING`。
- `RESOURCE_PICK` 是正式交互类型，支持本地候选资源/物品和自由文本方案裁定。

## React Demo

以下命令运行早期 React Demo。要玩单文件轻量版，请使用本页顶部的下载链接。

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
cd godot
dotnet build .\DeepSea.csproj -v:minimal /nr:false
godot --headless --path . --script res://tools/check_scenes.gd
```

## 策划调参入口

- `godot/tuning/balance.json`：策划主入口。可改初始物资数量、基础代谢间隔、探索回报、目标结局天数和随机故事线主题要求。
- `godot/tuning/README.md`：每个字段的中文说明。
- `game_docs/core/design.md`：玩法口径和数值设计说明。

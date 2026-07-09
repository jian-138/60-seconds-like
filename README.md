# 60s like

深海校园生存题材项目。当前实现主线是 Godot 4.6 Mono；React + TypeScript + Vite 版本是早期 demo / 迁移参考。

权威产品口径见：

- `PROJECT_CONSTITUTION.md`
- `DEVELOPMENT_GUIDE.md`

当前阶段优先完成 LLM 版本：新游戏初始化、每日事件、随机结局线和自由文本裁定优先依赖 DeepSeek 风格 LLM 接口，但未来非 LLM 模式必须作为显式产品模式重新设计，不能使用静默兜底事件池。

## 环境变量

React demo 或 Web LLM 调试在项目根目录创建 `.env.local`：

```env
VITE_DEEPSEEK_API_KEY=your-deepseek-api-key
VITE_DEEPSEEK_MODEL=deepseek-v4-flash
VITE_DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
```

说明：

- `VITE_DEEPSEEK_API_KEY`：必填。缺失时无法开始或推进游戏。
- `VITE_DEEPSEEK_MODEL`：可选，默认 flash 系列
- `VITE_DEEPSEEK_BASE_URL`：可选，默认 `https://api.deepseek.com/v1`

## React demo 本地启动

```bash
npm install
npm run dev
```

## 游戏架构口径

- LLM 负责生成随机物品、随机宠物、每日事件、结局线、日记润色和自由文本裁定。
- 本地规则层负责校验 LLM JSON、修复可修复字段，并应用资源、角色、库存、探索、宠物和结局状态。
- Godot 主线使用“封面 / 加载 / 主场景 + 覆盖层 / 独立地图探索系统”的方向，不回退到多页面流程。
- `RESOURCE_PICK` 是正式交互类型：玩家可选择 Food/Water 或医疗箱/随机物资方向，也可提交自由文本方案交给 LLM 裁定；同一事件内不混合 Food/Water 与其他物资。

## 美术资产库

项目已预留统一的美术资产库目录：

- `public/art/backgrounds/`：游戏背景
- `public/art/characters/`：人物立绘
- `public/art/title/`：标题页
- `public/art/endings/`：结局页

程序侧索引文件：

- `src/data/artLibrary.ts`

建议流程：

- 把正式图片放进 `public/art/...`
- 在 `artLibrary` 中登记资源路径与备注
- 参考 `artLibraryTemplate` 新增正式条目

## 校验

```bash
npm run check
npm test
npm run build
```

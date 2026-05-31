# 60s like

深海校园生存题材的 React + TypeScript + Vite 项目，LLM 接入已统一为 DeepSeek 风格环境变量。

## 环境变量

在项目根目录创建 `.env.local`：

```env
VITE_DEEPSEEK_API_KEY=your-deepseek-api-key
VITE_DEEPSEEK_MODEL=deepseek-v4-flash
VITE_DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
```

说明：

- `VITE_DEEPSEEK_API_KEY`：必填
- `VITE_DEEPSEEK_MODEL`：可选，默认 `deepseek-v4-flash`
- `VITE_DEEPSEEK_BASE_URL`：可选，默认 `https://api.deepseek.com/v1`

## 本地启动

```bash
npm install
npm run dev
```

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
npm run build
npm test -- --run
```

## 美术资产库

把正式图片放在这个目录下，程序访问路径统一以 `/art/...` 开头。

目录约定：

- `backgrounds/`：游戏背景图
- `characters/`：人物立绘
- `title/`：标题页素材
- `endings/`：结局页素材

命名建议：

- 全部使用小写英文和中划线
- 推荐优先使用 `webp`
- 缩略图放在对应目录的 `thumbs/` 子目录

示例：

- `/art/backgrounds/bg-campus-exterior-day.webp`
- `/art/characters/char-laoma-default.webp`
- `/art/title/title-main.webp`
- `/art/endings/ending-vacation.webp`

程序侧索引文件：

- `src/data/artLibrary.ts`

你放入新素材后，可以把对应条目登记到 `artLibrary` 中，或先参考 `artLibraryTemplate` 复制一份再改成正式资源。

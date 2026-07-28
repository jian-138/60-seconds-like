# Deep Sea High School — Godot 4 + C# 项目

## 项目概览

深海校园生存文字游戏（类「60 Seconds!」），从 React/TypeScript 迁移至 Godot 4.6 + C#。目标是 Steam + 移动端发布。

## 项目结构

```
godot/
├── project.godot              # 主场景入口 cover_screen.tscn + 输入映射(move_*)
├── DeepSea.csproj             # .NET 8, Godot 4.6.2
├── scenes/
│   ├── cover_screen.tscn      # 封面（新游戏/读档/重置）
│   ├── loading_screen.tscn    # 加载过渡（800ms最低+30s超时+错误面板）
│   ├── main_game.tscn         # 主游戏（HUD+角色卡片+6 Overlay）
│   ├── scavenge_scene.tscn    # 物资搜集（60s限时拖拽搜集）
│   └── Main.tscn              # Bootstrap 调试面板
├── scripts/
│   ├── types/                 # 类型定义
│   │   ├── GameTypes.cs       # 枚举 + GameStateData + GlobalResources + DayReport
│   │   ├── CharacterTypes.cs  # CharacterState + CharacterEffect
│   │   ├── EventTypes.cs      # EventChoice/ActiveEvent/NarrativeChain/FreeTextJudgement 等
│   │   └── ItemTypes.cs       # InventoryItem/PetState/ResourcePreservedState
│   ├── data/
│   │   └── BootstrapData.cs   # 静态数据（4角色/2宠物/固定结局槽位/Day1事件/物品构建）
│   ├── engine/                # 纯函数引擎（partial class, 无副作用）
│   │   ├── GameEngine.cs      # 常量+公共辅助(FormatResourceStock/GetMoodText/BuildDebugSnapshot)
│   │   ├── GameEngine.Create.cs     # CreateInitialGame
│   │   ├── GameEngine.Supply.cs     # ApplySupplySelection
│   │   ├── GameEngine.Expedition.cs # ApplyExpeditionPlan + ResolveExpedition
│   │   ├── GameEngine.Event.cs      # PickEventForState + ResolveEventChoice + ApplyChoiceEffects
│   │   ├── GameEngine.Diary.cs      # BuildDiaryReport + AdvanceDay
│   │   ├── GameEngine.FreeText.cs   # ApplyFreeTextJudgement + ResolveFreeTextJudgement
│   │   └── GameEngine.Clone.cs      # CloneState + 全部深拷贝辅助
│   ├── autoload/              # Godot Autoload 全局单例
│   │   ├── GameState.cs       # 游戏状态中枢（7 Signal + Screen状态机 + 异步LLM流程）
│   │   ├── LLMService.cs      # DeepSeek API（4个API + 配置读取）
│   │   ├── LLMService.Http.cs       # HttpClient 请求层
│   │   ├── LLMService.Json.cs       # JSON 提取/纠错（balanced bracket/尾逗号/snake_case容错）
│   │   ├── LLMService.Normalize.cs  # 事件归一化 + 类型强制（Coerce*/Parse*）
│   │   ├── LLMService.Prompts.cs    # Prompt 模板构建
│   │   └── SaveManager.cs     # JSON 序列化存档（user://deepsea-save.json）
│   ├── scenes/
│   │   ├── CoverScreen.cs     # 封面控制器
│   │   ├── LoadingScreen.cs   # 加载过渡控制器
│   │   ├── MainGame.cs        # 主场景控制器（HUD+角色+Overlay路由，已提取 Overlay Refresh）
│   │   ├── Bootstrap.cs       # 调试面板
│   │   ├── ScavengeScene.cs   # 物资搜集主控（倒计时+收集+GameState集成）
│   │   ├── PlayerCharacter.cs # 键盘移动角色（Input.GetVector）
│   │   └── CollectibleItem.cs # 可拖拽物品（Area2D鼠标交互）
│   └── ui/
│       └── overlays/          # Overlay 刷新逻辑（从 MainGame 提取）
│           ├── DiaryOverlay.cs
│           ├── BagOverlay.cs
│           ├── SupplyOverlay.cs
│           ├── ExpeditionOverlay.cs
│           ├── EventOverlay.cs
│           └── GameOverOverlay.cs
└── assets/art/                # 美术素材（已从原项目 public/art/ 迁移）
    ├── backgrounds/background.png
    ├── characters/AllCharactor.png + extracted/ (4角色头像)
    ├── endings/ending.png
    └── title/title.png
```

## 架构核心

### Signal 通信
```
GameState ──StateChanged──→ MainGame.RefreshAll()
          ──ScreenChanged─→ CoverScreen/LoadingScreen 切场景
          ──LoadingFailed─→ LoadingScreen 显示错误
```

### 数据流
```
用户操作 → 场景脚本 → GameState.方法 → GameEngine.纯函数 → 状态更新
                                              ↓
                               GameState.EmitSignal(StateChanged)
                                              ↓
                               MainGame.RefreshAll() UI刷新
```

### Screen 状态机
```
cover → (新游戏/读档) → loading → (成功) → main → (返回) → cover
                       loading → (失败) → loading(错误面板)
```

## C# 编码约定

### GetNode 路径
使用相对路径从根节点出发，如：
```csharp
GetNode<Label>("HudBar/HudVBox/TopRow/TitleVBox/DayLabel");
```

### Signal 声明
```csharp
[Signal] public delegate void StateChangedEventHandler();
// 发出: EmitSignal(SignalName.StateChanged);
```

### 深拷贝
GameEngine 纯函数需要不可变语义，通过 `GameEngine.CloneState()` 复制整个 GameStateData。

### partial class
GameEngine 按职责拆分为 7 个 partial 文件，LLMService 拆分为 5 个。新增方法按职责放入对应文件。

## 游戏机制速查

| 常量 | 值 |
|---|---|
| MAX_STAT | 6 |
| MAX_MOOD | 3 |
| MAX_RESOURCE | 10 |
| PET_THRESHOLD | 100 |
| ENDING_THRESHOLD | 10 |
| RESOURCE_PORTIONS_PER_PACK | 3 |

### 角色
- teacher_biology (顾迟): 生物老师兼班主任；生物任务提高生物、水源和食物事件判断成功率
- teacher_chinese (韩知微): 语文老师；语文任务提高文字、广播和记录事件的线索识别率
- student_1 (沈遥): 学习任务 75% 概率使学术进度额外 +1
- student_2 (马腾): 探索任务 50% 概率使本次物资收获增加 50%
- student_3 (林小渔): 信息任务提高广播、监听和外界线索质量
- student_4 (周默): 分配资源时 25% 概率本次资源不消耗

### 5 阶段循环
diary → supply → expedition → event → (advance day → diary)

### 6 结局槽位
固定失败结局：全员死亡（全校变成海景房）。
固定宠物结局：已解锁本局随机宠物，并且 Food 与 Water 均超过 7 罐，连续保持 5 天后触发宠物占领学校。
随机结局：每局开局生成 4 条故事线，使用 story_1~story_4 作为稳定 key；每条完成 4 个对应前置 `ENDING` 事件后触发。

### LLM 集成
- DeepSeek API: `deepseek-chat` (可通过环境变量 DEEPSEEK_MODEL 覆盖)
- 3 个核心 API: GenerateInitialLoadout / GenerateDayEvent / JudgeFreeText
- JSON 纠错: balanced bracket extraction + markdown code fence 剥离 + snake_case 容错
- 重试: 2 次尝试，第二次降温度 + forceJsonObject

## 常用命令

```bash
dotnet build          # 编译 C# 代码
dotnet test           # 运行 xUnit 测试（待添加）
```

Godot 编辑器: `E:\Godot_v4.6.2-stable_mono_win64\Godot_v4.6.2-stable_mono_win64\Godot_v4.6.2-stable_mono_win64.exe`
打开项目: Import → `E:\60s like\godot\project.godot` → F5 运行

## 环境变量
- `DEEPSEEK_API_KEY` — API Key（已配置）
- `DEEPSEEK_MODEL` — 模型名（默认 deepseek-chat，已设为 deepseek-v4-flash）
- `DEEPSEEK_BASE_URL` — API 地址（默认 https://api.deepseek.com/v1）

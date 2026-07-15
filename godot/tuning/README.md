# 策划调参说明

策划优先改这个目录里的 `balance.json`。改完后重启游戏测试即可。

## 字段说明

### initialItems

- `generatedPoolSize`：LLM 开局生成的随机物资池数量。
- `ownedMin` / `ownedMax`：玩家开局实际拥有的随机物资数量范围。

当前口径：生成 12 个，开局拥有 8-12 个。

### metabolism

- `intervalDays`：基础代谢扣减间隔。

当前口径：`2` 表示每两天扣一次，默认第 2、4、6... 天扣。

### expeditionRewards

- `foodMin` / `foodMax`：普通角色探索成功带回的食物范围。
- `waterMin` / `waterMax`：普通角色探索成功带回的饮水范围。
- `tiezhuFoodBonus` / `tiezhuWaterBonus`：王铁柱探索成功时额外奖励。

当前口径：普通角色食物 1-5、饮水 0-3；王铁柱食物 2-6、饮水 1-4。

### pacing

- `targetEndingDayMin` / `targetEndingDayMax`：期望达成结局的大概天数，用于提示 LLM 生成故事线节奏。

当前口径：20-25 天。

### endingTheme

- `requirement`：随机故事线的主题要求。
- `examples`：给 LLM 的主题示例词。

当前口径：结局走向必须和高考强相关。

## 注意

- 这里是策划调参入口；不要直接改 `scripts/` 下的 C# 文件。
- JSON 不支持注释，说明写在本文件里。
- 改坏 JSON 时，程序会使用代码里的默认值，并在控制台输出 `[Balance]` 错误。

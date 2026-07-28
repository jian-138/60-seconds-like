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
- `maTengBonusChance`：马腾执行探索任务时触发额外收获的概率。
- `maTengRewardMultiplier`：马腾触发额外收获时，食物和饮水奖励的倍率。

当前口径：普通角色食物 1-5、饮水 0-3；马腾有 50% 概率使本次探索收获增加 50%。

### supply

- `zhouMoPreserveChance`：给周默分配资源时，本次资源实际不消耗的概率。

当前口径：25%。

### pacing

- `targetEndingDayMin` / `targetEndingDayMax`：期望达成结局的大概天数，用于提示 LLM 生成故事线节奏。
- `storyHookForceDay`：若此前没有随机故事线推进，最晚从这一天开始要求事件带故事线牵引。
- `endingMainPoolStartDay`：随机故事线 `ENDING` 推进事件进入主节奏的起始天数。
- `endingEventCadenceDays`：本地强引导 `ENDING` 推进事件的间隔天数。
- `endingEventProgressDelta`：每次有效 `ENDING` 推进事件给目标故事线增加的进度。

当前口径：20-25 天。

### endingTheme

- `requirement`：随机故事线的主题要求。
- `examples`：给 LLM 的主题示例词。

当前口径：结局走向必须和高考强相关。

## 注意

- 这里是策划调参入口；不要直接改 `scripts/` 下的 C# 文件。
- JSON 不支持注释，说明写在本文件里。
- 改坏 JSON 时，程序会使用代码里的默认值，并在控制台输出 `[Balance]` 错误。

### study

学习系统调参入口。人物姓名和人设不在这里配置，本块只管数值。

- `dailyMaterialsDefault`：默认每日复习资料点。
- `dailyMaterialsBiology`：选择生物老师时每日复习资料点。
- `dailyMaterialsChinese`：选择语文老师时每日复习资料点。
- `maxMaterialsPerStudent`：单名学生每天最多分配资料点。
- `studyBaseReview`：学生选择 Study 时的基础复习进度。
- `shenYaoBonusChance`：沈遥执行 Study 时触发额外学术进度的概率。
- `shenYaoBonusProgress`：沈遥触发学习加成时额外增加的学术进度。
- `materialReview`：Study 状态下每点资料增加的复习进度。
- `exploreMaterialReview`：Explore 状态下每点资料的低效率复习收益。
- `studyFatigueGain`：Study 增加的疲劳。
- `restFatigueRecovery` / `restMoodGain`：Rest 降低疲劳和增加心态的幅度。
- `tutoringReview` / `tutoringConfidence` / `tutoringFatigue`：一对一教学收益与疲劳。
- `biologyFieldReview`：生物考察指导的探索者成功归来后的额外复习进度。
- `biologyRiskBonus`：生物考察指导的探索风险修正，负数表示降低风险。
- `biologyRewardBonus`：生物考察指导的探索奖励修正。
- `chineseClassReview` / `chineseClassMood`：语文老师班务/校内生活加成。
- `examIntervalDays`：周考间隔。
- `jointExamIntervalDays`：联考间隔。
- `examTargetDay7` / `examTargetDay14` / `examTargetDay21Plus`：不同阶段考试目标分。
- `poorScoreBelowTargetBy`：单名学生低于目标多少分视为过差。
- `classPoorBelowTargetBy`：班级均分低于目标多少分计入连续过差。
- `classroomLockDays`：周考过差后的禁探索天数。
- `jointRewardFood` / `jointRewardWater`：联考高分但无未拥有随机物资时的替代奖励。
- `consecutivePoorWeeksForExile`：连续几周班级过差后触发强制放逐。
- `scoreRandomMin` / `scoreRandomMax`：考试分数随机修正范围。

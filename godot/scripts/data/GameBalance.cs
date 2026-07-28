using System.Text.Json;
using Godot;

namespace DeepSea.Data;

public static class GameBalance
{
    private const string ConfigPath = "res://tuning/balance.json";
    private static BalanceConfig? _config;

    public static int InitialOwnedItemMin => Config.InitialItems.OwnedMin;
    public static int InitialOwnedItemMax => Math.Max(InitialOwnedItemMin, Config.InitialItems.OwnedMax);
    public static int InitialGeneratedItemPoolSize => Math.Max(InitialOwnedItemMax, Config.InitialItems.GeneratedPoolSize);

    public static int MetabolismIntervalDays => Math.Max(1, Config.Metabolism.IntervalDays);

    public static int ExpeditionFoodMin => Config.ExpeditionRewards.FoodMin;
    public static int ExpeditionFoodMax => Math.Max(ExpeditionFoodMin, Config.ExpeditionRewards.FoodMax);
    public static int ExpeditionWaterMin => Config.ExpeditionRewards.WaterMin;
    public static int ExpeditionWaterMax => Math.Max(ExpeditionWaterMin, Config.ExpeditionRewards.WaterMax);
    public static double MaTengExpeditionBonusChance => Math.Clamp(Config.ExpeditionRewards.MaTengBonusChance, 0, 1);
    public static double MaTengExpeditionRewardMultiplier => Math.Max(1, Config.ExpeditionRewards.MaTengRewardMultiplier);
    public static int TradeRewardMin => Math.Max(1, Config.Trade.RewardMin);
    public static int TradeRewardMax => Math.Max(TradeRewardMin, Config.Trade.RewardMax);
    public static int TradeReliefThreshold => Math.Max(0, Config.Trade.ReliefThreshold);
    public static int TradeReliefAmount => Math.Max(1, Config.Trade.ReliefAmount);
    public static double MysteryMerchantNoExchangeChance => Math.Clamp(Config.Trade.MysteryNoExchangeChance, 0, 1);
    public static double MysteryMerchantResourceChance => Math.Clamp(Config.Trade.MysteryResourceChance, 0, 1);
    public static int SeaMonsterStartDay => Math.Max(1, Config.Danger.SeaMonsterStartDay);
    public static double SeaMonsterBaseChance => Math.Clamp(Config.Danger.SeaMonsterBaseChance, 0, 1);
    public static double SeaMonsterChanceStep => Math.Clamp(Config.Danger.SeaMonsterChanceStep, 0, 1);
    public static int SeaMonsterChancePeriodDays => Math.Max(1, Config.Danger.SeaMonsterChancePeriodDays);

    public static int TargetEndingDayMin => Config.Pacing.TargetEndingDayMin;
    public static int TargetEndingDayMax => Math.Max(TargetEndingDayMin, Config.Pacing.TargetEndingDayMax);
    public static int StoryHookForceDay => Math.Max(1, Config.Pacing.StoryHookForceDay);
    public static int EndingMainPoolStartDay => Math.Max(1, Config.Pacing.EndingMainPoolStartDay);
    public static int EndingEventCadenceDays => Math.Max(1, Config.Pacing.EndingEventCadenceDays);
    public static int EndingEventProgressDelta => Math.Max(1, Config.Pacing.EndingEventProgressDelta);

    public static string EndingThemeRequirement => Config.EndingTheme.Requirement;
    public static string EndingThemeExamples => string.Join("、", Config.EndingTheme.Examples.Where(e => !string.IsNullOrWhiteSpace(e)));

    public static int StudyDailyMaterialsDefault => Math.Max(0, Config.Study.DailyMaterialsDefault);
    public static int StudyDailyMaterialsBiology => Math.Max(0, Config.Study.DailyMaterialsBiology);
    public static int StudyDailyMaterialsChinese => Math.Max(0, Config.Study.DailyMaterialsChinese);
    public static int StudyMaxMaterialsPerStudent => Math.Max(0, Config.Study.MaxMaterialsPerStudent);
    public static int StudyBaseReview => Config.Study.StudyBaseReview;
    public static double ShenYaoStudyBonusChance => Math.Clamp(Config.Study.ShenYaoBonusChance, 0, 1);
    public static int ShenYaoStudyBonusProgress => Math.Max(0, Config.Study.ShenYaoBonusProgress);
    public static int StudyMaterialReview => Config.Study.MaterialReview;
    public static int StudyExploreMaterialReview => Config.Study.ExploreMaterialReview;
    public static int StudyFatigueGain => Config.Study.StudyFatigueGain;
    public static int StudyRestFatigueRecovery => Math.Max(0, Config.Study.RestFatigueRecovery);
    public static int StudyRestMoodGain => Config.Study.RestMoodGain;
    public static int StudyTutoringReview => Config.Study.TutoringReview;
    public static int StudyTutoringConfidence => Config.Study.TutoringConfidence;
    public static int StudyTutoringFatigue => Config.Study.TutoringFatigue;
    public static int StudyBiologyFieldReview => Config.Study.BiologyFieldReview;
    public static double StudyBiologyRiskBonus => Config.Study.BiologyRiskBonus;
    public static int StudyBiologyRewardBonus => Config.Study.BiologyRewardBonus;
    public static int StudyChineseClassReview => Config.Study.ChineseClassReview;
    public static int StudyChineseClassMood => Config.Study.ChineseClassMood;
    public static int StudyExamIntervalDays => Math.Max(1, Config.Study.ExamIntervalDays);
    public static int StudyJointExamIntervalDays => Math.Max(1, Config.Study.JointExamIntervalDays);
    public static int StudyExamTargetDay7 => Config.Study.ExamTargetDay7;
    public static int StudyExamTargetDay14 => Config.Study.ExamTargetDay14;
    public static int StudyExamTargetDay21Plus => Config.Study.ExamTargetDay21Plus;
    public static int StudyPoorScoreBelowTargetBy => Math.Max(0, Config.Study.PoorScoreBelowTargetBy);
    public static int StudyClassPoorBelowTargetBy => Math.Max(0, Config.Study.ClassPoorBelowTargetBy);
    public static int StudyClassroomLockDays => Math.Max(1, Config.Study.ClassroomLockDays);
    public static int StudyJointRewardFood => Math.Max(0, Config.Study.JointRewardFood);
    public static int StudyJointRewardWater => Math.Max(0, Config.Study.JointRewardWater);
    public static int StudyConsecutivePoorWeeksForExile => Math.Max(1, Config.Study.ConsecutivePoorWeeksForExile);
    public static int StudyScoreRandomMin => Math.Min(Config.Study.ScoreRandomMin, Config.Study.ScoreRandomMax);
    public static int StudyScoreRandomMax => Math.Max(Config.Study.ScoreRandomMin, Config.Study.ScoreRandomMax);
    public static double ZhouMoSupplyPreserveChance => Math.Clamp(Config.Supply.ZhouMoPreserveChance, 0, 1);

    private static BalanceConfig Config => _config ??= LoadConfig();

    private static BalanceConfig LoadConfig()
    {
        try
        {
            if (!Godot.FileAccess.FileExists(ConfigPath)) return BalanceConfig.Default();
            using var file = Godot.FileAccess.Open(ConfigPath, Godot.FileAccess.ModeFlags.Read);
            var text = file.GetAsText();
            var config = JsonSerializer.Deserialize<BalanceConfig>(text, JsonOptions());
            return config ?? BalanceConfig.Default();
        }
        catch (Exception ex)
        {
            GD.PrintErr($"[Balance] Failed to load {ConfigPath}: {ex.Message}");
            return BalanceConfig.Default();
        }
    }

    private static JsonSerializerOptions JsonOptions() => new()
    {
        PropertyNameCaseInsensitive = true,
        ReadCommentHandling = JsonCommentHandling.Skip,
        AllowTrailingCommas = true,
    };

    private sealed class BalanceConfig
    {
        public InitialItemsConfig InitialItems { get; set; } = new();
        public MetabolismConfig Metabolism { get; set; } = new();
        public ExpeditionRewardsConfig ExpeditionRewards { get; set; } = new();
        public TradeConfig Trade { get; set; } = new();
        public DangerConfig Danger { get; set; } = new();
        public SupplyConfig Supply { get; set; } = new();
        public PacingConfig Pacing { get; set; } = new();
        public EndingThemeConfig EndingTheme { get; set; } = new();
        public StudyConfig Study { get; set; } = new();

        public static BalanceConfig Default() => new();
    }

    private sealed class InitialItemsConfig
    {
        public int GeneratedPoolSize { get; set; } = 12;
        public int OwnedMin { get; set; } = 8;
        public int OwnedMax { get; set; } = 12;
    }

    private sealed class MetabolismConfig
    {
        public int IntervalDays { get; set; } = 2;
    }

    private sealed class ExpeditionRewardsConfig
    {
        public int FoodMin { get; set; } = 1;
        public int FoodMax { get; set; } = 5;
        public int WaterMin { get; set; } = 0;
        public int WaterMax { get; set; } = 3;
        public double MaTengBonusChance { get; set; } = 0.5;
        public double MaTengRewardMultiplier { get; set; } = 1.5;
    }

    private sealed class SupplyConfig
    {
        public double ZhouMoPreserveChance { get; set; } = 0.25;
    }

    private sealed class TradeConfig
    {
        public int RewardMin { get; set; } = 2;
        public int RewardMax { get; set; } = 4;
        public int ReliefThreshold { get; set; } = 8;
        public int ReliefAmount { get; set; } = 4;
        public double MysteryNoExchangeChance { get; set; } = 0.25;
        public double MysteryResourceChance { get; set; } = 0.5;
    }

    private sealed class DangerConfig
    {
        public int SeaMonsterStartDay { get; set; } = 40;
        public double SeaMonsterBaseChance { get; set; } = 0.10;
        public double SeaMonsterChanceStep { get; set; } = 0.03;
        public int SeaMonsterChancePeriodDays { get; set; } = 10;
    }

    private sealed class PacingConfig
    {
        public int TargetEndingDayMin { get; set; } = 20;
        public int TargetEndingDayMax { get; set; } = 25;
        public int StoryHookForceDay { get; set; } = 10;
        public int EndingMainPoolStartDay { get; set; } = 11;
        public int EndingEventCadenceDays { get; set; } = 3;
        public int EndingEventProgressDelta { get; set; } = 2;
    }

    private sealed class EndingThemeConfig
    {
        public string Requirement { get; set; } = "随机故事线必须和高考强相关";
        public List<string> Examples { get; set; } = new()
        {
            "准考证",
            "监考老师",
            "模拟考",
            "分数线",
            "志愿填报",
            "考场广播",
            "教务处通知",
        };
    }

    private sealed class StudyConfig
    {
        public int DailyMaterialsDefault { get; set; } = 6;
        public int DailyMaterialsBiology { get; set; } = 5;
        public int DailyMaterialsChinese { get; set; } = 7;
        public int MaxMaterialsPerStudent { get; set; } = 4;
        public int StudyBaseReview { get; set; } = 5;
        public double ShenYaoBonusChance { get; set; } = 0.75;
        public int ShenYaoBonusProgress { get; set; } = 1;
        public int MaterialReview { get; set; } = 3;
        public int ExploreMaterialReview { get; set; } = 1;
        public int StudyFatigueGain { get; set; } = 1;
        public int RestFatigueRecovery { get; set; } = 2;
        public int RestMoodGain { get; set; } = 1;
        public int TutoringReview { get; set; } = 8;
        public int TutoringConfidence { get; set; } = 1;
        public int TutoringFatigue { get; set; } = 1;
        public int BiologyFieldReview { get; set; } = 6;
        public double BiologyRiskBonus { get; set; } = -0.1;
        public int BiologyRewardBonus { get; set; } = 1;
        public int ChineseClassReview { get; set; } = 2;
        public int ChineseClassMood { get; set; } = 1;
        public int ExamIntervalDays { get; set; } = 7;
        public int JointExamIntervalDays { get; set; } = 14;
        public int ExamTargetDay7 { get; set; } = 50;
        public int ExamTargetDay14 { get; set; } = 60;
        public int ExamTargetDay21Plus { get; set; } = 70;
        public int PoorScoreBelowTargetBy { get; set; } = 15;
        public int ClassPoorBelowTargetBy { get; set; } = 10;
        public int ClassroomLockDays { get; set; } = 7;
        public int JointRewardFood { get; set; } = 2;
        public int JointRewardWater { get; set; } = 2;
        public int ConsecutivePoorWeeksForExile { get; set; } = 2;
        public int ScoreRandomMin { get; set; } = -5;
        public int ScoreRandomMax { get; set; } = 5;
    }
}

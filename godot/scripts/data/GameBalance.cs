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
    public static int TiezhuExpeditionFoodBonus => Config.ExpeditionRewards.TiezhuFoodBonus;
    public static int TiezhuExpeditionWaterBonus => Config.ExpeditionRewards.TiezhuWaterBonus;

    public static int TargetEndingDayMin => Config.Pacing.TargetEndingDayMin;
    public static int TargetEndingDayMax => Math.Max(TargetEndingDayMin, Config.Pacing.TargetEndingDayMax);

    public static string EndingThemeRequirement => Config.EndingTheme.Requirement;
    public static string EndingThemeExamples => string.Join("、", Config.EndingTheme.Examples.Where(e => !string.IsNullOrWhiteSpace(e)));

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
        public PacingConfig Pacing { get; set; } = new();
        public EndingThemeConfig EndingTheme { get; set; } = new();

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
        public int TiezhuFoodBonus { get; set; } = 1;
        public int TiezhuWaterBonus { get; set; } = 1;
    }

    private sealed class PacingConfig
    {
        public int TargetEndingDayMin { get; set; } = 20;
        public int TargetEndingDayMax { get; set; } = 25;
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
}

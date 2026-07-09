using DeepSea.Data;
using DeepSea.Types;

namespace DeepSea.Engine;

public static partial class GameEngine
{
    public static NarrativeChain CreateNarrativeChain(FreeTextChainInfo chainInfo, GameStateData state, string? playerInput = null, string? endingKey = null) => new()
    {
        Active = true,
        ArcId = chainInfo.ArcId,
        DayStarted = state.Day,
        Theme = chainInfo.Theme,
        CurrentDay = 1,
        MaxDays = chainInfo.MaxDays,
        EndingKey = endingKey,
        TriggeredByFreeText = !string.IsNullOrWhiteSpace(playerInput),
        PlayerInput = playerInput,
    };

    public static GameStateData ApplyFreeTextJudgement(GameStateData state, FreeTextJudgement judgement, string playerInput)
    {
        var next = CloneState(state);
        next.Ui.FreeTextJudgement = CloneFreeTextJudgement(judgement);

        if (judgement.SideEffects.ResourceDelta.TryGetValue("food", out var fd))
            next.Resources.Food = ClampResource(next.Resources.Food + fd);
        if (judgement.SideEffects.ResourceDelta.TryGetValue("water", out var wd))
            next.Resources.Water = ClampResource(next.Resources.Water + wd);

        foreach (var effect in judgement.SideEffects.CharacterEffects) ApplyCharacterEffect(next.Characters, effect);
        next.Characters.ForEach(NormalizeCharacter);

        if (judgement.TriggersChain && judgement.Chain is not null)
            next.NarrativeChain = CreateNarrativeChain(judgement.Chain, state, playerInput, PickRandomStorylineKey(next));

        return next;
    }

    public static GameStateData ResolveFreeTextJudgement(GameStateData state, string playerInput)
    {
        if (state.CurrentEvent is null || state.Ui.FreeTextJudgement is null) return state;

        var applied = ApplyFreeTextJudgement(state, state.Ui.FreeTextJudgement, playerInput);
        var historyEntry = new EventHistory
        {
            Day = state.Day, EventId = state.CurrentEvent.Id,
            Category = state.CurrentEvent.Category, InteractionType = state.CurrentEvent.InteractionType,
            Title = state.CurrentEvent.Title, ChoiceId = "free_text", Result = state.Ui.FreeTextJudgement.Narrative,
        };

        applied.Day += 1;
        applied.CurrentEvent = null;
        applied.History.Add(historyEntry);
        applied.Ui.FreeTextJudgement = null;
        return BuildDiaryReport(applied, historyEntry);
    }

    private static string? PickRandomStorylineKey(GameStateData state)
    {
        var keys = state.EndingLines
            .Where(e => !e.Fixed)
            .Select(e => e.Key)
            .Where(k => state.Endings.ContainsKey(k))
            .ToList();
        if (keys.Count == 0) return null;
        return keys[Random.Shared.Next(keys.Count)];
    }
}

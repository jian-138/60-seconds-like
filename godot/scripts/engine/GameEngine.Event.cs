using DeepSea.Data;
using DeepSea.Types;

namespace DeepSea.Engine;

public static partial class GameEngine
{
    public static ActiveEvent? PickEventForState(GameStateData state)
    {
        var fixedEnding = PickFixedEndingEvent(state);
        if (fixedEnding is not null) return fixedEnding;

        if (state.Day == 1 && state.History.Count == 0)
            return PrepareEventChoices(state, BootstrapData.BuildFixedDay1Event());

        // PendingDayEvent must be provided by caller; GameState.EnterEventPhase handles this.
        return null;
    }

    public static GameStateData ResolveEventChoice(GameStateData state, string choiceId)
    {
        if (state.CurrentEvent is null) return state;

        var choice = state.CurrentEvent.Choices.FirstOrDefault(c => c.Id == choiceId);
        if (choice is null || !string.IsNullOrWhiteSpace(GetChoiceDisabledReason(state, choice))) return state;

        var applied = ApplyChoiceEffects(state, choice);
        var historyResult = choice.Result;

        if (state.NarrativeChain?.Active == true)
        {
            if (choice.IsChainCorrect == false)
            {
                applied.NarrativeChain = null;
                historyResult = $"{choice.Result} 事件链当场断裂了。";
            }
            else if (state.NarrativeChain.CurrentDay >= state.NarrativeChain.MaxDays)
            {
                if (!string.IsNullOrWhiteSpace(state.NarrativeChain.EndingKey))
                {
                    var key = state.NarrativeChain.EndingKey!;
                    var currentEnding = applied.Endings.TryGetValue(key, out var s) ? s : 0;
                    applied.Endings[key] = ClampEnding(currentEnding + 2);
                }
                applied.NarrativeChain = null;
            }
            else
            {
                applied.NarrativeChain = CloneNarrativeChain(state.NarrativeChain);
                applied.NarrativeChain!.CurrentDay += 1;
            }
        }

        var historyEntry = new EventHistory
        {
            Day = state.Day, EventId = state.CurrentEvent.Id,
            Category = state.CurrentEvent.Category, InteractionType = state.CurrentEvent.InteractionType,
            Title = state.CurrentEvent.Title, ChoiceId = choice.Id, Result = historyResult,
            InventoryConsumed = choice.InventoryRemove.Take(4).ToList(),
        };

        if (state.CurrentEvent.Category == EventCategory.Ending)
            return BuildEndingGameOver(applied, historyEntry, state.CurrentEvent, choice.Result);

        applied.Day += 1;
        applied.CurrentEvent = null;
        applied.History.Add(historyEntry);
        return BuildDiaryReport(applied, historyEntry);
    }

    private static GameStateData ApplyChoiceEffects(GameStateData state, EventChoice choice)
    {
        var next = CloneState(state);

        if (choice.ConsumesResource == "food" && next.Resources.Food > 0) next.Resources.Food -= 1;
        if (choice.ConsumesResource == "water" && next.Resources.Water > 0) next.Resources.Water -= 1;
        if (choice.ConsumesResource == "medkit" && next.Resources.Medkit)
        {
            next.Resources.Medkit = false;
            SetInventoryOwnership(next.Inventory.Items, "医疗箱", false, "已消耗", state.Day, consumed: true);
        }
        if (choice.ConsumesResource == "trade_item")
        {
            var traded = GetTradeCandidates(next).FirstOrDefault();
            if (traded is not null)
                SetInventoryOwnership(next.Inventory.Items, traded.Name, false, "已交易", state.Day, consumed: true);
        }

        if (choice.ResourceDelta.TryGetValue("food", out var fd))
            next.Resources.Food = ClampResource(next.Resources.Food + fd);
        if (choice.ResourceDelta.TryGetValue("water", out var wd))
            next.Resources.Water = ClampResource(next.Resources.Water + wd);

        foreach (var effect in choice.CharacterEffects) ApplyCharacterEffect(next.Characters, effect);
        next.Characters = next.Characters.Select(CloneCharacter).ToList();
        next.Characters.ForEach(NormalizeCharacter);

        ApplyInventoryChanges(state, next.Inventory.Items, choice.InventoryAdd, choice.InventoryRemove);

        foreach (var delta in choice.EndingDelta)
        {
            if (!IsKnownEndingKey(next, delta.Key)) continue;
            var cur = next.Endings.TryGetValue(delta.Key, out var s) ? s : 0;
            next.Endings[delta.Key] = ClampEnding(cur + delta.Value);
        }

        foreach (var petDelta in choice.PetProgress)
        {
            var pet = next.Pets.FirstOrDefault(p => p.Id == petDelta.Key);
            if (pet is null) continue;
            pet.Progress += petDelta.Value;
            if (pet.Progress >= PetThreshold && !pet.Adopted)
            {
                pet.Adopted = true;
                pet.Progress = PetThreshold;
                foreach (var c in next.Characters.Where(c => c.State != CharacterLocation.Dead))
                {
                    c.Mood = MaxMood;
                    NormalizeCharacter(c);
                }
            }
        }

        if (next.Expedition is not null && choice.ExpeditionDelta is not null)
        {
            next.Expedition.RiskBonus += choice.ExpeditionDelta.RiskBonus ?? 0;
            next.Expedition.RewardBonus += choice.ExpeditionDelta.RewardBonus ?? 0;
            next.Expedition.ReturnDay += choice.ExpeditionDelta.ReturnDayDelta ?? 0;
        }

        return next;
    }

    private static ActiveEvent? PickFixedEndingEvent(GameStateData state)
    {
        EnsureEndingLines(state);
        var matched = state.Endings
            .Where(item => item.Value >= EndingThreshold)
            .OrderByDescending(item => item.Value)
            .FirstOrDefault();

        if (string.IsNullOrWhiteSpace(matched.Key)) return null;
        return PrepareEventChoices(state, BuildEndingEventForLine(state, matched.Key));
    }

    private static ActiveEvent BuildEndingEventForLine(GameStateData state, string key)
    {
        var line = GetEndingLine(state, key);
        if (key == BootstrapData.PetTakeoverEndingKey)
            return BootstrapData.BuildPetTakeoverEndingTemplate(line);

        return new ActiveEvent
        {
            Id = $"ending_{key}",
            Category = EventCategory.Ending,
            InteractionType = InteractionType.None,
            Title = string.IsNullOrWhiteSpace(line.FinalTitle) ? $"《{line.Name}》" : line.FinalTitle,
            Description = string.IsNullOrWhiteSpace(line.FinalNarrative)
                ? $"{line.Theme} 这条故事线抵达了终点。"
                : line.FinalNarrative,
            Tags = new List<string> { "结局", "故事线", line.Name },
            Choices = new List<EventChoice>
            {
                new()
                {
                    Id = "continue",
                    Label = "写进校史",
                    Result = string.IsNullOrWhiteSpace(line.FinalNarrative)
                        ? $"{line.Name} 成为了这所学校的最终注脚。"
                        : line.FinalNarrative,
                },
            },
        };
    }

    private static ActiveEvent PrepareEventChoices(GameStateData state, ActiveEvent activeEvent) => new()
    {
        Id = activeEvent.Id, Title = activeEvent.Title, Description = activeEvent.Description,
        Category = activeEvent.Category, InteractionType = activeEvent.InteractionType,
        Tags = new List<string>(activeEvent.Tags),
        Choices = activeEvent.Choices.Select(c =>
        {
            var next = CloneEventChoice(c);
            next.DisabledReason = GetChoiceDisabledReason(state, next);
            return next;
        }).ToList(),
    };

    private static GameStateData BuildEndingGameOver(GameStateData applied, EventHistory historyEntry, ActiveEvent active, string result)
    {
        var ending = GetEndingLabel(active);
        applied.CurrentEvent = null;
        applied.Phase = GamePhase.GameOver;
        applied.CurrentEnding = ending;
        applied.History.Add(historyEntry);
        applied.Report = new DayReport
        {
            Day = applied.Day, Title = ending, Summary = result,
            Highlights = new List<string> { result, "深海广播把这件事写进了学校最后一份通报。" },
        };
        applied.Ui.ActiveOverlay = GameOverlay.GameOver;
        applied.Ui.HasUnreadDiary = false;
        applied.Ui.DiaryEnhanced = null;
        applied.Ui.EventEnhanced = null;
        return applied;
    }

    private static string GetEndingLabel(ActiveEvent active) => active.Id switch
    {
        "ending_pet_takeover" => "《宠物占领学校》",
        _ => active.Title,
    };

    private static EndingLineState GetEndingLine(GameStateData state, string key)
    {
        EnsureEndingLines(state);
        return state.EndingLines.FirstOrDefault(e => e.Key == key)
            ?? new EndingLineState
            {
                Key = key,
                Name = key,
                Theme = "一条尚未命名的故事线抵达终点。",
                FinalTitle = $"《{key}》",
                FinalNarrative = "这条故事线抵达了终点。",
            };
    }

    private static void EnsureEndingLines(GameStateData state)
    {
        if (state.EndingLines.Count == 0)
            state.EndingLines = BootstrapData.BuildDefaultEndingLines();

        foreach (var line in state.EndingLines)
            if (!state.Endings.ContainsKey(line.Key))
                state.Endings[line.Key] = 0;

        var validKeys = state.EndingLines.Select(e => e.Key).ToHashSet();
        foreach (var oldKey in state.Endings.Keys.Where(k => !validKeys.Contains(k)).ToList())
            state.Endings.Remove(oldKey);
    }

    private static bool IsKnownEndingKey(GameStateData state, string key)
    {
        EnsureEndingLines(state);
        return state.EndingLines.Any(e => e.Key == key);
    }
}

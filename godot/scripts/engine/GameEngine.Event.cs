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
            return PrepareEventForState(state, BootstrapData.BuildFixedDay1Event(state.SelectedTeacherType));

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

        if (NormalizeEventVariant(state.CurrentEvent.Variant) == "SEA_MONSTER" && choice.Id == "sea-monster-no-solution")
        {
            applied.History.Add(historyEntry);
            return BuildAllDeadGameOver(applied);
        }

        if (IsFinalEndingEvent(state.CurrentEvent))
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
            var traded = choice.InventoryRemove
                .Select(name => next.Inventory.Items.FirstOrDefault(i => i.Name == name && IsItemAvailable(i)))
                .FirstOrDefault(i => i is not null)
                ?? GetTradeCandidates(next).FirstOrDefault();
            if (traded is not null)
                SetInventoryOwnership(next.Inventory.Items, traded.Name, false, "已交易", state.Day, consumed: true);
        }
        if (choice.InventoryRemove.Any(IsMedicalItemName))
            next.Resources.Medkit = false;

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
            if (pet.Progress >= PetThreshold && !pet.Adopted && !pet.Lost)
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

        if (!string.IsNullOrWhiteSpace(choice.SacrificePetId))
        {
            var pet = next.Pets.FirstOrDefault(p => p.Id == choice.SacrificePetId && p.Adopted && !p.Lost);
            if (pet is not null)
            {
                pet.Adopted = false;
                pet.Lost = true;
                pet.Progress = 0;
            }
        }

        if (!string.IsNullOrWhiteSpace(choice.SacrificeCharacterId))
        {
            var character = next.Characters.FirstOrDefault(c =>
                c.Id == choice.SacrificeCharacterId &&
                c.IsMutated &&
                c.State != CharacterLocation.Dead);
            if (character is not null)
            {
                character.State = CharacterLocation.Dead;
                character.Health = 0;
                character.Mood = 0;
                character.IsMutated = false;
                character.RemovalCause = RemovalCause.Sacrifice;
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
        return PrepareEventForState(state, BuildEndingEventForLine(state, matched.Key));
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

    public static ActiveEvent PrepareEventForState(GameStateData state, ActiveEvent activeEvent)
    {
        var prepared = new ActiveEvent
        {
            Id = activeEvent.Id,
            Title = activeEvent.Title,
            Description = activeEvent.Description,
            Category = activeEvent.Category,
            Variant = activeEvent.Variant,
            InteractionType = activeEvent.InteractionType,
            Tags = new List<string>(activeEvent.Tags),
            Choices = activeEvent.Choices.Select(CloneEventChoice).ToList(),
            Chain = activeEvent.Chain is null ? null : new ChainInfo
            {
                IsPartOfChain = activeEvent.Chain.IsPartOfChain,
                ArcId = activeEvent.Chain.ArcId,
                ArcTheme = activeEvent.Chain.ArcTheme,
                TotalEventsInArc = activeEvent.Chain.TotalEventsInArc,
            },
        };

        var forceEndingEvent = ShouldForceEndingEvent(state);
        if (forceEndingEvent)
        {
            prepared.Category = EventCategory.Ending;
            if (GetResourcePickItemCandidates(state).Count > 0)
                prepared.InteractionType = InteractionType.ResourcePick;
        }

        PrepareTradeChoices(prepared, state);
        PrepareResourcePickChoices(prepared, state);
        PrepareSeaMonsterChoices(prepared, state);
        PrepareInventoryRewardChoices(prepared, state);
        PrepareEndingProgress(prepared, state);
        PrepareStoryHookProgress(prepared, state);
        prepared.Choices = DeduplicateEventChoiceIds(prepared.Choices);

        foreach (var choice in prepared.Choices)
            choice.DisabledReason = GetChoiceDisabledReason(state, choice);

        return prepared;
    }

    public static bool ShouldForceStoryHook(GameStateData state) =>
        state.Day >= GameBalance.StoryHookForceDay && !HasRandomStoryProgress(state);

    public static bool ShouldForceEndingEvent(GameStateData state)
    {
        if (state.Day < GameBalance.EndingMainPoolStartDay) return false;
        if (PickEndingFocusKey(state) is null) return false;
        if (state.Day >= GameBalance.TargetEndingDayMax) return true;
        return (state.Day - GameBalance.EndingMainPoolStartDay) % GameBalance.EndingEventCadenceDays == 0;
    }

    public static string? PickEndingFocusKey(GameStateData state)
    {
        EnsureEndingLines(state);
        var candidates = state.EndingLines
            .Where(e => !e.Fixed)
            .Select(e => new { e.Key, Progress = state.Endings.TryGetValue(e.Key, out var p) ? p : 0 })
            .Where(e => e.Progress < EndingThreshold)
            .ToList();
        if (candidates.Count == 0) return null;

        var partial = candidates
            .Where(e => e.Progress > 0)
            .OrderByDescending(e => e.Progress)
            .ThenBy(e => e.Key)
            .FirstOrDefault();

        return partial?.Key ?? candidates.OrderBy(e => e.Key).First().Key;
    }

    private static void PrepareResourcePickChoices(ActiveEvent activeEvent, GameStateData state)
    {
        if (activeEvent.InteractionType != InteractionType.ResourcePick) return;
        if (activeEvent.Category == EventCategory.Trade) return;

        var itemCandidates = GetResourcePickItemCandidates(state).Take(3).ToList();
        if (ShouldUseItemResourcePick(activeEvent, itemCandidates.Count))
        {
            var seeds = activeEvent.Choices.Count > 0
                ? activeEvent.Choices
                : new List<EventChoice> { new() { Id = "resource_pick", Label = "使用物资", Result = "这件物资被派上了用场。" } };

            activeEvent.Choices = itemCandidates
                .Select((item, index) => BuildItemResourceChoice(activeEvent, seeds[index % seeds.Count], item, index))
                .ToList();
            return;
        }

        activeEvent.Choices = BuildBasicResourceChoices(activeEvent.Choices);
    }

    private static bool ShouldUseItemResourcePick(ActiveEvent activeEvent, int itemCandidateCount)
    {
        if (itemCandidateCount == 0) return false;
        if (activeEvent.Category is EventCategory.Ending or EventCategory.Trade or EventCategory.MapRelated or EventCategory.Danger or EventCategory.Character)
            return true;

        return activeEvent.Choices.Any(c =>
            !string.IsNullOrWhiteSpace(c.RequiredItem) ||
            c.InventoryRemove.Count > 0 ||
            c.ConsumesResource is null);
    }

    private static EventChoice BuildItemResourceChoice(ActiveEvent activeEvent, EventChoice seed, InventoryItem item, int index)
    {
        var choice = CloneEventChoice(seed);
        choice.Id = $"item-{item.Id}";
        choice.Label = activeEvent.Category switch
        {
            EventCategory.Trade => $"交换 {item.Name}",
            EventCategory.Ending => $"拿出 {item.Name}",
            _ => $"使用 {item.Name}",
        };
        choice.RequiredItem = item.Name;
        choice.ConsumesResource = item.Kind == "medical" ? "medkit" : null;
        choice.InventoryRemove = new List<string> { item.Name };
        choice.InventoryAdd = choice.InventoryAdd.Where(name => name != item.Name).ToList();
        choice.Result = string.IsNullOrWhiteSpace(choice.Result)
            ? $"{item.Name} 在这次事件里被真正派上了用场。"
            : choice.Result;
        if (activeEvent.Category == EventCategory.Trade &&
            !choice.ResourceDelta.ContainsKey("food") &&
            !choice.ResourceDelta.ContainsKey("water"))
        {
            choice.ResourceDelta["food"] = index % 2 == 0 ? 1 : 0;
            choice.ResourceDelta["water"] = index % 2 == 0 ? 0 : 1;
        }
        return choice;
    }

    private static List<EventChoice> BuildBasicResourceChoices(List<EventChoice> seeds)
    {
        var seedList = seeds.Count > 0
            ? seeds
            : new List<EventChoice> { new() { Id = "resource_pick", Label = "使用资源", Result = "你消耗了一份资源，暂时稳住局面。" } };
        var resources = new[] { "food", "water", "medkit" };
        return resources.Select((resource, index) =>
        {
            var choice = CloneEventChoice(seedList[index % seedList.Count]);
            choice.Id = $"resource-{resource}";
            choice.RequiredItem = null;
            choice.ConsumesResource = resource;
            choice.InventoryRemove.Clear();
            choice.Label = resource switch
            {
                "food" => "使用食物",
                "water" => "使用饮水",
                "medkit" => "使用医疗箱",
                _ => choice.Label,
            };
            return choice;
        }).ToList();
    }

    private static void PrepareTradeChoices(ActiveEvent activeEvent, GameStateData state)
    {
        if (activeEvent.Category != EventCategory.Trade) return;

        var variant = NormalizeEventVariant(activeEvent.Variant);
        if (variant == "TRADE_RELIEF_ROBBERY")
        {
            PrepareReliefRobbery(activeEvent, state);
            return;
        }
        if (variant == "TRADE_MYSTERY_MERCHANT")
        {
            PrepareMysteryMerchant(activeEvent, state);
            return;
        }

        var candidates = GetSpecialItemCandidates(state).Take(3).ToList();
        if (candidates.Count == 0)
        {
            foreach (var choice in activeEvent.Choices)
            {
                if (choice.ConsumesResource == "trade_item" || choice.InventoryRemove.Count > 0 || !string.IsNullOrWhiteSpace(choice.RequiredItem))
                    choice.DisabledReason = "没有可交易物";
            }
            return;
        }

        var seed = activeEvent.Choices.FirstOrDefault(c => c.ConsumesResource == "trade_item" || c.InventoryRemove.Count > 0)
            ?? activeEvent.Choices.FirstOrDefault()
            ?? new EventChoice { Id = "trade", Label = "交换物资", Result = "交易完成，库存的压力换成了另一种压力。" };
        var offered = candidates[0];
        var generated = new List<EventChoice>
        {
            BuildNormalTradeChoice(seed, offered, "food", Random.Shared.Next(GameBalance.TradeRewardMin, GameBalance.TradeRewardMax + 1)),
            BuildNormalTradeChoice(seed, offered, "water", Random.Shared.Next(GameBalance.TradeRewardMin, GameBalance.TradeRewardMax + 1)),
        };

        var reward = GetInventoryRewardCandidates(state).FirstOrDefault();
        if (reward is not null)
        {
            var special = BuildNormalTradeChoice(seed, offered, "special", 0);
            special.Id = $"trade-special-{offered.Id}";
            special.Label = $"用 {offered.Name} 换取特殊物资";
            special.InventoryAdd = new List<string> { reward.Name };
            special.Result = $"你交出 {offered.Name}，换回了未知交易方提供的「{reward.Name}」。";
            generated.Add(special);
        }

        activeEvent.Variant = "TRADE_NORMAL";
        activeEvent.InteractionType = InteractionType.Select;
        activeEvent.Choices = generated;
    }

    private static string NormalizeEventVariant(string? variant) =>
        (variant ?? string.Empty).Trim().ToUpperInvariant() switch
        {
            "NORMAL" or "TRADE_NORMAL" => "TRADE_NORMAL",
            "RELIEF_ROBBERY" or "TRADE_RELIEF_ROBBERY" or "ROBBING" => "TRADE_RELIEF_ROBBERY",
            "MYSTERY" or "MYSTERY_MERCHANT" or "TRADE_MYSTERY_MERCHANT" => "TRADE_MYSTERY_MERCHANT",
            "SEA_MONSTER" or "SEAMONSTER" => "SEA_MONSTER",
            _ => string.Empty,
        };

    private static EventChoice BuildNormalTradeChoice(EventChoice seed, InventoryItem offered, string rewardType, int amount)
    {
        var choice = CloneEventChoice(seed);
        choice.Id = $"trade-{rewardType}-{offered.Id}";
        choice.Label = rewardType switch
        {
            "food" => $"用 {offered.Name} 换食物 {amount}",
            "water" => $"用 {offered.Name} 换饮水 {amount}",
            _ => $"用 {offered.Name} 换特殊物资",
        };
        choice.Result = rewardType switch
        {
            "food" => $"你交出 {offered.Name}，换回了 {amount} 份食物。",
            "water" => $"你交出 {offered.Name}，换回了 {amount} 份饮水。",
            _ => choice.Result,
        };
        choice.RequiredItem = offered.Name;
        choice.ConsumesResource = null;
        choice.ResourceDelta = rewardType == "food"
            ? new Dictionary<string, int> { ["food"] = amount }
            : rewardType == "water"
                ? new Dictionary<string, int> { ["water"] = amount }
                : new Dictionary<string, int>();
        choice.CharacterEffects.Clear();
        choice.InventoryRemove = new List<string> { offered.Name };
        choice.PetProgress.Clear();
        choice.EndingDelta.Clear();
        choice.ExpeditionDelta = null;
        return choice;
    }

    private static void PrepareReliefRobbery(ActiveEvent activeEvent, GameStateData state)
    {
        var rich = state.Resources.Food + state.Resources.Water > GameBalance.TradeReliefThreshold;
        var choice = CloneEventChoice(activeEvent.Choices.FirstOrDefault() ?? new EventChoice());
        choice.Id = "trade-relief-robbery";
        choice.Label = rich ? "看着他们搬走物资" : "接住这批救济物资";
        choice.RequiredItem = null;
        choice.ConsumesResource = null;
        choice.InventoryRemove.Clear();
        choice.InventoryAdd.Clear();
        choice.CharacterEffects.Clear();
        choice.PetProgress.Clear();
        choice.EndingDelta.Clear();
        choice.ExpeditionDelta = null;

        var amount = GameBalance.TradeReliefAmount;
        if (rich)
        {
            var foodLoss = Math.Min(state.Resources.Food, amount);
            var waterLoss = Math.Min(state.Resources.Water, amount - foodLoss);
            choice.ResourceDelta = new Dictionary<string, int>
            {
                ["food"] = -foodLoss,
                ["water"] = -waterLoss,
            };
            choice.Result = $"劫富济贫的队伍判断你们家底太厚，带走了 {foodLoss} 份食物和 {waterLoss} 份饮水。";
        }
        else
        {
            var foodGain = amount / 2;
            choice.ResourceDelta = new Dictionary<string, int>
            {
                ["food"] = foodGain,
                ["water"] = amount - foodGain,
            };
            choice.Result = $"外面的人看你们快撑不住了，反而留下了 {foodGain} 份食物和 {amount - foodGain} 份饮水。";
        }

        activeEvent.Variant = "TRADE_RELIEF_ROBBERY";
        activeEvent.InteractionType = InteractionType.None;
        activeEvent.Choices = new List<EventChoice> { choice };
    }

    private static void PrepareMysteryMerchant(ActiveEvent activeEvent, GameStateData state)
    {
        var offered = GetSpecialItemCandidates(state).FirstOrDefault();
        if (offered is null)
        {
            activeEvent.InteractionType = InteractionType.None;
            activeEvent.Choices = new List<EventChoice>
            {
                new() { Id = "trade-mystery-no-item", Label = "没有可交换的特殊物资", Result = "神秘商人看了看空荡荡的特殊物资架，什么也没发生。" },
            };
            return;
        }

        var accept = CloneEventChoice(activeEvent.Choices.FirstOrDefault() ?? new EventChoice());
        accept.Id = "trade-mystery-accept";
        accept.Label = $"交出 {offered.Name}，接受未知交换";
        accept.RequiredItem = offered.Name;
        accept.ConsumesResource = null;
        accept.InventoryRemove = new List<string> { offered.Name };
        accept.CharacterEffects.Clear();
        accept.PetProgress.Clear();
        accept.EndingDelta.Clear();
        accept.ExpeditionDelta = null;

        var roll = Random.Shared.NextDouble();
        if (roll < GameBalance.MysteryMerchantNoExchangeChance)
        {
            accept.ResourceDelta.Clear();
            accept.InventoryAdd.Clear();
            accept.Result = $"神秘商人拿走了 {offered.Name}，却把空手摊开给你们看。";
        }
        else if (roll < GameBalance.MysteryMerchantNoExchangeChance + GameBalance.MysteryMerchantResourceChance)
        {
            var amount = Random.Shared.Next(GameBalance.TradeRewardMin, GameBalance.TradeRewardMax + 1);
            var food = Random.Shared.NextDouble() < 0.5;
            accept.ResourceDelta = new Dictionary<string, int> { [food ? "food" : "water"] = amount };
            accept.InventoryAdd.Clear();
            accept.Result = $"未知物资化成了 {amount} 份{(food ? "食物" : "饮水")}，落进了储物柜。";
        }
        else
        {
            var reward = GetInventoryRewardCandidates(state).FirstOrDefault();
            if (reward is null)
            {
                var amount = Random.Shared.Next(GameBalance.TradeRewardMin, GameBalance.TradeRewardMax + 1);
                accept.ResourceDelta = new Dictionary<string, int> { ["food"] = amount };
                accept.InventoryAdd.Clear();
                accept.Result = $"未知物资没有同类可换，商人退而给了 {amount} 份食物。";
            }
            else
            {
                accept.ResourceDelta.Clear();
                accept.InventoryAdd = new List<string> { reward.Name };
                accept.Result = $"未知物资变成了特殊物资「{reward.Name}」。";
            }
        }

        var decline = new EventChoice
        {
            Id = "trade-mystery-decline",
            Label = "拒绝交换",
            Result = "神秘商人没有追问，只把未知物资收回了袖子里。",
        };
        activeEvent.Variant = "TRADE_MYSTERY_MERCHANT";
        activeEvent.InteractionType = InteractionType.YesNo;
        activeEvent.Choices = new List<EventChoice> { accept, decline };
    }

    private static void PrepareSeaMonsterChoices(ActiveEvent activeEvent, GameStateData state)
    {
        if (NormalizeEventVariant(activeEvent.Variant) != "SEA_MONSTER") return;

        var seed = activeEvent.Choices.FirstOrDefault() ?? new EventChoice
        {
            Result = "你们用手边的办法暂时顶住了海怪的袭击。",
        };
        var choices = new List<EventChoice>();
        foreach (var item in GetSpecialItemCandidates(state).Take(3))
        {
            var choice = CloneEventChoice(seed);
            choice.Id = $"sea-monster-item-{item.Id}";
            choice.Label = $"使用 {item.Name}";
            choice.RequiredItem = item.Name;
            choice.ConsumesResource = null;
            choice.InventoryRemove = new List<string> { item.Name };
            choice.InventoryAdd.Clear();
            choice.CharacterEffects.Clear();
            choice.PetProgress.Clear();
            choice.EndingDelta.Clear();
            choice.ExpeditionDelta = null;
            choice.Result = string.IsNullOrWhiteSpace(seed.Result)
                ? $"你使用 {item.Name} 的特殊性质，暂时解除海怪危机。"
                : $"{seed.Result} 这次由 {item.Name} 发挥了作用。";
            choices.Add(choice);
        }

        var dog = state.Pets.FirstOrDefault(p => p.Id == "deep_dog" && p.Adopted && !p.Lost);
        if (dog is not null)
        {
            var choice = CloneEventChoice(seed);
            choice.Id = "sea-monster-dog";
            choice.Label = "让中华田园犬出手";
            choice.RequiredItem = null;
            choice.ConsumesResource = null;
            choice.InventoryRemove.Clear();
            choice.InventoryAdd.Clear();
            choice.CharacterEffects.Clear();
            choice.PetProgress.Clear();
            choice.EndingDelta.Clear();
            choice.ExpeditionDelta = null;
            choice.SacrificePetId = dog.Id;
            choice.Result = "中华田园犬扑向海怪，替学校挡下了这次袭击。它没有回来。";
            choices.Add(choice);
        }

        foreach (var character in state.Characters.Where(c => c.IsMutated && c.State != CharacterLocation.Dead).Take(2))
        {
            var choice = CloneEventChoice(seed);
            choice.Id = $"sea-monster-mutant-{character.Id}";
            choice.Label = $"让变异的{character.Name}出手";
            choice.RequiredItem = null;
            choice.ConsumesResource = null;
            choice.InventoryRemove.Clear();
            choice.InventoryAdd.Clear();
            choice.CharacterEffects.Clear();
            choice.PetProgress.Clear();
            choice.EndingDelta.Clear();
            choice.ExpeditionDelta = null;
            choice.SacrificeCharacterId = character.Id;
            choice.Result = $"{character.Name} 用变异后的力量解决了海怪，但自己也消失在黑水里。";
            choices.Add(choice);
        }

        if (choices.Count == 0)
        {
            activeEvent.InteractionType = InteractionType.None;
            activeEvent.Choices = new List<EventChoice>
            {
                new() { Id = "sea-monster-no-solution", Label = "没有解决手段", Result = "海怪冲破了最后一道防线，所有人都没能活下来。" },
            };
            return;
        }

        activeEvent.InteractionType = InteractionType.Select;
        activeEvent.Choices = choices;
    }

    private static void PrepareInventoryRewardChoices(ActiveEvent activeEvent, GameStateData state)
    {
        if (NormalizeEventVariant(activeEvent.Variant) == "SEA_MONSTER") return;
        var rewardCandidates = GetInventoryRewardCandidates(state);
        if (rewardCandidates.Count == 0)
        {
            foreach (var choice in activeEvent.Choices)
                choice.InventoryAdd.Clear();
            return;
        }

        var nextRewardIndex = 0;
        foreach (var choice in activeEvent.Choices)
        {
            if (choice.InventoryAdd.Count == 0) continue;

            var normalized = new List<string>();
            foreach (var rewardName in choice.InventoryAdd)
            {
                var known = rewardCandidates.FirstOrDefault(i => i.Name == rewardName);
                if (known is null)
                {
                    known = rewardCandidates[nextRewardIndex % rewardCandidates.Count];
                    nextRewardIndex++;
                }
                if (!normalized.Contains(known.Name))
                    normalized.Add(known.Name);
            }
            choice.InventoryAdd = normalized.Take(2).ToList();
        }

        if (activeEvent.Choices.Any(c => c.InventoryAdd.Count > 0) ||
            activeEvent.InteractionType != InteractionType.Select ||
            activeEvent.Category is not (EventCategory.MapRelated or EventCategory.Character or EventCategory.Danger))
            return;

        var rewardChoice = activeEvent.Choices.FirstOrDefault(c =>
            c.InventoryRemove.Count == 0 &&
            c.ConsumesResource is null &&
            string.IsNullOrWhiteSpace(c.RequiredItem))
            ?? activeEvent.Choices.FirstOrDefault();
        if (rewardChoice is null) return;

        var reward = rewardCandidates[0].Name;
        rewardChoice.InventoryAdd.Add(reward);
        rewardChoice.Label = string.IsNullOrWhiteSpace(rewardChoice.Label)
            ? $"获取 {reward}"
            : $"{rewardChoice.Label}（获得 {reward}）";
    }

    private static void PrepareEndingProgress(ActiveEvent activeEvent, GameStateData state)
    {
        if (activeEvent.Category != EventCategory.Ending) return;

        var focusKey = ShouldForceEndingEvent(state)
            ? PickEndingFocusKey(state)
            : activeEvent.Choices
                .SelectMany(c => c.EndingDelta)
                .Where(kv => kv.Value > 0 && IsKnownEndingKey(state, kv.Key))
                .OrderByDescending(kv => kv.Value)
                .Select(kv => kv.Key)
                .FirstOrDefault()
                ?? PickEndingFocusKey(state);
        if (string.IsNullOrWhiteSpace(focusKey)) return;

        foreach (var choice in activeEvent.Choices)
        {
            if (ShouldForceEndingEvent(state))
                choice.EndingDelta = new Dictionary<string, int>();

            var knownPositive = choice.EndingDelta
                .Where(kv => kv.Value > 0 && IsKnownEndingKey(state, kv.Key))
                .Select(kv => kv.Key)
                .ToList();

            if (knownPositive.Count == 0)
            {
                choice.EndingDelta[focusKey] = GameBalance.EndingEventProgressDelta;
                continue;
            }

            foreach (var key in knownPositive)
                choice.EndingDelta[key] = Math.Max(choice.EndingDelta[key], GameBalance.EndingEventProgressDelta);
        }
    }

    private static void PrepareStoryHookProgress(ActiveEvent activeEvent, GameStateData state)
    {
        if (!ShouldForceStoryHook(state)) return;
        var focusKey = PickEndingFocusKey(state);
        if (string.IsNullOrWhiteSpace(focusKey)) return;

        foreach (var choice in activeEvent.Choices)
            choice.EndingDelta[focusKey] = Math.Max(choice.EndingDelta.TryGetValue(focusKey, out var current) ? current : 0, 1);
    }

    private static List<EventChoice> DeduplicateEventChoiceIds(List<EventChoice> choices)
    {
        var seen = new HashSet<string>();
        foreach (var choice in choices)
        {
            var baseId = string.IsNullOrWhiteSpace(choice.Id) ? "choice" : choice.Id.Trim();
            var id = baseId;
            var suffix = 1;
            while (!seen.Add(id))
            {
                id = $"{baseId}-{suffix}";
                suffix++;
            }
            choice.Id = id;
        }
        return choices;
    }

    private static bool HasRandomStoryProgress(GameStateData state)
    {
        EnsureEndingLines(state);
        return state.EndingLines
            .Where(e => !e.Fixed)
            .Any(e => state.Endings.TryGetValue(e.Key, out var progress) && progress > 0);
    }

    private static bool IsFinalEndingEvent(ActiveEvent activeEvent) =>
        activeEvent.Id == "ending_pet_takeover" ||
        BootstrapData.RandomStoryKeys.Any(key => activeEvent.Id == $"ending_{key}");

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

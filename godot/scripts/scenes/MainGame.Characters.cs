using Godot;
using DeepSea.Autoload;
using DeepSea.Engine;
using DeepSea.Types;
using DeepSea.UI.Overlays;

namespace DeepSea.Scenes;

public partial class MainGame
{
    private void RefreshCharacterCards(GameStateData game)
    {
        var visible = game.Characters.Where(c => c.State != CharacterLocation.Dead).ToList();
        var cards = _characterRow.GetChildren().OfType<Button>().ToList();
        while (cards.Count < visible.Count && cards.Count > 0)
        {
            var clone = (Button)cards[0].Duplicate();
            clone.Name = $"Card{cards.Count + 1}";
            _characterRow.AddChild(clone);
            cards.Add(clone);
        }
        for (var i = 0; i < cards.Count; i++)
        {
            var card = cards[i];
            EnsureCharacterCardSignal(card);

            if (i < visible.Count)
            {
                var c = visible[i];
                card.Visible = true;
                card.SetMeta("characterId", c.Id);
                card.GetNode<Label>("Name").Text = c.Name;
                card.GetNode<Label>("Title").Text = c.Title;
                card.GetNode<Label>("Condition").Text = GameEngine.GetCharacterConditionText(c);
                card.GetNode<Label>("State").Text = c.State switch
                {
                    CharacterLocation.Away => "外出中",
                    CharacterLocation.Mad => "精神失控",
                    _ => "在场",
                };

                var portrait = card.GetNodeOrNull<TextureRect>("Portrait");
                if (portrait is not null)
                {
                    portrait.Visible = _portraitTextures.TryGetValue(c.Id, out var texture);
                    portrait.Texture = texture;
                    portrait.Modulate = c.State == CharacterLocation.Away
                        ? new Color(0.55f, 0.65f, 0.72f, 0.55f)
                        : Colors.White;
                }

                card.Modulate = c.State switch
                {
                    CharacterLocation.Away => new Color(0.58f, 0.68f, 0.72f, 0.72f),
                    CharacterLocation.Mad => new Color(1f, 0.78f, 0.62f, 1f),
                    _ => Colors.White,
                };
            }
            else
            {
                card.Visible = false;
                card.SetMeta("characterId", "");
            }
        }
    }

    private void LoadPortraitTextures()
    {
        _portraitTextures["teacher_biology"] = GD.Load<Texture2D>("res://assets/art/characters/extracted/char_laoma_large.png");
        _portraitTextures["teacher_chinese"] = GD.Load<Texture2D>("res://assets/art/characters/extracted/char_meili_large.png");
        _portraitTextures[DeepSea.Data.BootstrapData.MaTengId] = GD.Load<Texture2D>("res://assets/art/characters/extracted/char_tiezhu.png");
        _portraitTextures[DeepSea.Data.BootstrapData.LinXiaoYuId] = GD.Load<Texture2D>("res://assets/art/characters/extracted/char_xiaoyu.png");
    }

    private static void EnsureCharacterCardSignal(Button card)
    {
        if (card.HasMeta("cardSignalConnected")) return;
        card.Pressed += () => OnCharacterCardPressed(card);
        card.SetMeta("cardSignalConnected", true);
    }

    private static void OnCharacterCardPressed(Button card)
    {
        var id = card.GetMeta("characterId").AsString();
        if (!string.IsNullOrWhiteSpace(id))
            GameState.Instance?.SelectCharacter(id);
    }

}

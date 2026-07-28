using Godot;
using DeepSea.Autoload;
using DeepSea.Engine;
using DeepSea.Types;
using DeepSea.UI.Overlays;

namespace DeepSea.Scenes;

public partial class MainGame
{
    private void RefreshPets(GameStateData game)
    {
        var labels = _petRow.GetChildren().OfType<Label>().ToList();
        for (var i = 0; i < labels.Count && i < game.Pets.Count; i++)
        {
            var p = game.Pets[i];
            labels[i].Text = p.Lost ? $"{p.Name} 已失去" : p.Adopted ? $"{p.Name} ✓" : $"{p.Name} {p.Progress}%";
        }
    }

}


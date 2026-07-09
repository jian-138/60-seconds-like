using Godot;

namespace DeepSea.Scenes;

public partial class CollectibleItem : Area2D
{
    [Export] public string ItemId { get; set; } = "";
    [Export] public string ItemName { get; set; } = "";

    private bool _collected;
    private Vector2 _dragOffset;
    private bool _dragging;
    private Vector2 _originalPosition;

    public override void _Ready()
    {
        _originalPosition = Position;
        MouseEntered += OnMouseEntered;
        MouseExited += OnMouseExited;
    }

    public override void _InputEvent(Viewport viewport, InputEvent @event, int shapeIdx)
    {
        if (_collected) return;

        if (@event is InputEventMouseButton mouseBtn)
        {
            if (mouseBtn.ButtonIndex == MouseButton.Left && mouseBtn.Pressed)
            {
                _dragging = true;
                _dragOffset = Position - GetGlobalMousePosition();
            }
            else if (mouseBtn.ButtonIndex == MouseButton.Left && !mouseBtn.Pressed && _dragging)
            {
                _dragging = false;
                var zones = GetTree().GetNodesInGroup("collection_zone");
                foreach (var zone in zones)
                {
                    if (zone is Area2D area && area.OverlapsBody(this))
                    {
                        Collect();
                        return;
                    }
                }
                // Snap back
                Position = _originalPosition;
            }
        }
    }

    public override void _Process(double delta)
    {
        if (_dragging)
        {
            Position = GetGlobalMousePosition() + _dragOffset;
        }
    }

    private void Collect()
    {
        if (_collected) return;
        _collected = true;
        Visible = false;
        // Walk up to find ScavengeScene
        var node = GetParent();
        while (node is not null && node is not ScavengeScene)
            node = node.GetParent();
        if (node is ScavengeScene scene)
            scene.OnItemCollected(ItemId);
    }

    private void OnMouseEntered()
    {
        if (!_collected) Modulate = new Color(1.2f, 1.2f, 1.2f);
    }

    private void OnMouseExited()
    {
        if (!_collected) Modulate = Colors.White;
    }
}

# Godot Migration Workspace

This folder is the Godot 4.6 Mono migration target for the 60s-like deep-sea school survival game.

## Current Direction

- Godot is now an active migration target by user request.
- The game remains LLM-required. DeepSeek/LLM failures must block with a retryable loading error.
- Local C# code owns state transitions, validation, resource changes, character states, inventory, expedition, pets, and ending trigger conditions.
- LLM content may generate loadout, pets, day events, diary flavor, and `RESOURCE_PICK` free-text judgement.

## Runtime Shape

```text
cover_screen.tscn
  -> loading_screen.tscn
  -> main_game.tscn
       HUD
       character row
       footer
       overlay mask
         diary / supply / expedition / event / bag / game over
```

## Godot Location

Godot 4.6.2 Mono is installed at:

```text
E:\Godot_v4.6.2-stable_mono_win64\Godot_v4.6.2-stable_mono_win64
```

That directory has been added to the user PATH. A `godot.cmd` wrapper was added there so new terminals can run:

```powershell
godot --path "E:\60s like\godot"
```

## Verified

```powershell
dotnet build .\DeepSea.csproj
godot --headless --editor --path . --quit-after 1
godot --headless --path . --script res://tools/check_save.gd
```

The C# build, scene scan, and save-system smoke check pass.

## Save System

- The active save is `user://deepsea-save.json`; the previous valid save is rotated to `user://deepsea-save.backup.json`.
- Saves use schema version `1`, a SHA-256 checksum, and a temporary file before the primary file is replaced.
- `GameState` autosaves after state changes and saves once more on the window close notification.
- Loading checks the primary file first, then restores the backup if the primary is missing, malformed, checksum-invalid, or structurally invalid.
- Existing pre-envelope JSON saves are accepted as legacy saves and rewritten to the versioned envelope after a successful load.
- Loading and saving failures remain visible through the existing loading error panel; failures never silently start a new game.
- Loading persistence strips transient loading flags, generated presentation text, debug state, and selected-character UI state while preserving gameplay state and an active event.

## Recent Migration Work

- `GameState.StartNewGame()` no longer persists a half-initialized save before LLM loadout/event generation succeeds.
- Godot no longer silently continues when LLM event generation fails.
- Day transitions wait for the next day's LLM event before returning to the main scene.
- Added `GameState.RetryLoading()` and wired `LoadingScreen` retry to the current loading reason.
- Reworked `BagOverlay` to show owned, unavailable, and undiscovered item states.
- Reworked `GameOverOverlay` to show ending trigger details.

## Next Steps

1. Clean remaining mojibake UI text in scenes and scripts.
2. Port random ending lines and ending-pool events from the Web implementation.
3. Add Godot-side tests for missing API key, mocked LLM day transition, `RESOURCE_PICK`, and expedition item return/loss.
4. Continue replacing debug-era panels with production overlay layouts.

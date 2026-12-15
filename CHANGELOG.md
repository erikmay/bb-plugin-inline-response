# Changelog

## 0.4.1 - 2026-12-15

- New screenshots that show **Respond** with its key `R`.
- `scripts/sandbox.sh up` creates a throwaway bb on demand with the plugin and
  a demo thread; `scripts/screenshots.sh` retakes the screenshots on it with
  agent-browser.

## 0.4.0 - 2026-12-15

- Renamed to Inline Response, with the plugin ID `inline-response` and the
  repository `erikmay/bb-plugin-inline-response`. Uninstall
  `inline-comments-plus` before installing it; comments saved under the old ID
  do not carry over.
- The selection action is now called **Respond**, and its key is `r` instead
  of `c`. The marketplace keyword `cite` is now `respond`.

## 0.3.2 - 2026-12-14

- Requires bb ≥ 0.52 (plugin SDK ≥ 0.6.255); built against plugin SDK 0.6.321.

## 0.3.1 - 2026-12-04

- Marketplace keyword `cite`, so a search for it finds the plugin.

## 0.3.0 - 2026-12-04

- The selection menu on agent replies shows only a round Cite button with a
  quote mark and its key `C`; bb's Add to chat and Reply in side chat are
  hidden there.
- A compact comment card: one line with a Save button, Enter saves (right
  away to cite the passage without a comment), Escape cancels. No voice
  input and no hint row; editing adds a delete button.
- Adding is instant: the pill goes in at once and pops into place, and the
  comment is saved in the background.
- Comments in the composer read as blue quoted text with a pencil to edit,
  instead of boxed pills; hovering shows the passage and comment.
- The edit card for a pill in the composer opens above it.
- `scripts/sandbox.sh` runs a separate test bb for UI checks.

## 0.2.1 - 2026-12-04

- README, marketplace overview and listing in the shared plugin schema.
- New light-mode screenshots; the mobile and jump-to-passage screenshots are
  gone.
- This changelog.

## 0.2.0 - 2026-12-02

- Renamed to Inline Comments Plus with the plugin ID `inline-comments-plus`
  and its own repository.
- bb 0.51 and Plugin SDK 0.6.216.
- **Cite** only in the selection menu of agent replies; a pill in a sent
  message jumps back to the passage it quotes.
- Comment pills are matched by the ID the plugin runs under.

## 0.1.4 - 2026-11-25

- `c` cites the selected passage from the keyboard.

## 0.1.3 - 2026-11-05

- On touch devices the selection menu docks above the composer, clear of the
  iOS callout.

## 0.1.2 - 2026-10-21

- The server SDK stays out of the frontend bundle.

## 0.1.1 - 2026-10-20

- Comment text stays clear of the microphone button.

## 0.1.0 - 2026-10-19

- First version (Boros Máté): quote passages with comments, voice input,
  phone sheet.

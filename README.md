# Inline Response

Quote exact passages of an agent reply, add a comment to each, and send them all with your next message.

![A comment card open next to a highlighted passage in an agent reply](screenshots/add-comment.png)

Select a sentence in an agent reply, press `r` or choose **Respond**, and type
what you think of it. The passage becomes a pill in the composer and stays
highlighted in the reply. Collect as many as you like, write your overall
feedback, and send: the agent gets every quoted passage with your comment on it.

![Selecting a passage shows a single Respond button with its key](screenshots/respond-menu.png)

## What you get

- **One action on a selection:** selecting text in an agent reply shows only
  **Respond**, with a quote mark and its key `R`. bb's **Add to chat** and other plugins'
  selection actions are hidden there, so a selection has one next step.
- **A quick comment card beside the passage:** type an optional comment and
  press Enter or Save, or press Enter right away to quote the passage alone.
  Shift+Enter starts a new line, Escape cancels. The comment appears in the
  composer at once and is saved in the background.
- **Staged comments:** each passage shows in the composer as blue quoted text
  with a pencil, and stays highlighted in the transcript until you send.
  Click either to edit or delete the comment.
- **Comment on hover:** hover a pill, in the composer or in a sent message, to
  read its passage and comment.
- **Jump back:** click a pill in a sent message to scroll to the passage it
  quotes, even far up a long thread.
- **Phone layout:** the card opens as a sheet above the keyboard, and the
  selection menu docks above the composer, clear of the iOS callout.

![Three passages staged as pills in the composer, highlighted in the reply](screenshots/staged-comments.png)

## Requirements

- bb ≥ 0.52 (Plugin SDK ≥ 0.6.255).
- No external service or account.

## Install

From the bb marketplace (bb-community):

    bb plugin install inline-response

Or straight from GitHub:

    bb plugin install git:https://github.com/erikmay/bb-plugin-inline-response.git

Nothing to configure. Install it instead of the original Inline Comments
(ID `inline-comments`), not next to it: both would mark up the same replies.

### Moving from `inline-comments-plus` or `inline-comments`

Up to v0.3.2 this plugin was called Inline Comments Plus, with the ID
`inline-comments-plus`; up to v0.1.4 it used the original's ID, `inline-comments`.
bb treats a new ID as a different plugin, so uninstall the old one and install
this one:

    bb plugin uninstall inline-comments-plus
    bb plugin install inline-response

Comments are stored per plugin, so the old plugin's comments do not carry over.
Send or remove any comment pills still in your drafts before you switch;
afterwards those pills no longer resolve, and pills in messages you already
sent no longer show their comment on hover.

## How it works

**Respond** appears in the selection menu of an agent reply when that thread's
composer is open; the plugin hides the menu's other actions there. It opens a
comment card next to the selection (at most 20,000 characters of quote, 10,000
of comment). **Save** (or Enter) inserts a pill, labelled with the start of the
passage, at the end of the composer and saves the comment on your bb server.
If saving fails, the pill is removed again. Deleting the pill from the composer removes that
comment from the message.

The pending comments are simply the pills in the thread's draft, so they
survive reloads like any draft. When you send, bb resolves each pill through
the plugin, and the agent receives the quoted passage followed by your comment
(or a note that there is none) as context for the message.

![Hovering a staged pill shows its passage and comment](screenshots/comment-tooltip.png)

### Storage

Comments are stored in the plugin's storage on your bb server, together with
the reply they quote, so a sent pill can show its comment and jump back to the
passage. When the plugin starts it clears comments last edited over a year
ago. The plugin calls no external service.

## Notes

- **Respond** and its pills use bb's experimental selection-menu, overlay and
  composer APIs, which may change.
- If bb changes the markup of its selection menu, the phone docking stops and
  the menu stays in its usual place.

### Credits

Inline Response is a fork of
[Inline Comments](https://github.com/qwadrox/bb-plugin-inline-comments) by
Boros Máté (qwadrox). The comment card, transcript highlights, composer pills,
voice input, phone sheet, docked phone menu and storage are his work. This
fork adds **Respond** with its `r` shortcut, jumping back from a sent comment to
the passage it quotes, and the bb 0.51 upgrade.

## Development

`scripts/sandbox.sh up` creates a throwaway bb on demand: free ports, its own
data dir, onboarding skipped, this plugin installed from the working tree and a
demo thread whose agent reply is `scripts/demo/reply.md`. UI checks never touch
your real bb.

    scripts/sandbox.sh up        # create it; prints the demo thread's URL
    scripts/sandbox.sh install   # rebuild and reinstall after a change
    scripts/sandbox.sh bb ...    # any bb command against it
    scripts/sandbox.sh down      # stop it and delete its data

`scripts/screenshots.sh` retakes everything in `screenshots/` on such a
sandbox with [agent-browser](https://github.com/vercel-labs/agent-browser):
it selects passages, responds to them, stages pills and hovers one, then
captures the thread pane in light mode at 2x. It starts a sandbox if none runs
and deletes it afterwards (`KEEP_SANDBOX=1` keeps it); pass names such as
`respond-menu` to retake only those. The demo reply comes from a real agent
turn (Claude Code with Haiku by default; `SANDBOX_PROVIDER` and
`SANDBOX_MODEL` change it).

    npm install
    npm run typecheck
    bb plugin build
    bb plugin install . --yes

`bb plugin dev .` rebuilds and reloads on every change.

## License

[WTFPL](LICENSE), as the original: do what you want with it.

# Inline Comments Plus

Quote exact passages of an agent reply, add a comment to each, and send them all with your next message.

![A comment card open next to a highlighted passage in an agent reply](screenshots/add-comment.png)

Select a sentence in an agent reply, press `c` or choose **Cite**, and type
what you think of it. The passage becomes a pill in the composer and stays
highlighted in the reply. Collect as many as you like, write your overall
feedback, and send: the agent gets every quoted passage with your comment on it.

![Selecting a passage shows a single Cite button with its key](screenshots/cite-menu.png)

## What you get

- **One action on a selection:** selecting text in an agent reply shows only
  **Cite**, with a quote mark and its key `C`. bb's **Add to chat** and other plugins'
  selection actions are hidden there, so a selection has one next step.
- **A quick comment card beside the passage:** type an optional comment and
  press Enter or Save, or press Enter right away to cite the passage alone.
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

    bb plugin install inline-comments-plus

Or straight from GitHub:

    bb plugin install git:https://github.com/erikmay/bb-plugin-inline-comments-plus.git

Nothing to configure. Install it instead of the original Inline Comments
(ID `inline-comments`), not next to it: both would mark up the same replies.

### Moving from `inline-comments`

Up to v0.1.4 this fork used the original's ID, `inline-comments`. bb treats the
new ID as a different plugin, so uninstall the old one and install this one:

    bb plugin uninstall inline-comments
    bb plugin install inline-comments-plus

Comments are stored per plugin, so the old plugin's comments do not carry over.
Send or remove any comment pills still in your drafts before you switch;
afterwards those pills no longer resolve, and pills in messages you already
sent no longer show their comment on hover.

## How it works

**Cite** appears in the selection menu of an agent reply when that thread's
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

- **Cite** and its pills use bb's experimental selection-menu, overlay and
  composer APIs, which may change.
- If bb changes the markup of its selection menu, the phone docking stops and
  the menu stays in its usual place.

### Credits

Inline Comments Plus is a fork of
[Inline Comments](https://github.com/qwadrox/bb-plugin-inline-comments) by
Boros Máté (qwadrox). The comment card, transcript highlights, composer pills,
voice input, phone sheet, docked phone menu and storage are his work. This
fork adds **Cite** with its `c` shortcut, jumping back from a sent comment to
the passage it quotes, and the bb 0.51 upgrade.

## Development

`scripts/sandbox.sh start` runs a separate test bb on `http://127.0.0.1:47786`
with this plugin installed, so UI checks never touch your real bb;
`scripts/sandbox.sh install` reinstalls after a change and
`scripts/sandbox.sh stop` stops it.

    npm install
    npm run typecheck
    bb plugin build
    bb plugin install . --yes

`bb plugin dev .` rebuilds and reloads on every change.

## License

[WTFPL](LICENSE), as the original: do what you want with it.

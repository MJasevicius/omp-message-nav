# omp-message-nav

An [omp](https://github.com/can1357/oh-my-pi) extension that opens the conversation in a full-screen reader. You jump from message to message, and reasoning and tool output stay folded to one line until you click them.

## Why

In omp's default inline screen mode, the transcript lives in the terminal's own scrollback, which omp can't move. omp's built-in prompt jumps (`Alt+PageUp` / `Alt+PageDown`) only work with `tui.screen: fullscreen`, and only stop at your prompts. This extension renders the current branch's messages in its own view instead. It works in either screen mode and uses only the public extension API.

## Install

```sh
omp install github:MJasevicius/omp-message-nav
```

Start a new omp session afterwards.

## Open it

| How | Notes |
|---|---|
| `Alt+J` | In Terminal.app, turn on Settings → Profiles → Keyboard → "Use Option as Meta key" first. Otherwise Option+J types `∆`. |
| `/msgs` | Works everywhere |
| `[ Messages ⌥J ]` button below the composer | Clickable when the terminal reports mouse clicks (`tui.mouse`, or fullscreen screen mode) |

The reader opens at the latest message.

## Keys in the reader

| Keys | Action |
|---|---|
| `]` `n` `Shift+↓` `Alt+↓` `Ctrl+↓` `⌘↓` | Next message |
| `[` `p` `Shift+↑` `Alt+↑` `Ctrl+↑` `⌘↑` | Previous message, or the start of the current one |
| `}` / `{` | Next / previous prompt of yours |
| `↓` `↑` `j` `k`, mouse wheel | Scroll |
| `Space` `PageDown` / `b` `PageUp` | Page down / up |
| `g` `Home` / `G` `End` | Top / bottom |
| Click `▸ reasoning` / `▸ <tool>` | Open or fold that message's reasoning, or that tool call's output (first 40 lines) |
| `Tab` `r` | Open or fold the reasoning of every message |
| `a` | Hide steps that are only tool calls, leaving prompts and replies with text |
| `/` | Search. Type, then `Enter`; afterwards `Enter` / `Shift+Enter` go to the next / previous match and `Esc` clears the search |
| `q` `Esc` `Alt+J` | Close |

Terminal.app keeps `⌘↑` / `⌘↓` for its own marks, so those two only reach omp in terminals that forward ⌘ (for example Ghostty or kitty with the kitty keyboard protocol).

The line at the top of the screen stays where it is when you open or fold something, when you toggle `Tab` or `a`, and when new messages arrive. Only jumps, scrolling and search move the view. If what was on the top line disappears (you folded the reasoning it was in, or `a` hid its step), the view moves to the nearest row that still exists: the reasoning or tool row, then the message header, then an earlier message.

New messages are added while the reader is open, once each message is finished; replies still streaming appear when they end. The status bar counts new messages below the screen (`2 new ↓`).

Search looks at what is on screen, so text inside folded reasoning or output is not found until you open it.

Messages are drawn with omp's own markdown renderer, the one the transcript uses. If a future omp release moves it, the reader falls back to plain wrapped text instead of failing to load.

The open and folded states stay as you left them for the rest of the session.

## Development

```sh
git clone https://github.com/MJasevicius/omp-message-nav
cd omp-message-nav
omp install .               # links the checkout; edits apply in the next session
BUN_BE_BUN=1 omp test test  # or: bun test test
```

| File | Role |
|---|---|
| `src/index.tsx` | Command, shortcut, button, live updates and the reader view |
| `src/stops.ts` | Turns session entries into messages: text, reasoning, tool calls and their output |
| `src/layout.ts` | Lays the messages out as rows, each with a stable key and an optional click target |
| `src/view.ts` | Key bindings, scrolling, jumps, keeping the top line in place, search |

## License

MIT

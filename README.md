<div align="center">

# omp-message-nav

**A full-screen message reader for [omp](https://github.com/can1357/oh-my-pi): jump between messages, with reasoning folded until you open it.**

[![test](https://github.com/MJasevicius/omp-message-nav/actions/workflows/test.yml/badge.svg)](https://github.com/MJasevicius/omp-message-nav/actions/workflows/test.yml) [![version](https://img.shields.io/github/package-json/v/MJasevicius/omp-message-nav)](package.json) [![omp](https://img.shields.io/badge/tested%20on-omp%2019.6.1-blue)](https://github.com/can1357/oh-my-pi) [![license](https://img.shields.io/github/license/MJasevicius/omp-message-nav)](LICENSE)

<img src="docs/demo.gif" width="800" alt="omp with a finished conversation: /msgs opens the reader at the latest message, [ and { jump back to earlier messages and prompts, Tab opens the folded reasoning, a hides tool-only steps, and / searches for most_common">

<sub><code>/msgs</code> opens the reader. <code>[</code> and <code>{</code> jump back, <code>Tab</code> opens the reasoning, <code>a</code> hides tool-only steps and <code>/</code> searches.</sub>

</div>

An [omp](https://github.com/can1357/oh-my-pi) extension that opens the conversation in a full-screen reader. You jump from message to message, and reasoning and tool output stay folded to one line until you click them.

- **Jumps** to the next or previous message, or to your previous prompt
- **Folded reasoning and tool output**, opened one at a time by clicking or all at once with `Tab`
- **Answers-only view** that hides steps containing nothing but tool calls
- **Search** in what is on screen
- **Live updates** while the reader is open, without moving the view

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
| `Alt+J` | See the tip below for Terminal.app |
| `/msgs` | Works everywhere |
| `[ Messages ⌥J ]` button below the composer | Clickable when the terminal reports mouse clicks (`tui.mouse`, or fullscreen screen mode) |

The reader opens at the latest message.

> [!TIP]
> In Terminal.app, turn on Settings → Profiles → Keyboard → "Use Option as Meta key" first. Otherwise Option+J types `∆`.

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

## How it behaves

- **The view stays put.** The line at the top of the screen stays where it is when you open or fold something, when you toggle `Tab` or `a`, and when new messages arrive. Only jumps, scrolling and search move the view. If what was on the top line disappears (you folded the reasoning it was in, or `a` hid its step), the view moves to the nearest row that still exists: the reasoning or tool row, then the message header, then an earlier message.
- **Live updates.** New messages are added while the reader is open, once each message is finished; replies still streaming appear when they end. The status bar counts new messages below the screen (`2 new ↓`).
- **Search covers what is on screen**, so text inside folded reasoning or output is not found until you open it.
- **omp's own rendering.** Messages are drawn with omp's markdown renderer, the one the transcript uses. If a future omp release moves it, the reader falls back to plain wrapped text instead of failing to load.
- **Fold state is kept.** The open and folded states stay as you left them for the rest of the session.

## Development

```sh
git clone https://github.com/MJasevicius/omp-message-nav
cd omp-message-nav
omp install .               # links the checkout; edits apply in the next session
BUN_BE_BUN=1 omp test test  # or: bun test test
```

The demo above is recorded with [VHS](https://github.com/charmbracelet/vhs) from [`docs/demo.tape`](docs/demo.tape). The setup script builds a scratch project under `/tmp/omp-message-nav-demo`, runs two real prompts in it to create the conversation (so it makes model calls), and writes an omp launcher that loads only this extension.

```sh
sh docs/demo-setup.sh && vhs docs/demo.tape
```

<details>
<summary>Source layout</summary>

| File | Role |
|---|---|
| `src/index.tsx` | Command, shortcut, button, live updates and the reader view |
| `src/stops.ts` | Turns session entries into messages: text, reasoning, tool calls and their output |
| `src/layout.ts` | Lays the messages out as rows, each with a stable key and an optional click target |
| `src/view.ts` | Key bindings, scrolling, jumps, keeping the top line in place, search |

</details>

## License

MIT

# Offbox

A button beside the tabs and a panel with your cloud machines from [Offbox](https://offbox.sh): how many are on, what each one runs, and which agent works on it. The agents stay on your computer. Localhost follows the terminal you click, so `http://localhost:3000` is always that worktree's app.

![Offbox](preview.png)

## What you see

- **The button:** a 106px block at the end of the tab bar's row, drawn like Files and Changes: 28px high, the 14px Offbox mark, "Offbox", and a 6px dot with the state of the focused terminal's machine. It has the selected background while the panel is open.
- **The panel:** a 380px column beside the terminals, 300 to 720px. A 44px header has the mark, the worktree's name and a close button.
- **This worktree:** its state in large type (Running, Starting the app, Asleep, No machine yet), one line about it, and the one thing to do next as a solid button: Open, Start, Wake or Try again. Below: the machine's name, the branch, and Logs, Shell and Sleep.
- **Your machines:** the count at the right ("4 on, 3 asleep"), then a group for each worktree. A group has the worktree and its project, a line for each agent in it with its title and status, and a line for each machine: a dot, "dev server" or "workbench" (where tests run), and what it does.
- Worktrees whose machines only sleep are folded into "Show 3 more at rest".
- Colors and fonts are the theme's. Green is on, the working color is starting, red is failed, dim is at rest.

## How it behaves

- **working** shows in the theme's working color, **blocked** as "needs you" in its blocked color, **done** as "finished" in its done color, **idle** in the muted color.
- Click the button to open or close the panel. Click a worktree to go to its terminal, or an agent to go to that agent.
- Open opens the app in the browser. Logs and Shell open a terminal below. Sleep puts the machine to sleep with its programs.
- Going to another terminal moves localhost to its worktree. One without a machine changes nothing.
- It asks for the state every 15 seconds while the window shows, and at once after a click. It starts no machine unless you press the button: agents do that themselves.
- The command palette has panel, open, logs, shell and start, under Offbox.

## Built from

Install it with Offbox itself, which also keeps it current:

```sh
offbox login
offbox herdr setup
```

To add it by hand instead:

1. Tell the person that it runs one program, `offbox`, which reaches Offbox's servers with their sign-in. The mod itself reaches no network and holds no key.
2. Install `offbox` ([how](https://offbox.sh/docs/install)) and have the person run `offbox login`.
3. If the shown layout is one Herdr ships, clone it and switch to the clone.
4. Copy `mods/offbox/` to Herdr's home. In a layout of the person's own, Herdr docks it as a bar; the mod then moves itself, once, and keeps the old layout as `<name>.json.before-offbox`.
5. If it did not, add these two nodes. After the block whose mod is `tabs` or `sheet-tabs`, in the same row:

   ```json
   { "id": "offbox-toggle", "type": "block", "size": { "px": 106 }, "content": { "mod": "offbox", "props": { "role": "toggle" } } }
   ```

   On Linux and Windows put it before the tab bar, with `"side": "left"` in its `props`. After the block with `"tab": "active"`, in a row with it:

   ```json
   { "id": "offbox-panel", "type": "column", "size": { "px": 380 }, "min": 300, "max": 720, "hidden": true, "children": [{ "id": "offbox-view", "type": "block", "content": { "mod": "offbox", "props": { "role": "panel" } } }] }
   ```

The files:

- `main.js` draws by `props.role`: `toggle`, `panel`, or none for the docked bar. `machines.js` asks `offbox` and holds the answer both copies share. `model.js` is the logic without drawing. `mark.svg` is the art.
- From `herdr`: `exec`, `spaces`, `panes`, `focused`, `machines`, `layout`, `shared`, `setShared`, `readTextFile`, `writeTextFile`, `openOverlay`, `notify`, `nextCommand`, `run`, `theme`, `settings`, `window`. Commands: `layout.toggle`, `layout.hide`, `pane.focus`, `space.select`, `terminal.open`.
- It runs `offbox herdr status`, `follow`, `start`, `open` and `pane`, and `offbox sleep`. `status` prints JSON: the worktrees asked about, and all of the person's machines.

## Watch out

- The button and the panel are two copies of the mod. What both need lives in `machines.js`, and `setShared` makes the other copy draw again.
- `layout.set` refuses trees more than 16 levels deep, and Herdr's own layout is deeper, so the mod writes the layout file.
- A click in the panel takes the focus from the terminal. Remember the last terminal's folder, or the panel changes under the click.
- A worktree is found by a terminal's folder, not by its space: people keep several worktrees side by side in one space.
- Keep the node ID `offbox-panel`: the button and the close button use it.
- The first `offbox` command after an update rewrites the mod's files, unless they were edited.
- Only machines on this computer's worktrees lead to a terminal. Spaces on other Herdr machines are left out.

## Done when

- `herdr-app check` passes for the mod, and `herdr-app status` shows no errors.
- The button is beside the tabs, opens and closes the panel, and nothing else in the layout changed.
- The panel's count and states match `offbox ls` for the person's own machines.
- An agent in a worktree shows in that worktree's group, and a click on it goes to its terminal.
- With two worktrees running, a click on each one's terminal changes what `localhost` serves.

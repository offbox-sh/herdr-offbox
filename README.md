# Offbox for Herdr

![The Offbox panel in Herdr: machines by worktree, with the agents that use them](preview.png)

A cloud machine for every [Herdr](https://herdr.dev) worktree, with [Offbox](https://offbox.sh). Your coding agent stays local.

- **Your agent starts the machine** when it needs one. A worktree that needs none gets none.
- **localhost follows you.** Go to another worktree and `http://localhost:3000` is that worktree's app.
- **The sidebar shows each machine:** `● :3000`, `● ready`, `… starting`, `☾ asleep`, `✗ failed`.
- **A menu on `prefix+m`:** open the app, its logs, a shell, a share link, start, sleep.

## Install

You need [offbox](https://offbox.sh/docs/install) on macOS, Linux or Windows, and Herdr 0.9 or later.

```sh
offbox login
herdr plugin install offbox-sh/herdr-offbox
offbox herdr setup
```

`offbox herdr setup` adds the menu's key and the sidebar row to Herdr's `config.toml`, after showing you what it adds.

### Desktop app

`offbox herdr setup` also adds an **Offbox** button beside the tabs. It opens a panel with the machine of the terminal you are in: open the app, logs, a shell, start and sleep. Below it are all your machines, by worktree, with the agents that work there. The key and the sidebar row above are for Herdr in the terminal. The files are in [`mods/offbox`](mods/offbox), and [`RECIPE.md`](RECIPE.md) says how it is built.

A repository needs an `offbox.yaml`. [Set one up](https://offbox.sh/docs/setup).

## Good to know

- Machines use your Offbox plan while they run. They sleep when idle.
- Removing a worktree keeps its machine, since it can hold work you did not push. `prefix+m`, then `c`, removes such machines after asking.
- The plugin has no API key and stores nothing. It runs the `offbox` command, which uses your sign-in.

All of it is explained in the [docs](https://offbox.sh/docs/herdr).

## Update

```sh
offbox update
herdr plugin update offbox
```

## Remove

```sh
herdr plugin uninstall offbox
```

Then delete the lines `offbox herdr setup` added to `config.toml` and, for the desktop app, `~/.config/herdr-app/mods/offbox`.

## Where these files come from

`herdr-plugin.toml` and `mods/` are written by the latest `offbox` release. A workflow here checks daily, so changes made to them in this repository are overwritten. Found a problem? [Open an issue](https://github.com/offbox-sh/herdr-offbox/issues).

[MIT](LICENSE)

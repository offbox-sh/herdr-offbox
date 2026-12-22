// Offbox for the Herdr desktop app: a bar with the shown space's cloud
// machine, and the other spaces' beside it. All it knows comes from the
// offbox command; `offbox herdr setup` writes this file.
import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { checking, exec, focused, machines, nextCommand, notify, run, spaces, theme, window } from "herdr";
import { chips, isNew, folderOf } from "./model.js";

const REFRESH_MS = 15000;
const WATCH_MS = 1000;
const START_TIMEOUT_MS = 600000;

export default class Offbox extends View {
  init(_props, cx) {
    this.status = {}; // by folder, as `offbox herdr status` prints it
    this.problem = null;
    this.known = null; // space ids seen; null until the layout is there
    this.followed = null;
    this.busy = false;
    if (checking()) return;
    this.refresh(cx);
    cx.timer.every(REFRESH_MS, (cx) => this.refresh(cx));
    cx.timer.every(WATCH_MS, (cx) => this.watch(cx));
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        this.act(command, cx);
      }
    });
  }

  // offbox runs one offbox command here; its last line says what went wrong.
  async offbox(args, options) {
    const r = await exec("offbox", args, options);
    if (r.code !== 0) throw new Error(r.stderr.trim().split("\n").pop() || `offbox ${args[0]} failed`);
    return r.stdout;
  }

  local() {
    return spaces().filter((s) => !s.machine && s.folder);
  }

  // watch notices what the person did: a new space, another worktree.
  watch(cx) {
    const here = machines().find((m) => m.name === null);
    if (here && here.layout !== "ready") return;
    const list = this.local();
    const fresh = this.known ? list.filter((s) => isNew(this.known, s)) : [];
    this.known = new Set(list.map((s) => s.id));
    for (const s of fresh) this.start(s.folder, true, cx);
    const dir = folderOf(focused(), spaces());
    if (dir && dir !== this.followed) {
      this.followed = dir;
      cx.spawn(async (cx) => {
        try {
          await this.offbox(["herdr", "follow", dir]);
        } catch {
          // refresh shows why offbox does not answer
        }
        this.refresh(cx);
      });
    }
  }

  refresh(cx) {
    if (this.busy || window()?.visible === false) return;
    const dirs = [...new Set(this.local().map((s) => s.folder))];
    if (dirs.length === 0) return;
    this.busy = true;
    cx.spawn(async (cx) => {
      try {
        const answer = JSON.parse(await this.offbox(["herdr", "status", ...dirs]));
        this.problem = answer.logged_in ? null : "not signed in: run offbox login";
        this.status = Object.fromEntries(answer.spaces.map((s) => [s.dir, s]));
      } catch (e) {
        this.problem = String(e?.message ?? e);
      }
      this.busy = false;
      cx.notify();
    });
  }

  start(dir, created, cx) {
    cx.spawn(async (cx) => {
      try {
        await this.offbox(["herdr", "start", dir, ...(created ? ["--created"] : [])], { timeout: START_TIMEOUT_MS });
      } catch (e) {
        notify({ title: "Offbox could not start this worktree", body: String(e?.message ?? e), level: "error" });
      }
      this.followed = null; // served only now: watch follows it again
      this.refresh(cx);
    });
    cx.timer.after(WATCH_MS, (cx) => this.refresh(cx)); // shows "starting"
  }

  act(command, cx) {
    const space = spaces().find((s) => s.active);
    if (!space || space.machine) return;
    const s = this.status[space.folder];
    if (command === "start") this.start(space.folder, false, cx);
    else if (command === "open" && s?.url) cx.spawn(() => exec("offbox", ["herdr", "open", space.folder]));
    else if (command === "logs" || command === "shell") {
      run("terminal.open", { argv: ["offbox", "herdr", "pane", command], folder: space.folder, place: "down" });
    }
  }

  button(name, text, t) {
    return div().id(`offbox-${name}`).px(7).py(2).rounded(5).text_color(t.foreground).hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => this.act(name, cx)).child(text);
  }

  render() {
    const t = theme();
    const colors = { ready: t.done, starting: t.working, failed: t.blocked };
    const active = spaces().find((s) => s.active);
    const s = active && !active.machine ? this.status[active.folder] : null;
    const bar = h_flex().size_full().px(12).gap(8).items_center().bg(t.chrome).border_t(1).border_color(t.border)
      .text_size(11.8).text_color(t.muted)
      .child(div().text_color(t.foreground).child("Offbox"));
    if (this.problem) return bar.child(div().flex_1().truncate().child(this.problem));
    return bar
      .child(div().text_color(colors[s?.state] ?? t.muted).child(s?.label || "no machine"))
      .when(Boolean(s?.machine), (el) => el.child(div().text_color(t.dim).child(s.machine)))
      .when(Boolean(s?.detail), (el) => el.child(div().max_w(420).truncate().child(s?.detail ?? "")))
      .when(Boolean(s?.url), (el) => el.child(this.button("open", "Open", t)))
      .when(Boolean(s?.machine), (el) => el.child(this.button("logs", "Logs", t)).child(this.button("shell", "Shell", t)))
      .when(Boolean(s?.root) && s.state !== "ready" && s.state !== "starting", (el) => el.child(this.button("start", "Start", t)))
      .child(div().flex_1())
      .children(chips(spaces(), this.status).map((c) =>
        h_flex().id(`offbox-space-${c.id}`).gap(5).px(6).py(2).rounded(5).items_center().hover((s) => s.bg(t.hover))
          .on_click(() => run("space.select", { id: c.id }))
          .child(div().size(6).rounded(3).bg(colors[c.state] ?? t.dim))
          .child(c.name)));
  }
}

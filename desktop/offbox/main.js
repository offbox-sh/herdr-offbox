// Offbox for the Herdr desktop app: a button beside the tabs with the state
// of the focused terminal's machine, and a panel to act on it. All it knows
// comes from the offbox command; `offbox herdr setup` writes these files.
//
// props.role is "toggle" (the button), "panel", or nothing: the bar the app
// docks at first, which moves itself beside the tabs. The app docks nothing in
// its own layouts; `offbox herdr setup` offers a copy of them.
import { View, div, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { appHome, checking, layout, machines, nextCommand, notify, openOverlay, props, readTextFile, run, setShared, settings, shared, spaces, theme, window, writeTextFile } from "herdr";
import { PANEL, arrange, baseName, find, fleet, isDocked, isNew, summary } from "./model.js";
import { around, follow, here, known, look, offbox, refresh } from "./machines.js";

const REFRESH_MS = 15000;
const WATCH_MS = 1000;
const START_TIMEOUT_MS = 600000;
const SETTLED = "offbox.settled"; // the layouts whose bar was moved

const stop = (_e, cx) => cx.stop_propagation();
const colorOf = (state, t) => ({ ready: t.ansi2, starting: t.working, failed: t.ansi1 })[state] ?? t.dim;
const dot = (color, size = 7) => div().size(size).rounded(size / 2).flex_none().bg(color);
const panelNode = () => find(layout(), (n) => n.id === PANEL);

export default class Offbox extends View {
  init(_props, cx) {
    this.role = props()?.role;
    this.seen = null; // space ids; null until the layout is there
    if (checking() || this.role === "panel") return;
    // The rest is for the one copy that is always there.
    cx.timer.every(REFRESH_MS, (cx) => this.refresh(cx));
    cx.timer.every(WATCH_MS, (cx) => this.watch(cx));
    cx.spawn(async (cx) => {
      for (;;) this.act(await nextCommand(), cx);
    });
  }

  refresh(cx) {
    if (window()?.visible !== false) cx.spawn(() => refresh());
  }

  // watch notices what the person did: a new space, another worktree.
  watch(cx) {
    const computer = machines().find((m) => m.name === null);
    if (computer && computer.layout !== "ready") return;
    if (!this.role && this.settle(cx)) return;
    look();
    const list = spaces().filter((s) => !s.machine && s.folder);
    const fresh = this.seen ? list.filter((s) => isNew(this.seen, s)) : [];
    this.seen = new Set(list.map((s) => s.id));
    for (const s of fresh) this.start(s.folder, true, cx);
    const dir = here();
    if (!dir || dir === follow.dir) return;
    follow.dir = dir;
    cx.spawn(async () => {
      try {
        await offbox(["herdr", "follow", dir]);
      } catch {
        // refresh shows why offbox does not answer
      }
      await refresh();
    });
  }

  // settle moves the docked bar beside the tabs, once in a layout: a person
  // who puts the bar back keeps it.
  settle(cx) {
    const name = shared("layout"), done = shared(SETTLED) ?? [];
    if (done.includes(name) || !find(layout(), isDocked)) return false;
    const tree = arrange(layout(), window()?.platform !== "macos");
    if (!tree) return false;
    setShared(SETTLED, [...done, name]);
    // Not layout.set: it refuses a tree more than 16 levels deep, and the
    // app's own layout is deeper.
    const file = `${appHome()}/layouts/${name}.json`;
    cx.spawn(async () => {
      try {
        const text = await readTextFile(file), backup = `${file}.before-offbox`;
        if (text === null) return;
        if ((await readTextFile(backup)) === null) await writeTextFile(backup, text, null);
        await writeTextFile(file, `${JSON.stringify(tree, null, 2)}\n`, text);
      } catch (e) {
        notify({ title: "Offbox could not move beside the tabs", body: String(e?.message ?? e), level: "error" });
      }
    });
    return true;
  }

  start(dir, created, cx) {
    cx.spawn(async () => {
      try {
        await offbox(["herdr", "start", dir, ...(created ? ["--created"] : [])], { timeout: START_TIMEOUT_MS });
      } catch (e) {
        notify({ title: `Offbox could not start ${baseName(dir)}`, body: String(e?.message ?? e), level: "error" });
      }
      follow.dir = null; // served only now: watch follows it again
      await refresh();
    });
    cx.timer.after(WATCH_MS, (cx) => this.refresh(cx)); // shows "starting"
  }

  // act runs a command for the worktree at dir: the one a button was drawn for.
  act(command, cx, dir = here()) {
    if (command === "panel") return this.toggle();
    const s = known.status[dir];
    if (!dir) return;
    if (command === "start") this.start(dir, false, cx);
    else if (command === "open" && s?.url) this.quietly(["herdr", "open", dir], cx);
    else if (command === "sleep" && s?.machine) this.quietly(["sleep", s.machine], cx);
    else if (command === "logs" || command === "shell") {
      run("terminal.open", { argv: ["offbox", "herdr", "pane", command], folder: dir, place: "down" });
    }
  }

  quietly(args, cx) {
    cx.spawn(async () => {
      try {
        await offbox(args);
      } catch (e) {
        notify({ title: "Offbox", body: String(e?.message ?? e), level: "error" });
      }
      await refresh();
    });
  }

  toggle() {
    if (panelNode()) run("layout.toggle", { id: PANEL });
    else openOverlay({ mod: "offbox", kind: "popup", width: 380, height: 520, props: { role: "panel" } });
  }

  render() {
    shared("offbox.changed"); // read, so that a new answer draws this again
    look();
    const t = theme();
    if (this.role === "panel") return this.panel(t);
    return this.role === "toggle" ? this.button(t) : this.bar(t);
  }

  button(t) {
    const node = panelNode(), on = node && !node.hidden;
    const left = props()?.side === "left";
    const s = known.status[here()];
    return h_flex().size_full().items_end().bg(t.chrome).when(left, (el) => el.pl(12)).when(!left, (el) => el.pr(12))
      .child(h_flex().h(35).items_center()
        .child(h_flex().id("offbox-toggle").h(28).px(9).gap(6).flex_none().items_center().rounded(7).text_size(12.5)
          .bg(on ? t.selected : t.chrome).text_color(on ? t.foreground : t.muted).hover((el) => el.bg(t.hover))
          .tooltip(known.problem ? summary(null, known.problem).title : s?.label || "Offbox: no machine here")
          .on_mouse_down("left", stop).on_click(() => this.toggle())
          .child(image("mods/offbox/mark.svg").w(14).h(14).flex_none())
          .child("Offbox")
          .when(Boolean(s?.state), (el) => el.child(dot(colorOf(s.state, t), 6)))));
  }

  // The bar shows until settle has moved it, and stays in a layout without tabs.
  bar(t) {
    const s = known.status[here()];
    return h_flex().size_full().px(8).bg(t.chrome).border_t(1).border_color(t.border).items_center().text_size(12).text_color(t.muted)
      .child(h_flex().id("offbox-bar").h(24).px(6).gap(6).items_center().rounded(5).hover((el) => el.bg(t.hover)).on_click(() => this.toggle())
        .child(image("mods/offbox/mark.svg").w(14).h(14).flex_none())
        .child(div().text_color(t.foreground).child("Offbox"))
        .child(dot(colorOf(s?.state, t), 6))
        .child(summary(s, known.problem).title));
  }

  panel(t) {
    const dir = here(), s = known.status[dir], size = Number(settings().ui_font_size) || 13;
    const place = around().find((p) => p.dir === dir && p.branch);
    return v_flex().size_full().min_h(0).bg(t.background).text_color(t.foreground).text_size(size)
      .child(h_flex().h(44).flex_none().pl(14).pr(8).gap(8).items_center().border_b(1).border_color(t.border)
        .child(image("mods/offbox/mark.svg").w(17).h(17).flex_none())
        .child(div().flex_none().font_semibold().child("Offbox"))
        .when(Boolean(s?.root), (el) => el.child(div().min_w(0).truncate().px(8).py(2).rounded(10).bg(t.selected).text_size(size - 1).text_color(t.muted).child(baseName(s?.root ?? ""))))
        .child(div().flex_1())
        .when(Boolean(panelNode()), (el) => el.child(div().id("offbox-close").px(7).py(3).rounded(6).text_color(t.muted).hover((x) => x.bg(t.hover))
          .accessibility_label("Close").on_click(() => run("layout.hide", { id: PANEL })).child("✕"))))
      .child(div().id("offbox-scroll").flex_1().min_h(0).overflow_y_scrollbar()
        .child(this.machine(dir, place?.branch, t, size))
        .child(this.machines(t, size)))
      .when(Boolean(known.settings), (el) => el.child(this.autoStart(t, size)));
  }

  machine(dir, branch, t, size) {
    const s = known.status[dir];
    const now = summary(s, known.problem);
    const fact = (name, value) => h_flex().h(24).gap(12).items_center()
      .child(div().w(64).flex_none().text_color(t.muted).child(name)).child(div().flex_1().min_w(0).truncate().child(value));
    return v_flex().p(14).gap(14).border_b(1).border_color(t.border)
      .child(h_flex().gap(10).items_center()
        .child(v_flex().flex_1().min_w(0).gap(3)
          .child(h_flex().gap(8).items_center()
            .child(dot(known.problem ? t.ansi1 : colorOf(s?.state, t), 9))
            .child(div().text_size(size + 3).font_semibold().child(now.title)))
          .when(Boolean(now.text), (el) => el.child(div().text_size(size - 0.5).text_color(t.muted).child(now.text))))
        .when(Boolean(now.action), (el) => el.child(h_flex().id("offbox-main").h(30).px(14).flex_none().items_center().rounded(6)
          .bg(t.solid).text_color(t.solid_foreground).font_semibold().hover((x) => x.opacity(0.88))
          .on_click((_e, cx) => this.act(now.action, cx, dir)).child(now.button ?? ""))))
      .when(Boolean(s?.machine), (el) => el
        .child(v_flex().text_size(size - 0.5)
          .child(fact("Machine", s.machine))
          .when(Boolean(s.service), (x) => x.child(fact("Service", s.service)))
          .when(Boolean(branch), (x) => x.child(fact("Branch", branch ?? ""))))
        .child(h_flex().gap(6)
          .child(this.small("logs", "Logs", t, (_e, cx) => this.act("logs", cx, dir)))
          .child(this.small("shell", "Shell", t, (_e, cx) => this.act("shell", cx, dir)))
          .when(s.state === "ready" || s.state === "on", (x) => x.child(this.small("sleep", "Sleep", t, (_e, cx) => this.act("sleep", cx, dir))))));
  }

  machines(t, size) {
    if (known.problem) return div();
    const { shown, rest, count } = fleet(known.machines, around(), known.status);
    if (shown.length + rest.length === 0) return div();
    const hidden = rest.reduce((n, g) => n + g.machines.length, 0);
    return v_flex().px(6).py(10).gap(6)
      .child(h_flex().px(8).text_size(size - 1).text_color(t.muted)
        .child(div().flex_1().child("Your machines")).child(count))
      .children(shown.map((g) => this.group(g, t, size)))
      .when(hidden > 0, (el) => el.child(h_flex().id("offbox-rest").h(30).px(8).items_center().rounded(6).text_size(size - 1).text_color(t.muted)
        .hover((x) => x.bg(t.hover)).on_click((_e, cx) => { this.unfolded = !this.unfolded; cx.notify(); })
        .child(this.unfolded ? "Hide those at rest" : `Show ${hidden} more at rest`)))
      .when(Boolean(this.unfolded), (el) => el.children(rest.map((g) => this.group(g, t, size))));
  }

  // group is a worktree: the agents in it, then the machines they use.
  group(g, t, size) {
    const line = () => h_flex().h(22).gap(8).items_center().text_size(size - 1);
    const agentColor = { working: t.working, blocked: t.blocked, done: t.done };
    const go = (terminal) => (terminal ? run("pane.focus", { terminal }) : run("space.select", { id: g.place.space }));
    return v_flex().id(`offbox-group-${g.key}`).px(8).py(6).rounded(6)
      .when(Boolean(g.place), (el) => el.hover((x) => x.bg(t.hover)).on_click(() => go(g.place.terminal)))
      .child(h_flex().h(22).gap(8).items_center()
        .child(div().flex_1().min_w(0).truncate().font_semibold().child(g.title))
        .child(div().flex_none().text_size(size - 1).text_color(t.muted).child(g.project)))
      .children(g.agents.map((a, i) => line().id(`offbox-agent-${g.key}-${i}`)
        .on_click((_e, cx) => { cx.stop_propagation(); go(a.terminal); })
        .child(div().flex_1().min_w(0).truncate().child(a.title ? `${a.name}: ${a.title}` : a.name))
        .child(div().flex_none().text_color(agentColor[a.status] ?? t.muted).child(a.note))))
      .children(g.machines.map((m) => line().id(`offbox-machine-${m.name}`).tooltip(m.name).text_color(t.muted)
        .child(dot(m.state === "on" ? t.ansi2 : colorOf(m.state, t)))
        .child(div().flex_1().min_w(0).truncate().child(m.label))
        .child(div().flex_none().child(m.note))))
      .when(g.machines.length === 0, (el) => el.child(line().text_color(t.muted).child("No machine")));
  }

  autoStart(t, size) {
    const on = known.settings?.auto_start;
    return h_flex().id("offbox-auto").h(40).px(14).flex_none().items_center().border_t(1).border_color(t.border).text_size(size - 0.5).text_color(t.muted)
      .hover((el) => el.bg(t.hover)).tooltip("A machine that runs uses your plan")
      .on_click((_e, cx) => this.quietly(["herdr", "settings", `--auto-start=${!on}`], cx))
      .child(div().flex_1().child("Start new worktrees by themselves"))
      .child(div().text_color(on ? t.foreground : t.muted).child(on ? "On" : "Off"));
  }

  small(id, label, t, action) {
    return h_flex().id(`offbox-${id}`).h(26).px(10).flex_none().items_center().rounded(6).border(1).border_color(t.border)
      .text_color(t.foreground).text_size(12).hover((el) => el.bg(t.hover)).on_click(action).child(label);
  }
}

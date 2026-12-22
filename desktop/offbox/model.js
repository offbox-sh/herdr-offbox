// What the button and the panel show, apart from drawing it.

/** Whether the space was made since `known` was taken. */
export function isNew(known, space) {
  return !known.has(space.id);
}

/**
 * The folder on this computer the person works in, or null: the focused
 * terminal's, else the one `last` holds for the space (a click in the panel
 * takes the focus from the terminal), else the space's own.
 */
export function folderOf(focus, spaces, last = {}) {
  const space = spaces.find((s) => s.active);
  if (!space || space.machine) return null;
  return (focus?.space === space.id && focus.cwd) || last[space.id] || space.folder || null;
}

/** Every folder on this computer that a space or a terminal is in. */
export function places(spaces, panes) {
  const out = [];
  for (const s of spaces) {
    if (s.machine) continue;
    const tabs = new Set((s.tabs ?? []).map((t) => t.id));
    for (const p of panes) if (p.cwd && tabs.has(p.tab)) out.push({ dir: p.cwd, space: s.id, terminal: p.terminal, branch: p.branch });
    if (s.folder) out.push({ dir: s.folder, space: s.id, terminal: null, branch: null });
  }
  return out;
}

export const baseName = (path) => path.split(/[\\/]/).filter(Boolean).pop() ?? path;

/** The worktrees with a machine other than the one shown, each once. */
export function others(list, status, shown) {
  const seen = new Set([status[shown]?.root]);
  const out = [];
  for (const place of list) {
    const s = status[place.dir];
    if (!s?.root || !s.state || seen.has(s.root)) continue;
    seen.add(s.root);
    out.push({ ...place, name: baseName(s.root), state: s.state, note: s.state === "ready" && s.port ? `:${s.port}` : s.state });
  }
  return out;
}

const soFar = (s) => (s.minutes ? `${s.minutes} min so far. ` : "");

/** What to say of a worktree, and the one thing to do next. */
export function summary(s, problem) {
  if (problem === "signed out") return { title: "Not signed in", text: "Run `offbox login` in a terminal." };
  if (problem) return { title: "offbox did not answer", text: problem };
  if (!s) return { title: "Reading…", text: "" };
  if (!s.root) return { title: "No repository here", text: "Click a terminal that is in one to see its machine." };
  switch (s.state) {
    case "ready":
      return s.url ? { title: "Running", text: s.url, action: "open", button: "Open" } : { title: "Running", text: "It serves no app on localhost." };
    case "on":
      return { title: "Machine is on", text: "Its dev server is not running.", action: "start", button: "Start" };
    case "starting":
      return s.step === "app"
        ? { title: "Starting the app…", text: `Its machine is ready. ${soFar(s)}Logs shows what the dev server is doing.` }
        : { title: "Starting the machine…", text: `${soFar(s)}A first start also installs the project.` };
    case "asleep":
      return { title: "Asleep", text: "It wakes with its programs still running.", action: "start", button: "Wake" };
    case "stopped":
      return { title: "Stopped", text: "Its files are kept.", action: "start", button: "Start" };
    case "failed":
      return { title: "Did not start", text: s.detail || "Its logs may say why.", action: "start", button: "Try again" };
  }
  return { title: "No machine yet", text: "Start one to run this worktree's app.", action: "start", button: "Start" };
}

export const PANEL = "offbox-panel";
const TOGGLE = "offbox-toggle";
const TAB_BARS = ["sheet-tabs", "tabs"];

export function find(node, test) {
  if (!node) return null;
  if (test(node)) return node;
  for (const child of node.children ?? []) {
    const found = find(child, test);
    if (found) return found;
  }
  return null;
}

/**
 * The layout with the button beside the tabs and the panel beside the
 * terminals, in place of the bar the app docked; null when it has no place
 * for them. `before` puts the button left of the tabs, for systems whose
 * window buttons are at their right.
 */
export function arrange(root, before = false) {
  const tree = undock(JSON.parse(JSON.stringify(root)));
  drop(tree, (n) => n.id === PANEL || n.id === TOGGLE);
  const toggle = { id: TOGGLE, type: "block", size: { px: 106 }, content: { mod: "offbox", props: { role: "toggle", ...(before ? { side: "left" } : {}) } } };
  const panel = {
    id: PANEL, type: "column", size: { px: 380 }, min: 300, max: 720, hidden: true,
    children: [{ id: "offbox-view", type: "block", content: { mod: "offbox", props: { role: "panel" } } }],
  };
  const placed = beside(tree, (n) => TAB_BARS.includes(n.content?.mod), toggle, before, "offbox-tabs-row")
    && beside(tree, (n) => n.content?.tab === "active", panel, false, "offbox-sheet");
  return placed ? tree : null;
}

/** Whether the node is the bar the app docked, not one placed by arrange. */
export const isDocked = (n) => n.content?.mod === "offbox" && !n.content.props?.role;

// undock takes the bar out, and with it the column the app wrapped the window
// in to dock it: inside that, the window's own title bar settings are lost.
function undock(root) {
  const wrapped = root.children?.length === 2 && isDocked(root.children[1]) && root.children[0].children;
  drop(root, isDocked);
  if (!wrapped) return root;
  const { id, type, children, divider, ...own } = root, { size, ...inner } = children[0];
  return { ...own, ...inner };
}

function drop(node, test) {
  if (!node.children) return;
  node.children = node.children.filter((c) => !test(c));
  for (const c of node.children) drop(c, test);
}

// beside puts `added` at the end (or start) of the row the node is in, and
// makes that row when the node is in none.
function beside(root, test, added, before, rowId) {
  const parent = find(root, (n) => n.children?.some(test));
  if (!parent) return false;
  if (parent.type !== "row") {
    const i = parent.children.findIndex(test), node = parent.children[i];
    const row = { id: rowId, type: "row", resizable: added.id === PANEL, children: [{ ...node, size: { weight: 1 } }] };
    if (node.size) row.size = node.size;
    parent.children[i] = row;
    return beside(root, test, added, before, rowId);
  }
  if (before) parent.children.unshift(added);
  else parent.children.push(added);
  return true;
}

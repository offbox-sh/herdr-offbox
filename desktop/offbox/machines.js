// What the offbox command says of the worktrees here. The button and the
// panel are two copies of the mod and share this module, so one asks for both.
import { exec, focused, panes, setShared, spaces } from "herdr";
import { folderOf, places } from "./model.js";

const ASK_TIMEOUT_MS = 30000;

export const known = { status: {}, machines: [], settings: null, problem: null };
// The folder localhost was last pointed at; null points it again. The button
// watches it, and a start from either copy resets it.
export const follow = { dir: null };
const last = {}; // by space, the folder of the terminal last focused there
let asking = 0; // when the running question gives up; a closed copy's never ends
let again = false; // something changed while it ran

export const here = () => folderOf(focused(), spaces(), last);
export const around = () => places(spaces(), panes());

/** Remembers the focused terminal's folder, for when the panel has the focus. */
export function look() {
  const f = focused();
  if (f?.cwd) last[f.space] = f.cwd;
}

/** Runs one offbox command; its last line says what went wrong. */
export async function offbox(args, options) {
  const r = await exec("offbox", args, options);
  if (r.code !== 0) throw new Error(r.stderr.trim().split("\n").pop() || `offbox ${args[0]} failed`);
  return r.stdout;
}

/** Asks offbox about the machines and the worktrees here, and redraws what changed. */
export async function refresh() {
  const dirs = [...new Set([here(), ...around().map((p) => p.dir)].filter(Boolean))];
  if (Date.now() < asking) {
    again = true;
    return;
  }
  asking = Date.now() + ASK_TIMEOUT_MS;
  const before = JSON.stringify(known);
  try {
    const answer = JSON.parse(await offbox(["herdr", "status", ...dirs], { timeout: ASK_TIMEOUT_MS }));
    known.problem = answer.logged_in ? null : "signed out";
    known.settings = answer.settings;
    known.machines = answer.machines ?? [];
    known.status = Object.fromEntries(answer.spaces.map((s) => [s.dir, s]));
  } catch (e) {
    known.problem = String(e?.message ?? e);
  }
  asking = 0;
  // A shared value is what makes the other copies draw again.
  if (JSON.stringify(known) !== before) setShared("offbox.changed", Date.now());
  if (again) {
    again = false;
    await refresh();
  }
}

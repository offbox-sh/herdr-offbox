// What the bar shows, apart from drawing it.

/** Whether the space was made since `known` was taken. */
export function isNew(known, space) {
  return !known.has(space.id);
}

/** The folder on this computer the person works in, or null. */
export function folderOf(focus, spaces) {
  const space = spaces.find((s) => s.active);
  if (!space || space.machine) return null;
  return (focus?.space === space.id && focus.cwd) || space.folder || null;
}

/** The other spaces that have a machine, one per folder. */
export function chips(spaces, status) {
  const seen = new Set(spaces.filter((s) => s.active).map((s) => s.folder));
  const out = [];
  for (const s of spaces) {
    const machine = s.machine ? null : status[s.folder];
    if (!machine?.state || seen.has(s.folder)) continue;
    seen.add(s.folder);
    out.push({ id: s.id, name: s.name, state: machine.state });
  }
  return out;
}

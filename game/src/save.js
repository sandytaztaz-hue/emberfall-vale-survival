// Emberfall Vale — saves: 3 local slots holding night, stats, inventory
// and structures. Plain JSON in localStorage; a missing slot is empty.

const KEY = 'emberfall-vale-r3-saves';

export function listSaves() {
  try {
    const raw = localStorage.getItem(KEY);
    const all = raw ? JSON.parse(raw) : {};
    return [1, 2, 3].map((n) => ({ slot: n, data: all[`slot${n}`] || null }));
  } catch { return [1, 2, 3].map((n) => ({ slot: n, data: null })); }
}

export function saveGame(slot, state) {
  try {
    const raw = localStorage.getItem(KEY);
    const all = raw ? JSON.parse(raw) : {};
    all[`slot${slot}`] = {
      savedAt: new Date().toISOString(),
      night: state.night, points: state.points,
      health: state.hero.health, hunger: state.hero.hunger,
      inv: state.inv, structures: state.structures, scores: state.scores,
    };
    localStorage.setItem(KEY, JSON.stringify(all));
    return true;
  } catch { return false; }
}

export function loadGame(slot) {
  const found = listSaves().find((s) => s.slot === slot);
  return found ? found.data : null;
}

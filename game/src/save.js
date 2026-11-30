// Emberfall Vale — 3 save slots in localStorage, plus per-night score graph data.
// A slot holds night, points, inventory, structures and the score history.

const SAVE_KEY = 'emberfall-vale-saves-v1';

export function loadSaves() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return [null, null, null];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [null, null, null];
    while (parsed.length < 3) parsed.push(null);
    return parsed.slice(0, 3);
  } catch (e) {
    return [null, null, null];
  }
}

export function saveSlot(slot, data) {
  const saves = loadSaves();
  saves[slot] = { ...data, savedAt: new Date().toISOString() };
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(saves));
    return true;
  } catch (e) {
    return false;
  }
}

export function clearSlot(slot) {
  const saves = loadSaves();
  saves[slot] = null;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(saves)); } catch (e) { /* storage full */ }
}

// Snapshot the live state into a saveable object (plain data only).
export function snapshotState(state) {
  return {
    night: state.night,
    dayTime: state.dayTime,
    points: state.player.points,
    pelts: state.player.pelts,
    health: state.player.health,
    hunger: state.player.hunger,
    warmth: state.player.warmth,
    inv: { ...state.player.inv },
    meals: state.meals || 0,
    structures: state.structures.map((s) => s.id),
    upgrades: [...state.upgradesOwned],
    scoreHistory: [...state.scoreHistory],
    nightsSurvived: state.nightsSurvived,
  };
}

// Restore a snapshot into a fresh state object. Returns false on bad data.
export function restoreSnapshot(state, snap) {
  if (!snap || typeof snap.night !== 'number') return false;
  state.night = snap.night;
  state.dayTime = snap.dayTime || 0;
  state.player.points = snap.points || 0;
  state.player.pelts = snap.pelts || 0;
  state.player.health = snap.health ?? 100;
  state.player.hunger = snap.hunger ?? 100;
  state.player.warmth = snap.warmth ?? 100;
  state.player.inv = { ...state.player.inv, ...(snap.inv || {}) };
  state.meals = snap.meals || 0;
  state.scoreHistory = Array.isArray(snap.scoreHistory) ? snap.scoreHistory : [];
  state.nightsSurvived = snap.nightsSurvived || 0;
  return true;
}

// Per-night score graph: one bar per survived night, drawn on the dawn results screen.
// The graph is the proof of the journey: 5 nights, 5 bars, each taller than the last.
export function recordNightScore(state, points) {
  state.scoreHistory.push({ night: state.night, points });
  if (state.scoreHistory.length > 5) state.scoreHistory.shift();
}

export function totalScore(state) {
  return state.scoreHistory.reduce((s, n) => s + n.points, 0) + state.player.points;
}

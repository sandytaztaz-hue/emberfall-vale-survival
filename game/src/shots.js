// Emberfall Vale — staged shots: deterministic scenes for the four
// screenshots. Each shot sets the hour, the camp, the wolves and the
// inventory so the capture is the same valley, mid-action, every run.
// Shot names: siege (cover), gather, night, dawn.

export function stageShot(state, shot) {
  const setInv = (patch) => Object.assign(state.inv, patch);
  state.screen = 'play';
  state.craftOpen = false;
  state.paused = false;
  state.toasts = [];
  if (shot === 'siege') {
    // The cover: dusk, the siege in full — fire roaring, palisade half
    // built, Kestrel gathering, wolves circling, Blood Moon rising.
    state.hour = 17.6;
    state.night = 2;
    state.event = { id: 'bloodmoon', name: 'Blood Moon', blurb: 'Wolves bolder tonight, pelts worth double' };
    state.hero.x = 560; state.hero.y = 470; state.hero.swing = 0.4;
    state.hero.health = 82; state.hero.hunger = 74; state.hero.warmth = 68;
    state.scout.x = 950; state.scout.y = 420; state.scout.task = 'GATHERING TIMBER';
    state.structures.palisade.built = 2;
    state.structures.smokehouse.progress = 0.55;
    state.fire.fuel = 78; state.fire.strength = 1;
    setInv({ timber: 8, stone: 6, berries: 5, meat: 3, torch: 2, axe: 1, rope: 4, herbs: 3, pelt: 2 });
    state.points = 340;
    state.toasts = [{ msg: 'Kestrel: timber for the palisade!', life: 1 }, { msg: 'Greymaw is circling — hold the fire!', life: 1 }];
  } else if (shot === 'gather') {
    // Day gather: Arka chopping a pine, Kestrel on berries, piles growing.
    state.hour = 11.5;
    state.night = 2;
    state.event = null;
    state.hero.x = 420; state.hero.y = 430; state.hero.swing = 0.7;
    state.hero.health = 92; state.hero.hunger = 81; state.hero.warmth = 90;
    state.scout.x = 880; state.scout.y = 360; state.scout.task = 'PICKING BERRIES';
    state.structures.palisade.built = 1;
    state.fire.fuel = 40; state.fire.strength = 0.7;
    state.wolves.forEach((w) => { w.x = 1050 + Math.random() * 80; w.y = 300 + Math.random() * 60; w.mood = 'STALKING'; });
    setInv({ timber: 5, stone: 4, berries: 7, meat: 1, torch: 1, axe: 1, rope: 2, herbs: 4, pelt: 0 });
    state.points = 180;
    state.toasts = [{ msg: 'Chopped pine — +2 timber', life: 1 }];
  } else if (shot === 'night') {
    // Night threat: wolves lunging at the firelight under a Blood Moon.
    state.hour = 21.5;
    state.night = 2;
    state.event = { id: 'bloodmoon', name: 'Blood Moon', blurb: 'Wolves bolder tonight, pelts worth double' };
    state.hero.x = 600; state.hero.y = 500; state.hero.swing = 0.9; state.hero.torchLit = true;
    state.hero.health = 64; state.hero.hunger = 52; state.hero.warmth = 74;
    state.scout.x = 720; state.scout.y = 430; state.scout.task = 'COVERING THE FIRE';
    state.structures.palisade.built = 3;
    state.fire.fuel = 62; state.fire.strength = 1.15;
    state.wolves[0].mood = 'LUNGING'; state.wolves[1].mood = 'CIRCLING';
    state.wolves[2].mood = 'LUNGING'; state.wolves[3].mood = 'STALKING';
    setInv({ timber: 3, stone: 2, berries: 2, meat: 4, torch: 2, axe: 1, rope: 1, herbs: 2, pelt: 1 });
    state.points = 410;
    state.toasts = [{ msg: 'Bramble lunges — torch him back!', life: 1 }];
  } else if (shot === 'dawn') {
    // Dawn overview: the camp held, the score panel over the valley.
    state.hour = 6.2;
    state.night = 3;
    state.event = null;
    state.screen = 'dawn';
    state.hero.x = 580; state.hero.y = 480;
    state.hero.health = 78; state.hero.hunger = 60; state.hero.warmth = 82;
    state.structures.palisade.built = 4;
    state.structures.smokehouse.done = true; state.structures.smokehouse.progress = 1;
    state.fire.fuel = 30; state.fire.strength = 0.6;
    state.wolves.forEach((w) => { w.x = 1100; w.y = 320; w.mood = 'RETREATING'; });
    state.scores = [
      { night: 1, survived: 100, gathered: 48, built: 25, wolves: 20, total: 193 },
      { night: 2, survived: 100, gathered: 66, built: 50, wolves: 40, total: 256 },
    ];
    setInv({ timber: 6, stone: 5, berries: 4, meat: 6, torch: 1, axe: 1, rope: 3, herbs: 2, pelt: 3 });
    state.points = 520;
  }
}

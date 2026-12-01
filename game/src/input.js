// Emberfall Vale — input: keyboard state, mouse position and clicks,
// mapped to canvas coordinates. One small module, no game logic.

export function makeInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0, down: false };
  const pressed = new Set();

  function toCanvas(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
  }

  function onKeyDown(e) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
  }
  function onKeyUp(e) {
    keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  }
  function onMove(e) { const p = toCanvas(e); mouse.x = p.x; mouse.y = p.y; }
  function onDown(e) {
    const p = toCanvas(e);
    mouse.x = p.x; mouse.y = p.y; mouse.down = true;
    mouse.clicked = true; mouse.clickX = p.x; mouse.clickY = p.y;
  }
  function onUp() { mouse.down = false; }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMove);
  canvas.addEventListener('mousedown', onDown);
  window.addEventListener('mouseup', onUp);

  return {
    keys, mouse, pressed,
    wasPressed(k) { return pressed.has(k); },
    endFrame() { pressed.clear(); mouse.clicked = false; },
    axis() {
      let x = 0, y = 0;
      if (keys.has('a') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('d') || keys.has('ArrowRight')) x += 1;
      if (keys.has('w') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('s') || keys.has('ArrowDown')) y += 1;
      return { x, y };
    },
  };
}

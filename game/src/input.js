// input.js: keyboard and mouse, with edge detection.
// The game reads held keys for movement and "just pressed" edges for
// actions, so a tap passes once instead of every frame. Mouse clicks
// arrive in canvas coordinates, ready for pass targeting.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set(); // currently held, by e.code
    this.pressed = new Set(); // pressed since the last frame was read
    this.released = new Set(); // released since the last frame was read
    this.clicks = []; // {x, y} in canvas pixels, since the last frame
    this.move = { x: 0, y: 0 }; // last mouse position, canvas pixels
    this.anyGesture = false;

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
      this.anyGesture = true;
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      this.released.add(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.pressed.clear();
    });
    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      this.clicks.push({ x, y });
      this.move = { x, y };
      this.anyGesture = true;
    });
    canvas.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.move = {
        x: ((e.clientX - rect.left) / rect.width) * canvas.width,
        y: ((e.clientY - rect.top) / rect.height) * canvas.height,
      };
    });
  }

  // Movement vector from WASD or arrows, normalized.
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.sqrt(2);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  get sprint() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  get shootHeld() {
    return this.keys.has('KeyC') || this.keys.has('Space');
  }

  wasPressed(code) {
    return this.pressed.has(code);
  }

  wasReleased(code) {
    return this.released.has(code);
  }

  // Take the clicks queued since the last frame and clear them.
  takeClicks() {
    const out = this.clicks;
    this.clicks = [];
    return out;
  }

  // Call at the end of each frame: edges live for exactly one frame.
  endFrame() {
    this.pressed.clear();
    this.released.clear();
  }
}

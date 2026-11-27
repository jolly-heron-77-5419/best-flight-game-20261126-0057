// Skylane Courier — keyboard, mouse and touch steering. The stick is the
// arrow keys (or a mouse drag); W/S work the throttle, Space is the airbrake.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered keys, consumed once
    this.mouseDown = false;
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseActive = false;
    this.touchActive = false;
    this.canvas = canvas;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown = false;
      this.mouseActive = false;
    });

    canvas.addEventListener('mousedown', (e) => {
      this.mouseDown = true;
      this.mouseActive = true;
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });
    window.addEventListener('mousemove', (e) => {
      if (this.mouseDown) {
        this.mouseX = e.clientX;
        this.mouseY = e.clientY;
      }
    });
    window.addEventListener('mouseup', () => {
      this.mouseDown = false;
      this.mouseActive = false;
    });
    canvas.addEventListener('touchstart', (e) => {
      this.touchActive = true;
      this.mouseX = e.touches[0].clientX;
      this.mouseY = e.touches[0].clientY;
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      this.mouseX = e.touches[0].clientX;
      this.mouseY = e.touches[0].clientY;
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchend', () => { this.touchActive = false; });
  }

  // True once after the key goes down; call once per frame per key.
  consume(code) {
    if (this.pressed.has(code)) {
      this.pressed.delete(code);
      return true;
    }
    return false;
  }

  endFrame() { this.pressed.clear(); }

  // Stick position: -1..1 pitch (up is positive) and roll (right positive).
  // A mouse or touch drag steers toward the pointer; keys override it.
  axes(w, h) {
    let pitch = 0;
    let roll = 0;
    if (this.keys.has('ArrowUp')) pitch += 1;
    if (this.keys.has('ArrowDown')) pitch -= 1;
    if (this.keys.has('ArrowLeft')) roll -= 1;
    if (this.keys.has('ArrowRight')) roll += 1;
    if (this.keys.has('KeyA')) roll -= 1;
    if (this.keys.has('KeyD')) roll += 1;
    if (pitch === 0 && roll === 0 && (this.mouseActive || this.touchActive)) {
      let dx = (this.mouseX - w / 2) / (w * 0.32);
      let dy = (this.mouseY - h * 0.55) / (h * 0.3);
      if (Math.abs(dx) < 0.08) dx = 0; // dead zone so the stick never jitters
      if (Math.abs(dy) < 0.08) dy = 0;
      roll = Math.max(-1, Math.min(1, dx));
      pitch = Math.max(-1, Math.min(1, -dy));
    }
    return {
      pitch,
      roll,
      throttleUp: this.keys.has('KeyW'),
      throttleDown: this.keys.has('KeyS'),
      brake: this.keys.has('Space'),
    };
  }
}

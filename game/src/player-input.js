// Keyboard and mouse: move the mouse to set the broom line, wheel or
// up/down for weight, Q/E for handle, click or Enter to deliver. While
// your stone runs, holding the button or Space sweeps. P pauses, R
// restarts the match, H shows help, T opens target practice, 1/2/3 set
// the Frost skip's level.

export function createPlayerInput(canvas, handlers) {
  const input = {
    mouseX: 900, mouseY: 330,
    power: 32,
    spin: 0.7,
    sweeping: false,
    keys: new Set(),
  };

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  canvas.addEventListener("mousemove", (event) => {
    const p = toCanvas(event);
    input.mouseX = p.x; input.mouseY = p.y;
  });

  canvas.addEventListener("mousedown", (event) => {
    handlers.onGesture();
    input.sweeping = true;
    handlers.onPress();
    event.preventDefault();
  });
  window.addEventListener("mouseup", () => { input.sweeping = input.keys.has(" "); });

  canvas.addEventListener("wheel", (event) => {
    input.power = clampPower(input.power + (event.deltaY < 0 ? 1.5 : -1.5));
    event.preventDefault();
  }, { passive: false });

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    input.keys.add(key);
    if (key === " ") { input.sweeping = true; handlers.onGesture(); event.preventDefault(); }
    if (key === "arrowup") input.power = clampPower(input.power + 1);
    if (key === "arrowdown") input.power = clampPower(input.power - 1);
    if (key === "q") input.spin = cycleSpin(input.spin, -1);
    if (key === "e") input.spin = cycleSpin(input.spin, 1);
    if (key === "enter") { handlers.onGesture(); handlers.onPress(); }
    if (key === "p") handlers.onPause();
    if (key === "r") handlers.onRestart();
    if (key === "h") handlers.onHelp();
    if (key === "t") handlers.onPractice();
    if (key === "1" || key === "2" || key === "3") handlers.onDifficulty(Number(key) - 1);
    if (key === "m") handlers.onMute();
  });
  window.addEventListener("keyup", (event) => {
    const key = event.key.toLowerCase();
    input.keys.delete(key);
    if (key === " ") input.sweeping = false;
  });

  return input;
}

export function clampPower(power) {
  return Math.max(6, Math.min(96, power));
}

// Handle settings from a flat out-turn to a hard in-turn.
export const SPIN_STEPS = [-1, -0.7, -0.4, 0, 0.4, 0.7, 1];

export function cycleSpin(current, direction) {
  let idx = SPIN_STEPS.findIndex((s) => Math.abs(s - current) < 0.01);
  if (idx === -1) idx = 3;
  idx = Math.max(0, Math.min(SPIN_STEPS.length - 1, idx + direction));
  return SPIN_STEPS[idx];
}

export function spinLabel(spin) {
  if (spin === 0) return "No handle (straight)";
  const turn = spin > 0 ? "In-turn" : "Out-turn";
  const amount = Math.abs(spin) >= 0.95 ? "hard" : Math.abs(spin) >= 0.6 ? "normal" : "soft";
  return `${turn}, ${amount}`;
}

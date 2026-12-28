// Stone physics: ice friction, curl from handle rotation, sweeping relief,
// and elastic stone-on-stone collisions. Pure functions over plain stone
// objects so the AI planner and the headless tests run the same code the
// live game runs.

import { SHEET, isOutOfPlay } from "./sheet-geometry.js";

export const ICE = {
  friction: 0.62, // m/s^2 of deceleration on unswept pebbled ice
  sweptFrictionFactor: 0.87, // sweeping melts a film: stone runs farther
  sweptCurlFactor: 0.45, // and holds its line instead of curling
  curlRate: 0.0115, // heading change per second at draw weight, full handle
  restitution: 0.92, // granite on granite keeps most of the energy
  stopSpeed: 0.035, // below this a stone is at rest
  releaseSpeedMin: 4.2, // guard weight
  releaseSpeedMax: 9.2, // firm takeout weight
};

let nextStoneId = 1;

export function createStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x, y,
    vx: 0, vy: 0,
    spin: 0, // -1..1 handle rotation, sign picks the curl direction
    angle: 0, // handle orientation, for drawing the rotation
    moving: false,
    live: true, // false once removed: hogged, out the side, out the back
    touchedStone: false,
    crossedHog: false,
    delivered: false, // true for the stone just thrown, until it rests
  };
}

export function releaseStone(stone, aimAngle, power, spin) {
  const speed = ICE.releaseSpeedMin + (power / 100) * (ICE.releaseSpeedMax - ICE.releaseSpeedMin);
  stone.vx = Math.cos(aimAngle) * speed;
  stone.vy = Math.sin(aimAngle) * speed;
  stone.spin = spin;
  stone.moving = true;
  stone.delivered = true;
  stone.touchedStone = false;
  stone.crossedHog = false;
  return speed;
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function weightLabel(power) {
  if (power < 22) return "Guard weight";
  if (power < 38) return "Draw weight";
  if (power < 52) return "Hack weight";
  if (power < 72) return "Control takeout";
  return "Firm takeout";
}

// One physics step for every live stone. `sweeping` is true while brushes
// work the delivered stone; only that stone gets the friction relief.
export function stepStonePhysics(stones, dt, sweeping, events) {
  for (const stone of stones) {
    if (!stone.live || !stone.moving) continue;
    const speed = stoneSpeed(stone);
    if (speed <= ICE.stopSpeed) {
      stone.vx = 0; stone.vy = 0; stone.moving = false;
      continue;
    }
    const swept = sweeping && stone.delivered;
    // Curl: the rotating stone grips the pebble and bends toward its spin.
    // The bend sharpens as the stone slows, which is why late sweeping
    // straightens the finish of a draw.
    const curl = stone.spin * ICE.curlRate * (5.6 / Math.max(speed, 1.4))
      * (swept ? ICE.sweptCurlFactor : 1);
    const cos = Math.cos(curl * dt);
    const sin = Math.sin(curl * dt);
    const vx = stone.vx * cos - stone.vy * sin;
    const vy = stone.vx * sin + stone.vy * cos;
    stone.vx = vx; stone.vy = vy;
    const decel = ICE.friction * (swept ? ICE.sweptFrictionFactor : 1);
    const newSpeed = Math.max(0, speed - decel * dt);
    stone.vx *= newSpeed / speed;
    stone.vy *= newSpeed / speed;
    stone.x += stone.vx * dt;
    stone.y += stone.vy * dt;
    stone.angle += stone.spin * dt * 1.9;
    if (stone.x - SHEET.stoneRadius > SHEET.hogLineX) stone.crossedHog = true;
    if (isOutOfPlay(stone)) {
      stone.live = false;
      stone.moving = false;
      if (events) events.push({ type: "out", stone });
    }
  }
  collideStones(stones, events);
}

// Equal-mass elastic collisions with a small energy loss. A head-on hit
// transfers nearly all the speed (the takeout); a thin clip sends both
// stones off at angles (the raise and the roll).
export function collideStones(stones, events) {
  const minDist = SHEET.stoneRadius * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (!a.live) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (!b.live) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDist * minDist || distSq === 0) continue;
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;
      // Separate the overlap first so resting stones never interpenetrate.
      const push = (minDist - dist) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const relAlongNormal = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (relAlongNormal <= 0) continue;
      const impulse = ((1 + ICE.restitution) / 2) * relAlongNormal;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      a.moving = stoneSpeed(a) > ICE.stopSpeed;
      b.moving = stoneSpeed(b) > ICE.stopSpeed;
      a.touchedStone = true;
      b.touchedStone = true;
      // A struck stone picks up a whisper of the shooter's handle.
      if (a.delivered) b.spin = a.spin * 0.35;
      if (b.delivered) a.spin = b.spin * 0.35;
      if (events) events.push({ type: "hit", a, b, strength: relAlongNormal });
    }
  }
}

export function anyStoneMoving(stones) {
  return stones.some((s) => s.live && s.moving);
}

// Hog rule: a delivered stone that stops short of the far hog line without
// touching another stone is removed from play.
export function applyHogRule(stones, events) {
  for (const stone of stones) {
    if (stone.live && stone.delivered && !stone.crossedHog && !stone.touchedStone) {
      stone.live = false;
      if (events) events.push({ type: "hogged", stone });
      return stone;
    }
  }
  return null;
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

// Run a whole delivery to rest on a clone. The AI planner scores hundreds
// of these; the aim preview draws the path of one.
export function simulateDelivery(stones, team, aimAngle, power, spin, options = {}) {
  const sim = cloneStones(stones).filter((s) => s.live);
  for (const s of sim) { s.delivered = false; s.moving = false; s.vx = 0; s.vy = 0; }
  const shooter = createStone(team, SHEET.hackX, 0);
  sim.push(shooter);
  releaseStone(shooter, aimAngle, power, spin);
  const path = options.recordPath ? [{ x: shooter.x, y: shooter.y }] : null;
  const dt = options.dt || 1 / 60;
  const sweepFrom = options.sweepFromX ?? Infinity;
  let steps = 0;
  while (anyStoneMoving(sim) && steps < 60 * 30) {
    stepStonePhysics(sim, dt, shooter.x >= sweepFrom, null);
    steps++;
    if (path && steps % 4 === 0) path.push({ x: shooter.x, y: shooter.y });
  }
  applyHogRule(sim, null);
  if (path) path.push({ x: shooter.x, y: shooter.y });
  return { stones: sim, shooter, path, seconds: steps * dt };
}

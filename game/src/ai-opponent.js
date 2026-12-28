// The Frost skip. It reads the house the way a skip does (who is shot, where
// the guards sit, whether it holds the hammer, how many stones are left),
// calls a shot type, then searches aim, weight and handle by simulating
// whole deliveries on the real physics and scoring the position each one
// leaves. Difficulty is execution error, not dumber choices.

import { SHEET, distanceToButton, isInHouse } from "./sheet-geometry.js";
import { simulateDelivery } from "./stone-physics.js";
import { currentCount, stonesInHouse } from "./end-scoring.js";

export function readHouse(stones, team) {
  const inHouse = stonesInHouse(stones);
  const count = currentCount(stones);
  const guards = stones.filter((s) => s.live && !isInHouse(s) && s.x > SHEET.hogLineX && s.x < SHEET.teeX);
  return {
    shotTeam: count.team,
    count: count.count,
    myBest: inHouse.find((s) => s.team === team) || null,
    theirBest: inHouse.find((s) => s.team !== team) || null,
    myGuards: guards.filter((s) => s.team === team),
    theirGuards: guards.filter((s) => s.team !== team),
    inHouse,
  };
}

// Position value from `team`'s side: points it would score now, stones
// buried behind guards, and how close its best sits to the button.
export function evaluatePosition(stones, team) {
  const count = currentCount(stones);
  let value = 0;
  if (count.team === team) value += count.count * 3.2;
  else if (count.team !== -1) value -= count.count * 3.2;
  for (const stone of stones) {
    if (!stone.live) continue;
    const d = distanceToButton(stone);
    const sign = stone.team === team ? 1 : -1;
    if (isInHouse(stone)) value += sign * Math.max(0, 2.1 - d) * 0.9;
    else if (stone.x > SHEET.hogLineX && stone.x < SHEET.teeX && Math.abs(stone.y) < 1.5) {
      value += sign * 0.55; // a guard in front of the house is worth having
    }
  }
  return value;
}

function aimAt(x, y) {
  return Math.atan2(y, x - SHEET.hackX);
}

// Candidate deliveries for one called shot. Each carries the broom line
// (aim angle), the weight and the handle the search will test.
export function candidateDeliveries(stones, team, call) {
  const house = readHouse(stones, team);
  const out = [];
  const add = (kind, angle, power, spin) => out.push({ kind, angle, power, spin });
  if (call === "takeout" || call === "freeze") {
    const target = house.theirBest;
    if (target) {
      for (const off of [-0.16, -0.08, 0, 0.08, 0.16]) {
        for (const power of call === "takeout" ? [52, 60, 68, 78] : [34, 38, 42]) {
          for (const spin of [-0.7, 0.7]) {
            add(call, aimAt(target.x, target.y + off) - spin * 0.016, power, spin);
          }
        }
      }
    }
  }
  if (call === "guard") {
    for (const gx of [26.2, 27.0, 27.8]) {
      for (const gy of [-0.9, -0.45, 0, 0.45, 0.9]) {
        for (const spin of [-0.8, 0.8]) {
          add("guard", aimAt(gx, gy) - spin * 0.02, 24 + (gx - 26.2) * 3.4, spin);
        }
      }
    }
  }
  // Draws are always on the table: button, top four, back four, wings.
  const spots = [
    [SHEET.teeX, 0], [SHEET.teeX - 0.55, 0.3], [SHEET.teeX - 0.55, -0.3],
    [SHEET.teeX + 0.55, 0.25], [SHEET.teeX + 0.55, -0.25],
    [SHEET.teeX - 0.2, 0.85], [SHEET.teeX - 0.2, -0.85],
    [SHEET.teeX + 0.9, 0], [SHEET.teeX - 1.1, 0],
  ];
  for (const [x, y] of spots) {
    for (const power of [29, 31.5, 34]) {
      for (const spin of [-0.9, -0.45, 0.45, 0.9]) {
        add("draw", aimAt(x, y) - spin * 0.03, power, spin);
      }
    }
  }
  return out;
}

// The call: protect a lead with guards, chase with draws, clear shot stone
// when the other team is counting, freeze when a takeout would open the
// house up. Last stone with hammer is played for the deuce.
export function callShot(stones, team, context) {
  const house = readHouse(stones, team);
  const { stonesLeft, hasHammer, end, endsTotal, scoreDiff } = context;
  if (house.shotTeam === team && house.count >= 1 && stonesLeft > 2) return "guard";
  if (house.shotTeam !== -1 && house.shotTeam !== team) {
    if (house.theirGuards.length && stonesLeft <= 2) return "freeze";
    if (house.count >= 2 || stonesLeft <= 3) return "takeout";
    return hasHammer ? "draw" : "takeout";
  }
  if (hasHammer && stonesLeft <= 2 && house.myBest) return "draw";
  if (!hasHammer && end >= endsTotal && scoreDiff < 0) return "guard";
  return house.myBest ? "guard" : "draw";
}

const EXECUTION_ERROR = [
  { angle: 0.006, power: 2.6 }, // Club
  { angle: 0.0032, power: 1.5 }, // League
  { angle: 0.0016, power: 0.8 }, // Skip
];

export function chooseAiShot(stones, team, context, rng) {
  const call = callShot(stones, team, context);
  const candidates = candidateDeliveries(stones, team, call);
  let best = null;
  for (const cand of candidates) {
    const result = simulateDelivery(stones, team, cand.angle, cand.power, cand.spin, { dt: 1 / 30 });
    let value = evaluatePosition(result.stones, team);
    if (!result.shooter.live) value -= 1.4; // hogged or through the house
    if (cand.kind === call) value += 0.35; // play the called shot on ties
    if (!best || value > best.value) best = { ...cand, value };
  }
  const err = EXECUTION_ERROR[context.difficulty] || EXECUTION_ERROR[1];
  const gauss = () => (rng() + rng() + rng() - 1.5) / 1.5;
  return {
    kind: best.kind,
    call,
    angle: best.angle + gauss() * err.angle,
    power: Math.max(8, Math.min(96, best.power + gauss() * err.power)),
    spin: best.spin,
    plannedValue: best.value,
  };
}

export function describeAiShot(shot) {
  const handle = shot.spin > 0 ? "in-turn" : "out-turn";
  const names = {
    draw: "Draw to the button",
    guard: "Guard out front",
    takeout: "Takeout on shot stone",
    freeze: "Freeze onto shot stone",
  };
  return `${names[shot.kind] || "Draw"}, ${handle} handle`;
}

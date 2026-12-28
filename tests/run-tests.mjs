// Headless checks over the same modules the browser runs: delivery
// weights, curl, sweeping, collisions, hog rule, end scoring, hammer,
// turn order, the free guard zone, and the Frost skip's shot choices.

import assert from "node:assert";
import { SHEET } from "../game/src/sheet-geometry.js";
import { createStone, simulateDelivery, weightLabel } from "../game/src/stone-physics.js";
import { scoreEnd, currentCount, nextHammer } from "../game/src/end-scoring.js";
import { createMatch, teamToThrow, recordDelivery, settleAfterDelivery, startNextEnd, enforceFreeGuardZone, snapshotGuards } from "../game/src/match-state.js";
import { chooseAiShot, callShot, evaluatePosition } from "../game/src/ai-opponent.js";
import { clampPower, cycleSpin, spinLabel } from "../game/src/player-input.js";
import { isInGuardZone } from "../game/src/sheet-geometry.js";

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`ok ${passed} - ${name}`);
}
const stoneAt = (team, x, y) => { const s = createStone(team, x, y); s.crossedHog = true; return s; };

check("draw weight stops in the house", () => {
  const r = simulateDelivery([], 0, 0, 32, 0);
  assert(r.shooter.live && Math.abs(r.shooter.x - SHEET.teeX) < 0.6, `rest ${r.shooter.x}`);
});
check("guard weight stops short of the house but past the hog line", () => {
  const r = simulateDelivery([], 0, 0, 26, 0);
  assert(r.shooter.live && r.shooter.x > SHEET.hogLineX && r.shooter.x < SHEET.teeX - 1.5, `rest ${r.shooter.x}`);
});
check("too light is hogged and removed", () => {
  const r = simulateDelivery([], 0, 0, 18, 0);
  assert(!r.shooter.live);
});
check("firm takeout weight runs through the house", () => {
  const r = simulateDelivery([], 0, 0, 85, 0);
  assert(!r.shooter.live);
});
check("handle curls the stone both ways", () => {
  const inTurn = simulateDelivery([], 0, 0, 32, 1);
  const outTurn = simulateDelivery([], 0, 0, 32, -1);
  assert(inTurn.shooter.y > 0.8 && outTurn.shooter.y < -0.8, `${inTurn.shooter.y} / ${outTurn.shooter.y}`);
});
check("sweeping adds length and holds the line", () => {
  const plain = simulateDelivery([], 0, 0, 30, 0.7);
  const swept = simulateDelivery([], 0, 0, 30, 0.7, { sweepFromX: 10 });
  assert(swept.shooter.x > plain.shooter.x + 0.8, `${plain.shooter.x} -> ${swept.shooter.x}`);
  assert(Math.abs(swept.shooter.y) < Math.abs(plain.shooter.y) + 0.35);
});
check("head-on takeout removes the target stone", () => {
  const target = stoneAt(1, SHEET.teeX, 0);
  const r = simulateDelivery([target], 0, 0, 68, 0);
  const struck = r.stones.find((s) => s.team === 1);
  assert(!struck.live, `target rest ${struck.x},${struck.y} live=${struck.live}`);
});
check("thin clip rolls both stones off line", () => {
  const target = stoneAt(1, SHEET.teeX, 0.42);
  const r = simulateDelivery([target], 0, 0, 55, 0);
  const struck = r.stones.find((s) => s.team === 1);
  assert(Math.abs(struck.y) > 0.5, `target y ${struck.y}`);
});
check("wide delivery leaves the side of the sheet", () => {
  const r = simulateDelivery([], 0, 0.1, 60, 1);
  assert(!r.shooter.live);
});
check("weight bands read in shot order", () => {
  assert.equal(weightLabel(15), "Guard weight");
  assert.equal(weightLabel(32), "Draw weight");
  assert.equal(weightLabel(80), "Firm takeout");
});

check("closest stone scores, count stops at opponent best", () => {
  const stones = [stoneAt(0, 29.5, 0.2), stoneAt(0, 29.9, -0.4), stoneAt(1, 28.9, 0.5), stoneAt(0, 28.6, -0.9)];
  assert.deepEqual(scoreEnd(stones), { scoringTeam: 0, points: 2, blank: false });
  assert.deepEqual(currentCount(stones), { team: 0, count: 2 });
});
check("empty house is a blank and keeps the hammer", () => {
  const result = scoreEnd([stoneAt(0, 27, 0)]);
  assert(result.blank);
  assert.equal(nextHammer(1, result), 1);
});
check("hammer passes to the team that did not score", () => {
  assert.equal(nextHammer(0, { scoringTeam: 0, points: 2, blank: false }), 1);
  assert.equal(nextHammer(0, { scoringTeam: 1, points: 1, blank: false }), 0);
});

check("non-hammer throws first and teams alternate eight each", () => {
  const m = createMatch(1);
  const order = [];
  while (teamToThrow(m) !== -1) {
    order.push(teamToThrow(m));
    recordDelivery(m, teamToThrow(m), "draw");
  }
  assert.equal(order.length, 16);
  assert.equal(order[0], 1);
  assert.equal(order[15], 0);
});
check("full end settles, scores, and starts the next end", () => {
  const m = createMatch(1);
  m.stones = [stoneAt(0, 29.5, 0.15), stoneAt(1, 30.2, 0.6)];
  for (let i = 0; i < 16; i++) recordDelivery(m, teamToThrow(m), "draw");
  const settled = settleAfterDelivery(m);
  assert.equal(settled.state, "end");
  assert.equal(m.totals[0], 1);
  assert.equal(m.hammer, 1);
  assert.equal(startNextEnd(m), 0);
  assert.equal(m.end, 2);
});
check("tied match after four ends plays an extra end", () => {
  const m = createMatch(1);
  m.end = 4; m.totals = [3, 2]; // Frost scores one to tie 3-3
  m.stones = [stoneAt(1, 29.5, 0.1)];
  for (let i = 0; i < 16; i++) recordDelivery(m, teamToThrow(m), "draw");
  const settled = settleAfterDelivery(m);
  assert.equal(settled.state, "end");
  assert.equal(m.endsTotal, 5);
});
check("free guard zone restores an early-removed guard", () => {
  const m = createMatch(1);
  const guard = stoneAt(1, 27.2, 0.1);
  assert(isInGuardZone(guard));
  m.stones = [guard];
  const snapshot = snapshotGuards(m.stones, 0);
  const ids = new Set([guard.id]);
  const shooter = stoneAt(0, 29, 0);
  m.stones.push(shooter);
  guard.live = false;
  m.thrown = [1, 1];
  assert(enforceFreeGuardZone(m, snapshot, shooter, ids));
  assert(guard.live && guard.x === 27.2 && !shooter.live);
});

let seed = 99;
const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const aiContext = { stonesLeft: 4, hasHammer: false, end: 2, endsTotal: 4, scoreDiff: 0, difficulty: 2 };

check("AI calls a takeout when the other team lies two late", () => {
  const stones = [stoneAt(0, 29.5, 0.15), stoneAt(0, 29.9, -0.4)];
  assert.equal(callShot(stones, 1, { ...aiContext, stonesLeft: 2 }), "takeout");
});
check("AI guards its own shot stone", () => {
  const stones = [stoneAt(1, 29.5, 0.15)];
  assert.equal(callShot(stones, 1, aiContext), "guard");
});
check("AI chosen shot is a legal delivery that improves or holds position", () => {
  const stones = [stoneAt(0, 29.5, 0.2), stoneAt(1, 30.3, 0.8), stoneAt(0, 27.1, 0)];
  const before = evaluatePosition(stones, 1);
  const shot = chooseAiShot(stones, 1, aiContext, rng);
  assert(shot.power >= 8 && shot.power <= 96 && Math.abs(shot.angle) < 0.12);
  const r = simulateDelivery(stones, 1, shot.angle, shot.power, shot.spin);
  assert(evaluatePosition(r.stones, 1) > before - 1.5, `before ${before}`);
});
check("AI draw on an empty house lands a stone in play", () => {
  const shot = chooseAiShot([], 1, { ...aiContext, hasHammer: true }, rng);
  const r = simulateDelivery([], 1, shot.angle, shot.power, shot.spin);
  assert(r.shooter.live, `kind ${shot.kind} rest ${r.shooter.x},${r.shooter.y}`);
});

check("input helpers clamp and cycle sanely", () => {
  assert.equal(clampPower(200), 96);
  assert.equal(clampPower(-5), 6);
  assert.equal(cycleSpin(1, 1), 1);
  assert.equal(cycleSpin(-1, -1), -1);
  assert(spinLabel(0.7).startsWith("In-turn"));
  assert(spinLabel(-0.4).startsWith("Out-turn"));
});

console.log(`\n${passed} checks passed`);

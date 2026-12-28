// Button & Brush: a four-end curling match against the Frost skip.
// This file owns the clock and the turn flow; physics, scoring, the AI
// planner, sweeping, input, audio and drawing live in their own modules.

import { SHEET, TEAMS, isInGuardZone, distanceToButton, isInHouse } from "./sheet-geometry.js";
import { createStone, releaseStone, stepStonePhysics, anyStoneMoving, applyHogRule, simulateDelivery, stoneSpeed, weightLabel } from "./stone-physics.js";
import { currentCount, shotStone } from "./end-scoring.js";
import { chooseAiShot, describeAiShot } from "./ai-opponent.js";
import { createMatch, teamToThrow, stonesLeftFor, recordDelivery, settleAfterDelivery, startNextEnd, updateShotStats, snapshotGuards, enforceFreeGuardZone } from "./match-state.js";
import { createBrushTrail, updateBrushTrail, brushHeadPositions, aiShouldSweep } from "./sweeping-brush.js";
import { createIceAudio } from "./ice-audio.js";
import { createPlayerInput, spinLabel } from "./player-input.js";
import { renderFrame, worldFromPixel } from "./rink-rendering.js";
import { buildStagedShot } from "./staged-shots.js";

const canvas = document.getElementById("rink");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const staged = params.get("shot");

let rngState = Number(params.get("seed") || 20261229);
function rng() {
  rngState = (rngState * 1103515245 + 12345) % 2147483648;
  return rngState / 2147483648;
}

const audio = createIceAudio();
let match = createMatch(1);
let trail = createBrushTrail();
let message = "Frost throws first. You hold the hammer in end one.";
let callText = "";
let delivered = null;
let deliveredKind = "draw";
let opponentSnapshot = [];
let guardSnapshot = [];
let guardIds = new Set();
let aiTimer = 1.4;
let banner = null;
let bannerTimer = 0;
let paused = false;
let showHelp = false;
let muted = false;
let practice = null;
let restTimer = 0;

const input = createPlayerInput(canvas, {
  onGesture: () => { if (!muted) audio.ensureContext(); },
  onPress: () => {
    if (staged || paused || showHelp) return;
    if (practice) { if (!delivered) deliver(0, aimAngle(), input.power, input.spin, "practice"); return; }
    if (match.phase === "aim" && teamToThrow(match) === 0) {
      deliver(0, aimAngle(), input.power, input.spin, playerShotKind());
    }
  },
  onPause: () => { paused = !paused; },
  onRestart: () => restartMatch(match.difficulty),
  onHelp: () => { showHelp = !showHelp; },
  onPractice: () => togglePractice(),
  onDifficulty: (level) => {
    match.difficulty = level;
    message = `Frost skip level: ${["Club", "League", "Skip"][level]}.`;
  },
  onMute: () => { muted = !muted; if (muted) audio.setLevels(0, false); },
});

function restartMatch(difficulty) {
  match = createMatch(difficulty);
  trail = createBrushTrail();
  delivered = null;
  banner = null;
  practice = null;
  aiTimer = 1.4;
  message = "New match. Frost throws first, you hold the hammer.";
  callText = "";
}

function togglePractice() {
  if (practice) { restartMatch(match.difficulty); return; }
  practice = { target: randomTarget(), score: 0, thrown: 0 };
  match = createMatch(match.difficulty);
  match.phase = "practice";
  delivered = null;
  message = "Target practice: stop your stone on the gold ring. T returns to the match.";
  callText = "Practice score: 0 from 0 stones";
}

function randomTarget() {
  return { x: SHEET.teeX - 1.4 + rng() * 2.6, y: (rng() - 0.5) * 2.6 };
}

function broomPoint() {
  const w = worldFromPixel(input.mouseX, input.mouseY);
  return {
    x: Math.max(16, Math.min(32, w.x)),
    y: Math.max(-2.4, Math.min(2.4, w.y)),
  };
}

function aimAngle() {
  const broom = broomPoint();
  const angle = Math.atan2(broom.y, broom.x - SHEET.hackX);
  return Math.max(-0.1, Math.min(0.1, angle));
}

function playerShotKind() {
  if (input.power >= 52) return "takeout";
  if (input.power < 22) return "guard";
  return "draw";
}

function deliver(team, angle, power, spin, kind) {
  opponentSnapshot = match.stones.filter((s) => s.live && s.team !== team).map((s) => s.id);
  guardSnapshot = snapshotGuards(match.stones, team);
  guardIds = new Set(match.stones.filter((s) => s.live && s.team !== team && isInGuardZone(s)).map((s) => s.id));
  const stone = createStone(team, SHEET.hackX, 0);
  match.stones.push(stone);
  releaseStone(stone, angle, power, spin);
  delivered = stone;
  deliveredKind = kind;
  if (!practice) recordDelivery(match, team, kind);
  match.phase = "sliding";
  restTimer = 0;
  if (!muted) audio.releaseClick();
  message = team === 0
    ? `${weightLabel(power)}, ${spinLabel(spin).toLowerCase()}. Sweep it home.`
    : `Rime delivers: ${callText.replace("Frost call: ", "")}.`;
}

function aiDeliver() {
  const context = {
    stonesLeft: stonesLeftFor(match, 1),
    hasHammer: match.hammer === 1,
    end: match.end,
    endsTotal: match.endsTotal,
    scoreDiff: match.totals[1] - match.totals[0],
    difficulty: match.difficulty,
  };
  const shot = chooseAiShot(match.stones, 1, context, rng);
  callText = `Frost call: ${describeAiShot(shot)}`;
  deliver(1, shot.angle, shot.power, shot.spin, shot.kind);
}

function settleDelivery() {
  const shooter = delivered;
  delivered = null;
  const events = [];
  const hogged = applyHogRule(match.stones, events);
  const fgz = !practice && enforceFreeGuardZone(match, guardSnapshot, shooter, guardIds);
  const removedOpponents = opponentSnapshot.filter((id) => {
    const s = match.stones.find((st) => st.id === id);
    return s && !s.live;
  }).length;
  if (!practice) {
    updateShotStats(match, shooter.team, shooter, removedOpponents);
    if (shooter.live && isInHouse(shooter)) match.stats[shooter.team].inHouse++;
    const d = distanceToButton(shooter);
    const stats = match.stats[shooter.team];
    if (shooter.live && (stats.closest === null || d < stats.closest)) stats.closest = d;
  }
  for (const s of match.stones) s.delivered = false;

  if (practice) {
    const d = Math.hypot(shooter.x - practice.target.x, shooter.y - practice.target.y);
    const points = !shooter.live ? 0 : d < 0.35 ? 5 : d < 0.7 ? 3 : d < 1.2 ? 1 : 0;
    practice.score += points;
    practice.thrown++;
    message = points ? `${points} points, ${d.toFixed(2)} m from the ring. Next target.` : "No points. Weight and handle again.";
    callText = `Practice score: ${practice.score} from ${practice.thrown} stones`;
    practice.target = randomTarget();
    match.stones = match.stones.filter((s) => s.live).slice(-5);
    match.phase = "practice";
    return;
  }

  const count = currentCount(match.stones);
  if (fgz) message = "Free guard zone: the guard goes back, the shooter comes out.";
  else if (hogged) message = `${TEAMS[shooter.team].name} hogged it. Stone removed.`;
  else if (!shooter.live) message = `${TEAMS[shooter.team].name} stone is out of play.`;
  else if (removedOpponents) message = `Takeout made. ${countText(count)}.`;
  else message = `${TEAMS[shooter.team].name} stone rests. ${countText(count)}.`;

  const settled = settleAfterDelivery(match);
  if (settled.state === "next") {
    match.phase = "aim";
    if (settled.team === 1) aiTimer = 1.5;
    else callText = playerCallHint(count);
  } else if (settled.state === "end") {
    const r = settled.result;
    if (!muted && r.points) audio.endScored(r.points);
    banner = {
      title: r.blank ? `End ${r.end} blanked` : `${TEAMS[r.scoringTeam].name} scores ${r.points}`,
      body: r.blank
        ? `${TEAMS[match.hammer].name} keeps the hammer for end ${match.end + 1}.`
        : `Score ${match.totals[0]}-${match.totals[1]}. Hammer passes to ${TEAMS[settled.nextHammer].name}.`,
    };
    bannerTimer = 3.6;
  } else if (settled.state === "match") {
    if (!muted) audio.endScored(3);
    banner = {
      title: settled.winner === 0 ? "Ember wins the match" : "Frost wins the match",
      body: `Final score ${match.totals[0]}-${match.totals[1]} over ${match.end} ends. Press R for a rematch, T for target practice.`,
    };
    bannerTimer = Infinity;
  }
}

function countText(count) {
  return count.team === -1 ? "House is empty" : `${TEAMS[count.team].name} lying ${count.count}`;
}

function playerCallHint(count) {
  const left = stonesLeftFor(match, 0);
  if (count.team === 1 && count.count >= 2) return "Call: takeout, or freeze and limit the damage";
  if (count.team === 0 && left > 1) return "Call: guard your shot stone";
  if (match.hammer === 0 && left === 1) return "Hammer stone: draw for the point, hit for two";
  return "Call: draw to the button, mind the guards";
}

function update(dt) {
  if (paused || showHelp || staged) return;
  if (banner && bannerTimer !== Infinity) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) {
      banner = null;
      if (match.phase === "endBreak") {
        const first = startNextEnd(match);
        trail = createBrushTrail();
        message = `End ${match.end}. ${TEAMS[first].name} throws first, ${TEAMS[match.hammer].name} has the hammer.`;
        if (first === 1) aiTimer = 1.5;
        else callText = playerCallHint({ team: -1, count: 0 });
      }
    }
    return;
  }
  if (banner) return;

  const playerTurn = practice || (match.phase === "aim" && teamToThrow(match) === 0);
  if (!practice && match.phase === "aim" && teamToThrow(match) === 1) {
    aiTimer -= dt;
    if (aiTimer <= 0) aiDeliver();
  }

  const sweepingNow = delivered && delivered.moving
    && (delivered.team === 0 ? input.sweeping : aiShouldSweep(delivered, deliveredKind));
  if (match.phase === "sliding" || practice) {
    const steps = Math.max(1, Math.round(dt / (1 / 240)));
    for (let i = 0; i < steps; i++) {
      const events = [];
      stepStonePhysics(match.stones, dt / steps, sweepingNow, events);
      for (const e of events) {
        if (e.type === "hit" && !muted) audio.stoneHit(e.strength);
      }
    }
    updateBrushTrail(trail, delivered, sweepingNow, dt);
    if (!muted) audio.setLevels(delivered ? stoneSpeed(delivered) : 0, sweepingNow);
    if (delivered && !anyStoneMoving(match.stones)) {
      restTimer += dt;
      if (restTimer > 0.45) settleDelivery();
    }
  } else {
    updateBrushTrail(trail, null, false, dt);
    if (!muted) audio.setLevels(0, false);
  }
  return { playerTurn, sweepingNow };
}

function currentAim() {
  const broom = broomPoint();
  const sim = simulateDelivery(match.stones, 0, aimAngle(), input.power, input.spin, { dt: 1 / 30, recordPath: true });
  return { broomX: broom.x, broomY: broom.y, path: sim.path };
}

function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last || now)) / 1000);
  frame.last = now;
  const live = update(dt) || {};
  if (staged) {
    const state = buildStagedShot(Number(staged));
    state.count = currentCount(state.match.stones);
    const shot = shotStone(state.match.stones);
    state.shotStoneId = shot ? shot.id : -1;
    state.phase = Number(staged) === 2 ? "sliding" : "aim";
    renderFrame(ctx, state);
    requestAnimationFrame(frame);
    return;
  }
  const shot = shotStone(match.stones);
  renderFrame(ctx, {
    match,
    trail,
    message,
    callText,
    input,
    phase: practice ? "aim" : match.phase,
    aim: (practice || (match.phase === "aim" && teamToThrow(match) === 0)) ? currentAim() : null,
    deliveredStone: null,
    brushHeads: delivered && delivered.moving ? brushHeadPositions(trail, delivered) : [],
    brushTeam: delivered ? delivered.team : 0,
    sweepingNow: Boolean(live.sweepingNow),
    practiceTarget: practice ? practice.target : null,
    banner,
    showHelp,
    paused,
    count: currentCount(match.stones),
    shotStoneId: shot ? shot.id : -1,
  });
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

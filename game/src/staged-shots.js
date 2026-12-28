// Deterministic staged positions behind ?shot=1..4, used to take the
// entry screenshots from the real renderer: a cover position with the aim
// curve up, a stone being swept down the sheet, a crowded house with a
// takeout called, and the score table after three ends.

import { createStone } from "./stone-physics.js";
import { createMatch } from "./match-state.js";

function placedStone(team, x, y, angle) {
  const stone = createStone(team, x, y);
  stone.angle = angle;
  stone.crossedHog = true;
  return stone;
}

function curvedTrail(fromX, fromY, toX, toY, bend, team) {
  const segments = [];
  for (let i = 0; i <= 46; i++) {
    const t = i / 46;
    segments.push({
      x: fromX + (toX - fromX) * t,
      y: fromY + (toY - fromY) * t + Math.sin(t * Math.PI) * bend,
      age: (1 - t) * 9,
      team,
    });
  }
  return { segments, active: true, scrubPhase: 2.2 };
}

export function buildStagedShot(n) {
  const match = createMatch(1);
  const state = {
    match,
    trail: { segments: [], active: false, scrubPhase: 0 },
    message: "",
    callText: "",
    input: { power: 32, spin: 0.7 },
    aim: null,
    deliveredStone: null,
    brushHeads: [],
    brushTeam: 0,
    sweepingNow: false,
    practiceTarget: null,
    banner: null,
    showHelp: false,
    paused: false,
  };
  if (n === 1) {
    match.end = 2;
    match.hammer = 0;
    match.totals = [1, 0];
    match.scoreByEnd = [{ end: 1, team: 0, points: 1 }];
    match.thrown = [5, 5];
    match.stones = [
      placedStone(1, 29.1, 0.42, 0.7),
      placedStone(0, 30.2, -0.6, 2.1),
      placedStone(1, 30.35, 0.85, 1.2),
      placedStone(0, 28.55, -0.95, 0.3),
      placedStone(1, 27.1, 0.15, 2.8),
      placedStone(0, 26.4, -0.55, 1.6),
      placedStone(1, 28.9, 1.55, 0.9),
      placedStone(0, 30.6, -1.15, 2.4),
    ];
    state.trail = curvedTrail(9, 0.9, 27.6, 0.25, 0.55, 1);
    state.message = "Your stone. Frost is lying one, buried behind the centre guard.";
    state.callText = "Call: draw around the guard, in-turn handle";
    state.aim = { broomX: 29.4, broomY: 0.75, path: aimPath() };
  } else if (n === 2) {
    match.end = 1;
    match.hammer = 0;
    match.thrown = [3, 4];
    match.stones = [
      placedStone(1, 29.3, -0.35, 0.5),
      placedStone(0, 30.1, 0.55, 1.9),
      placedStone(1, 27.4, 0.1, 2.6),
      placedStone(0, 28.7, 1.3, 1.1),
      placedStone(1, 30.55, -1.0, 0.2),
    ];
    const running = placedStone(0, 19.6, 0.62, 1.35);
    running.vx = 3.4; running.vy = -0.12; running.moving = true; running.delivered = true;
    match.stones.push(running);
    state.deliveredStone = null;
    state.trail = curvedTrail(6, 1.25, 20.4, 0.55, 0.5, 0);
    state.brushHeads = [
      { x: 20.35, y: 0.32, angle: -0.03 },
      { x: 20.75, y: 0.86, angle: -0.03 },
    ];
    state.sweepingNow = true;
    state.message = "Sweeping it past the guard. The brushes hold the line and add length.";
    state.callText = "Draw weight, swept hard from the hog line";
    state.input = { power: 31, spin: 0.7 };
  } else if (n === 3) {
    match.end = 3;
    match.hammer = 1;
    match.totals = [2, 3];
    match.scoreByEnd = [
      { end: 1, team: 0, points: 1 },
      { end: 2, team: 1, points: 3 },
      { end: 3, team: -1, points: 0 },
    ];
    match.scoreByEnd = match.scoreByEnd.slice(0, 2);
    match.thrown = [6, 6];
    match.stones = [
      placedStone(1, 29.45, 0.12, 0.4),
      placedStone(1, 29.9, -0.55, 1.7),
      placedStone(0, 30.25, 0.5, 2.9),
      placedStone(1, 28.85, 0.85, 1.0),
      placedStone(0, 29.0, -1.05, 0.8),
      placedStone(0, 30.7, -0.15, 2.2),
      placedStone(1, 27.2, -0.2, 1.4),
      placedStone(0, 26.5, 0.6, 0.1),
      placedStone(1, 28.4, -1.7, 2.5),
      placedStone(0, 31.0, 1.15, 1.8),
    ];
    state.trail = curvedTrail(10, -1.1, 26.9, -0.25, -0.5, 0);
    state.message = "Frost is lying two with the hammer coming. Clear the shot stone.";
    state.callText = "Call: control takeout, nose hit, roll to the wing";
    state.input = { power: 61, spin: -0.7 };
    state.aim = { broomX: 29.45, broomY: -0.25, path: takeoutPath() };
  } else {
    match.end = 4;
    match.hammer = 1;
    match.totals = [4, 3];
    match.scoreByEnd = [
      { end: 1, team: 0, points: 2 },
      { end: 2, team: 1, points: 1 },
      { end: 3, team: 0, points: 2 },
    ];
    match.thrown = [7, 6];
    match.stones = [
      placedStone(0, 29.35, 0.3, 0.6),
      placedStone(1, 29.95, -0.45, 2.0),
      placedStone(0, 28.8, -0.8, 1.3),
      placedStone(1, 27.0, 0.35, 2.7),
      placedStone(0, 30.5, 0.95, 0.9),
      placedStone(1, 28.6, 1.5, 1.5),
      placedStone(0, 26.3, -0.4, 2.3),
    ];
    state.trail = curvedTrail(8, 1.0, 27.8, 0.4, 0.45, 1);
    state.message = "Last end. Ember leads by one, Frost holds the hammer and the final stone.";
    state.callText = "Hammer with Frost: a deuce wins it, one ties it";
    state.input = { power: 34, spin: -0.4 };
    state.aim = { broomX: 29.2, broomY: 0.9, path: aimPath() };
  }
  return state;
}

function aimPath() {
  const path = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    path.push({ x: 2.2 + 27.1 * t, y: 0.55 * Math.sin(t * Math.PI * 0.85) * (1 - t * 0.55) + 0.08 * t });
  }
  return path;
}

function takeoutPath() {
  const path = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    path.push({ x: 2.2 + 27.25 * t, y: -0.5 * Math.sin(t * Math.PI * 0.8) * (1 - t * 0.5) - 0.1 * t });
  }
  return path;
}

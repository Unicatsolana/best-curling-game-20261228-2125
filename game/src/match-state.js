// Match flow: ends, hammer, who throws next, stone counts, per-end score
// table and shot statistics. No drawing and no timers in here; main.js
// drives the clock and calls these transitions when stones come to rest.

import { MATCH } from "./sheet-geometry.js";
import { scoreEnd, nextHammer, matchWinner } from "./end-scoring.js";

export function createMatch(difficulty = 1) {
  return {
    difficulty,
    end: 1,
    endsTotal: MATCH.ends,
    hammer: 0, // Ember starts with the hammer; Frost throws first
    thrown: [0, 0], // stones delivered this end, per team
    stones: [],
    scoreByEnd: [], // { end, team, points } team -1 for a blank
    totals: [0, 0],
    phase: "aim", // aim | sliding | endBreak | matchOver | practice
    lastEndResult: null,
    stats: [
      { thrown: 0, inHouse: 0, takeouts: 0, hogged: 0, closest: null },
      { thrown: 0, inHouse: 0, takeouts: 0, hogged: 0, closest: null },
    ],
    shotLog: [],
  };
}

// The team without the hammer throws the first stone of the end, then the
// teams alternate until both have thrown eight.
export function teamToThrow(match) {
  const first = 1 - match.hammer;
  const total = match.thrown[0] + match.thrown[1];
  if (total >= MATCH.stonesPerEnd * 2) return -1;
  return total % 2 === 0 ? first : match.hammer;
}

export function stonesLeftFor(match, team) {
  return MATCH.stonesPerEnd - match.thrown[team];
}

export function isLastStoneOfEnd(match) {
  return match.thrown[0] + match.thrown[1] === MATCH.stonesPerEnd * 2 - 1;
}

export function recordDelivery(match, team, kind) {
  match.thrown[team]++;
  match.stats[team].thrown++;
  match.shotLog.push({ end: match.end, team, kind });
}

// Called once every stone is at rest after a delivery. Returns what
// happened so the caller can announce it: "next", "end", or "match".
export function settleAfterDelivery(match) {
  if (teamToThrow(match) !== -1) return { state: "next", team: teamToThrow(match) };
  const result = scoreEnd(match.stones);
  match.scoreByEnd.push({ end: match.end, team: result.scoringTeam, points: result.points });
  if (result.scoringTeam !== -1) match.totals[result.scoringTeam] += result.points;
  match.lastEndResult = { ...result, end: match.end };
  const winner = matchWinner(match.totals, match.end, match.endsTotal);
  if (winner >= 0) {
    match.phase = "matchOver";
    return { state: "match", winner, result };
  }
  if (winner === -2) match.endsTotal++; // tied after four: play an extra end
  match.hammer = nextHammer(match.hammer, result);
  match.phase = "endBreak";
  return { state: "end", result, nextHammer: match.hammer };
}

export function startNextEnd(match) {
  match.end++;
  match.thrown = [0, 0];
  match.stones = [];
  match.phase = "aim";
  return teamToThrow(match);
}

export function updateShotStats(match, team, shooter, removedOpponentStones) {
  const stats = match.stats[team];
  if (!shooter.live) stats.hogged++;
  stats.takeouts += removedOpponentStones;
}

// Free guard zone: in the first four stones of an end, an opponent guard
// in front of the house cannot be removed. If it is, the guard goes back
// where it sat and the delivered stone is taken out instead.
export function snapshotGuards(stones, team) {
  return stones
    .filter((s) => s.live && s.team !== team)
    .map((s) => ({ id: s.id, x: s.x, y: s.y, angle: s.angle }));
}

export function enforceFreeGuardZone(match, snapshot, shooter, guardIds) {
  if (match.thrown[0] + match.thrown[1] > 4) return false;
  for (const saved of snapshot) {
    if (!guardIds.has(saved.id)) continue;
    const stone = match.stones.find((s) => s.id === saved.id);
    if (stone && !stone.live) {
      stone.live = true;
      stone.x = saved.x; stone.y = saved.y; stone.angle = saved.angle;
      stone.vx = 0; stone.vy = 0; stone.moving = false;
      shooter.live = false;
      shooter.moving = false;
      return true;
    }
  }
  return false;
}

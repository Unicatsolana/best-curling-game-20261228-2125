// End scoring: the team holding the stone closest to the button scores one
// point for each of its stones nearer than the other team's best. A blank
// end keeps the hammer where it is; otherwise the hammer passes to the
// team that did not score, which is the whole economy of the game.

import { distanceToButton, isInHouse } from "./sheet-geometry.js";

export function stonesInHouse(stones) {
  return stones
    .filter((s) => s.live && isInHouse(s))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
}

export function shotStone(stones) {
  const inHouse = stonesInHouse(stones);
  return inHouse.length ? inHouse[0] : null;
}

// Live count while an end is running: who is lying shot and by how many.
export function currentCount(stones) {
  const inHouse = stonesInHouse(stones);
  if (!inHouse.length) return { team: -1, count: 0 };
  const team = inHouse[0].team;
  let count = 0;
  for (const stone of inHouse) {
    if (stone.team !== team) break;
    count++;
  }
  return { team, count };
}

export function scoreEnd(stones) {
  const { team, count } = currentCount(stones);
  return { scoringTeam: team, points: count, blank: team === -1 };
}

export function nextHammer(hammerTeam, endResult) {
  if (endResult.blank) return hammerTeam;
  return 1 - endResult.scoringTeam;
}

export function matchWinner(totals, endsPlayed, endsTotal) {
  if (endsPlayed < endsTotal) return -1;
  if (totals[0] === totals[1]) return -2; // tied: extra end decides it
  return totals[0] > totals[1] ? 0 : 1;
}

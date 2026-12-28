// Sheet geometry in metres. The playing length is compressed against the
// width so the house, guards and brush trail stay readable from above on a
// desktop screen; every rule below reads these numbers, nothing else.

export const SHEET = {
  hackX: 2.2, // where a stone is released
  hogLineX: 24.8, // far hog line: a stone stopping short of it is removed
  teeX: 29.5, // centre of the house
  backLineX: 31.6, // stones fully past this are out
  halfWidth: 2.7, // side lines at y = +/- halfWidth
  stoneRadius: 0.3,
  houseRings: [1.85, 1.22, 0.62, 0.16], // 12ft, 8ft, 4ft, button
  guardZoneFrontX: 24.8, // free guard zone runs hog line to tee line
};

export const TEAMS = [
  { id: 0, name: "Ember", skip: "You", handle: "#e2483d", dark: "#8f231b", light: "#ff8a7a" },
  { id: 1, name: "Frost", skip: "Rime", handle: "#2f7fd0", dark: "#174a7d", light: "#8fc6f5" },
];

export const MATCH = {
  ends: 4,
  stonesPerEnd: 8,
  difficulties: ["Club", "League", "Skip"],
};

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.teeX, stone.y);
}

export function isInHouse(stone) {
  return distanceToButton(stone) <= SHEET.houseRings[0] + SHEET.stoneRadius;
}

export function isInGuardZone(stone) {
  return stone.x + SHEET.stoneRadius > SHEET.guardZoneFrontX
    && stone.x - SHEET.stoneRadius < SHEET.teeX
    && !isInHouse(stone)
    && Math.abs(stone.y) < SHEET.halfWidth;
}

export function isOutOfPlay(stone) {
  return Math.abs(stone.y) - SHEET.stoneRadius > SHEET.halfWidth
    || stone.x - SHEET.stoneRadius > SHEET.backLineX
    || stone.x + SHEET.stoneRadius < 0;
}

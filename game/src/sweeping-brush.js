// Sweeping: two brushes working the ice just ahead of the stone. While the
// player holds the mouse button or Space (or the Frost sweepers judge the
// weight short), the brush heads scrub side to side and leave a polished
// trail on the pebble that fades over the end.

export function createBrushTrail() {
  return { segments: [], active: false, scrubPhase: 0 };
}

export function updateBrushTrail(trail, stone, sweeping, dt) {
  trail.active = sweeping && stone && stone.moving;
  if (trail.active) {
    trail.scrubPhase += dt * 26;
    const ahead = 0.55;
    const speed = Math.hypot(stone.vx, stone.vy) || 1;
    const fx = stone.x + (stone.vx / speed) * ahead;
    const fy = stone.y + (stone.vy / speed) * ahead;
    const last = trail.segments[trail.segments.length - 1];
    if (!last || Math.hypot(fx - last.x, fy - last.y) > 0.14) {
      trail.segments.push({ x: fx, y: fy, age: 0, team: stone.team });
      if (trail.segments.length > 420) trail.segments.shift();
    }
  }
  for (const seg of trail.segments) seg.age += dt;
  trail.segments = trail.segments.filter((s) => s.age < 26);
}

export function brushHeadPositions(trail, stone) {
  if (!stone) return [];
  const speed = Math.hypot(stone.vx, stone.vy) || 1;
  const fx = stone.vx / speed;
  const fy = stone.vy / speed;
  const px = -fy;
  const py = fx;
  const scrub = Math.sin(trail.scrubPhase) * 0.34;
  return [0.42, 0.78].map((ahead, i) => ({
    x: stone.x + fx * ahead + px * (scrub * (i ? -1 : 1)),
    y: stone.y + fy * ahead + py * (scrub * (i ? -1 : 1)),
    angle: Math.atan2(fy, fx),
  }));
}

// The Frost sweepers work when their stone is dying short of the house or
// curling across the face of a guard; they lay off a takeout on line.
export function aiShouldSweep(stone, shotKind) {
  if (!stone || !stone.moving) return false;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (shotKind === "takeout") return stone.x > 20 && speed < 3.4;
  if (stone.x < 12) return false;
  return speed < 3.1 && stone.x < 30.5;
}

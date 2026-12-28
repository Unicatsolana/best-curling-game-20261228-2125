// Drawing the rink from above: pebbled ice, painted lines, the four-ring
// house, granite stones with rotating handles, brush heads and their
// polished trail, the aim curve, and the scoreboard. Length is compressed
// against width (see sheet-geometry.js), so circles draw as ellipses.

import { SHEET, TEAMS } from "./sheet-geometry.js";
import { weightLabel } from "./stone-physics.js";
import { spinLabel } from "./player-input.js";

export const VIEW = { width: 1280, height: 720, sheetLeft: 30, sheetTop: 172, centerY: 318 };
const SX = 35.06; // pixels per metre along the sheet
const SY = 54; // pixels per metre across it

export function px(x) { return VIEW.sheetLeft + (x + 0.6) * SX; }
export function py(y) { return VIEW.centerY + y * SY; }
export function worldFromPixel(mx, my) {
  return { x: (mx - VIEW.sheetLeft) / SX - 0.6, y: (my - VIEW.centerY) / SY };
}

const pebbles = (() => {
  let seed = 1234567;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  return Array.from({ length: 900 }, () => ({ x: rand() * 34.4 - 0.5, y: rand() * 5.3 - 2.65, r: 0.6 + rand() * 1.5 }));
})();

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(px(x), py(y), rx * SX, ry * SY, 0, 0, Math.PI * 2);
}

export function drawSheetIce(ctx) {
  ctx.fillStyle = "#10151d";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Boards and the apron around the sheet.
  ctx.fillStyle = "#2b2118";
  ctx.fillRect(14, VIEW.sheetTop - 16, VIEW.width - 28, SHEET.halfWidth * 2 * SY + 32);
  const ice = ctx.createLinearGradient(0, VIEW.sheetTop, 0, VIEW.sheetTop + SHEET.halfWidth * 2 * SY);
  ice.addColorStop(0, "#dfeef7");
  ice.addColorStop(0.5, "#f4fafd");
  ice.addColorStop(1, "#d7e9f4");
  ctx.fillStyle = ice;
  ctx.fillRect(px(-0.6), py(-SHEET.halfWidth), 34.8 * SX, SHEET.halfWidth * 2 * SY);
  // Pebble: the frozen droplets the stone actually rides on.
  ctx.fillStyle = "rgba(140,175,200,0.35)";
  for (const p of pebbles) {
    ctx.beginPath();
    ctx.arc(px(p.x), py(p.y), p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  drawPaintedLines(ctx);
  drawHouseRings(ctx);
}

export function drawPaintedLines(ctx) {
  const top = py(-SHEET.halfWidth);
  const bottom = py(SHEET.halfWidth);
  ctx.strokeStyle = "rgba(70,110,150,0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px(-0.6), VIEW.centerY); ctx.lineTo(px(34.2), VIEW.centerY); ctx.stroke();
  // Hog lines, tee line, back line.
  const line = (x, color, width) => {
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(px(x), top); ctx.lineTo(px(x), bottom); ctx.stroke();
  };
  line(SHEET.hogLineX, "rgba(200,50,45,0.85)", 7);
  line(SHEET.teeX, "rgba(70,110,150,0.7)", 3);
  line(SHEET.backLineX, "rgba(70,110,150,0.7)", 3);
  line(6.4, "rgba(200,50,45,0.5)", 5); // near hog line
  ctx.fillStyle = "rgba(60,90,120,0.9)";
  ctx.font = "bold 15px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("HOG LINE", px(SHEET.hogLineX), top + 20);
  ctx.fillText("TEE", px(SHEET.teeX), top + 20);
  ctx.fillText("BACK LINE", px(SHEET.backLineX), top + 20);
  // Hacks: the footholds the thrower pushes from.
  ctx.fillStyle = "#3a3f47";
  for (const dy of [-0.32, 0.32]) ctx.fillRect(px(SHEET.hackX) - 14, py(dy) - 5, 28, 10);
  ctx.fillStyle = "rgba(60,90,120,0.9)";
  ctx.fillText("HACK", px(SHEET.hackX), top + 20);
}

export function drawHouseRings(ctx) {
  const rings = [
    [SHEET.houseRings[0], "#2f6fb4"],
    [SHEET.houseRings[1], "#f7fbfd"],
    [SHEET.houseRings[2], "#c93b32"],
    [SHEET.houseRings[3], "#f7fbfd"],
  ];
  for (const [r, color] of rings) {
    ellipse(ctx, SHEET.teeX, 0, r, r);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = "rgba(40,70,100,0.35)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ellipse(ctx, SHEET.teeX, 0, 0.05, 0.05);
  ctx.fillStyle = "#2f6fb4";
  ctx.fill();
}

export function drawBrushTrail(ctx, trail) {
  if (trail.segments.length < 2) return;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const passes = [
    [19, (a) => `rgba(110,200,242,${0.42 * a})`],
    [9, (a) => `rgba(190,232,252,${0.55 * a})`],
    [3.5, (a) => `rgba(255,255,255,${0.8 * a})`],
  ];
  for (const [width, color] of passes) {
    for (let i = 1; i < trail.segments.length; i++) {
      const a = trail.segments[i - 1];
      const b = trail.segments[i];
      if (Math.hypot(b.x - a.x, b.y - a.y) > 1.2) continue;
      ctx.strokeStyle = color(Math.max(0, 1 - b.age / 26));
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(px(a.x), py(a.y));
      ctx.lineTo(px(b.x), py(b.y));
      ctx.stroke();
    }
  }
}

export function drawGraniteStone(ctx, stone, highlight) {
  if (!stone.live) return;
  const x = px(stone.x);
  const y = py(stone.y);
  const rx = SHEET.stoneRadius * SX * 1.3;
  const ry = SHEET.stoneRadius * SY * 1.3;
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 5, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(30,50,70,0.35)";
  ctx.fill();
  const granite = ctx.createRadialGradient(x - rx * 0.35, y - ry * 0.4, 2, x, y, ry);
  granite.addColorStop(0, "#c9ced4");
  granite.addColorStop(0.65, "#878e97");
  granite.addColorStop(1, "#565d66");
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = granite;
  ctx.fill();
  ctx.strokeStyle = highlight ? "#ffd94d" : "rgba(30,36,44,0.7)";
  ctx.lineWidth = highlight ? 3 : 1.5;
  ctx.stroke();
  // Speckle, fixed per stone so it rotates with the granite.
  ctx.fillStyle = "rgba(40,46,54,0.5)";
  for (let i = 0; i < 7; i++) {
    const a = stone.angle + i * 2.4 + stone.id;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * rx * 0.72, y + Math.sin(a) * ry * 0.72, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Running band and the team handle, turned by the stone's rotation.
  ctx.beginPath();
  ctx.ellipse(x, y, rx * 0.62, ry * 0.62, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(240,244,248,0.55)";
  ctx.lineWidth = 2;
  ctx.stroke();
  const team = TEAMS[stone.team];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(stone.angle);
  ctx.fillStyle = team.handle;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.52, ry * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.dark;
  ctx.fillRect(-rx * 0.52, -3, rx * 1.04, 6);
  ctx.fillStyle = team.light;
  ctx.beginPath();
  ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawBrushHeads(ctx, heads, teamId, sweeping) {
  const team = TEAMS[teamId];
  for (const head of heads) {
    const x = px(head.x);
    const y = py(head.y);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(head.angle);
    // Shaft running back toward the sweeper, pad scrubbing the ice.
    ctx.strokeStyle = "#6b4a2a";
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-46, -22); ctx.stroke();
    ctx.fillStyle = "#33383f";
    ctx.beginPath();
    ctx.roundRect(-7, -23, 15, 46, 6);
    ctx.fill();
    ctx.fillStyle = sweeping ? team.handle : "#7a828c";
    ctx.fillRect(-7, -23, 15, 9);
    ctx.fillRect(-7, 14, 15, 9);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.fillRect(4, -23, 4, 46);
    ctx.restore();
  }
  if (sweeping && heads.length) {
    ctx.fillStyle = team.dark;
    ctx.font = "900 24px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SWEEP!", px(heads[0].x), py(heads[0].y) - 34);
  }
}

export function drawAimPrediction(ctx, aim) {
  if (!aim || !aim.path || aim.path.length < 2) return;
  ctx.strokeStyle = "rgba(226,72,61,0.85)";
  ctx.lineWidth = 3;
  ctx.setLineDash([9, 8]);
  ctx.beginPath();
  ctx.moveTo(px(aim.path[0].x), py(aim.path[0].y));
  for (const p of aim.path) ctx.lineTo(px(p.x), py(p.y));
  ctx.stroke();
  ctx.setLineDash([]);
  const rest = aim.path[aim.path.length - 1];
  ellipse(ctx, rest.x, rest.y, SHEET.stoneRadius, SHEET.stoneRadius);
  ctx.strokeStyle = "#e2483d";
  ctx.lineWidth = 3;
  ctx.stroke();
  // Broom target where the skip holds the brush.
  const bx = px(aim.broomX);
  const by = py(aim.broomY);
  ctx.strokeStyle = "#173a5c";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(bx - 11, by); ctx.lineTo(bx + 11, by);
  ctx.moveTo(bx, by - 11); ctx.lineTo(bx, by + 11);
  ctx.stroke();
}

function teamStoneDots(ctx, match, teamId, x, y) {
  const team = TEAMS[teamId];
  ctx.textAlign = "left";
  ctx.fillStyle = team.light;
  ctx.font = "800 19px system-ui, sans-serif";
  ctx.fillText(team.name.toUpperCase(), x, y + 6);
  for (let i = 0; i < 8; i++) {
    const thrown = i < match.thrown[teamId];
    ctx.beginPath();
    ctx.arc(x + 86 + i * 24, y, 9, 0, Math.PI * 2);
    ctx.fillStyle = thrown ? "rgba(255,255,255,0.16)" : team.handle;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  if (match.hammer === teamId) {
    ctx.fillStyle = "#ffd94d";
    ctx.font = "900 18px system-ui, sans-serif";
    ctx.fillText("HAMMER", x + 86 + 8 * 24 + 8, y + 6);
  }
}

export function drawScoreboard(ctx, match, count) {
  ctx.fillStyle = "#171e28";
  ctx.fillRect(0, 0, VIEW.width, 84);
  ctx.textAlign = "left";
  ctx.fillStyle = "#f2f6fa";
  ctx.font = "900 30px system-ui, sans-serif";
  ctx.fillText("BUTTON & BRUSH", 28, 40);
  ctx.fillStyle = "#9fb4c6";
  ctx.font = "600 16px system-ui, sans-serif";
  ctx.fillText("Ember (you) vs Frost, skip Rime", 28, 66);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd94d";
  ctx.font = "900 34px system-ui, sans-serif";
  ctx.fillText(`END ${Math.min(match.end, match.endsTotal)} OF ${match.endsTotal}`, 640, 42);
  ctx.fillStyle = "#f2f6fa";
  ctx.font = "700 18px system-ui, sans-serif";
  const hammerName = TEAMS[match.hammer].name;
  const countText = count.team === -1 ? "House empty" : `${TEAMS[count.team].name} lying ${count.count}`;
  ctx.fillText(`Hammer: ${hammerName}   ·   ${countText}`, 640, 68);
  ctx.textAlign = "right";
  ctx.font = "900 44px system-ui, sans-serif";
  ctx.fillStyle = TEAMS[0].light;
  ctx.fillText(String(match.totals[0]), 1130, 56);
  ctx.fillStyle = "#9fb4c6";
  ctx.fillText("-", 1162, 56);
  ctx.fillStyle = TEAMS[1].light;
  ctx.fillText(String(match.totals[1]), 1252, 56);
  teamStoneDots(ctx, match, 0, 28, 118);
  teamStoneDots(ctx, match, 1, 700, 118);
}

export function drawScoreTable(ctx, match) {
  const x = 952;
  const y = 500;
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.beginPath(); ctx.roundRect(x, y, 300, 128, 10); ctx.fill();
  ctx.textAlign = "left";
  ctx.fillStyle = "#9fb4c6";
  ctx.font = "800 15px system-ui, sans-serif";
  ctx.fillText("END", x + 16, y + 26);
  const ends = Math.max(match.endsTotal, match.scoreByEnd.length);
  for (let e = 1; e <= ends; e++) {
    const cx = x + 128 + (e - 1) * 42;
    ctx.textAlign = "center";
    ctx.fillStyle = "#9fb4c6";
    ctx.fillText(String(e), cx, y + 26);
    const row = match.scoreByEnd.find((r) => r.end === e);
    for (let t = 0; t < 2; t++) {
      ctx.fillStyle = TEAMS[t].light;
      ctx.font = "800 19px system-ui, sans-serif";
      const cell = row ? (row.team === t ? String(row.points) : row.team === -1 ? "0" : "·") : "·";
      ctx.fillText(cell, cx, y + 58 + t * 34);
    }
  }
  for (let t = 0; t < 2; t++) {
    ctx.textAlign = "left";
    ctx.fillStyle = TEAMS[t].light;
    ctx.font = "800 17px system-ui, sans-serif";
    ctx.fillText(TEAMS[t].name, x + 16, y + 58 + t * 34);
  }
  const s = match.stats;
  ctx.fillStyle = "#9fb4c6";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText(`Takeouts  Ember ${s[0].takeouts} · Frost ${s[1].takeouts}    Hogged  ${s[0].hogged} · ${s[1].hogged}`, x + 16, y + 116);
}

export function drawShotPanel(ctx, state) {
  const { match, message, callText, input, phase } = state;
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.beginPath(); ctx.roundRect(28, 500, 560, 196, 10); ctx.fill();
  ctx.textAlign = "left";
  ctx.fillStyle = "#f2f6fa";
  ctx.font = "800 23px system-ui, sans-serif";
  wrapText(ctx, message, 48, 540, 520, 28, 2);
  ctx.fillStyle = "#ffd94d";
  ctx.font = "700 19px system-ui, sans-serif";
  if (callText) ctx.fillText(callText, 48, 606);
  ctx.fillStyle = "#9fb4c6";
  ctx.font = "600 16px system-ui, sans-serif";
  if (phase === "aim") {
    ctx.fillText("Mouse: broom line   Wheel / Up-Down: weight   Q/E: handle   Click: deliver", 48, 640);
    ctx.fillText("Hold mouse or Space while it runs to sweep. P pause · H help · T practice", 48, 666);
  } else if (phase === "sliding") {
    ctx.fillText("Hold mouse or Space to sweep: farther and straighter.", 48, 640);
  }
  // Weight meter with the called shot's bands.
  const mx = 620;
  const my = 500;
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.beginPath(); ctx.roundRect(mx, my, 300, 128, 10); ctx.fill();
  ctx.fillStyle = "#9fb4c6";
  ctx.font = "800 15px system-ui, sans-serif";
  ctx.fillText("WEIGHT", mx + 16, my + 26);
  ctx.fillStyle = "#f2f6fa";
  ctx.font = "800 19px system-ui, sans-serif";
  ctx.fillText(`${Math.round(input.power)}  ${weightLabel(input.power)}`, mx + 110, my + 27);
  const bands = [[6, 22, "#7fb2d9", "Guard"], [22, 38, "#58b368", "Draw"], [38, 52, "#e8c547", "Hack"], [52, 96, "#e2483d", "Hit"]];
  for (const [lo, hi, color] of bands) {
    ctx.fillStyle = color;
    ctx.fillRect(mx + 16 + (lo - 6) / 90 * 268, my + 44, (hi - lo) / 90 * 268, 16);
  }
  const needle = mx + 16 + (input.power - 6) / 90 * 268;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(needle - 1.5, my + 42, 3, 22);
  ctx.beginPath();
  ctx.moveTo(needle, my + 62); ctx.lineTo(needle - 7, my + 74); ctx.lineTo(needle + 7, my + 74);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#9fb4c6";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText("Guard      Draw       Hack        Takeout", mx + 16, my + 80);
  ctx.fillStyle = "#f2f6fa";
  ctx.font = "700 17px system-ui, sans-serif";
  ctx.fillText(`Handle: ${spinLabel(input.spin)}`, mx + 16, my + 108);
  drawScoreTable(ctx, match);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(" ");
  let line = "";
  let lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++;
      if (lines >= maxLines) return;
      line = word;
    } else line = test;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

export function drawBanner(ctx, title, body) {
  ctx.fillStyle = "rgba(10,14,20,0.72)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = "#17202c";
  ctx.beginPath(); ctx.roundRect(340, 230, 600, 240, 16); ctx.fill();
  ctx.strokeStyle = "#ffd94d";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd94d";
  ctx.font = "900 42px system-ui, sans-serif";
  ctx.fillText(title, 640, 310);
  ctx.fillStyle = "#f2f6fa";
  ctx.font = "600 21px system-ui, sans-serif";
  wrapTextCentered(ctx, body, 640, 356, 520, 30);
}

function wrapTextCentered(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let row = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, cx, y + row * lineHeight);
      row++;
      line = word;
    } else line = test;
  }
  if (line) ctx.fillText(line, cx, y + row * lineHeight);
}

export function drawHelpOverlay(ctx) {
  drawBanner(ctx, "How to play",
    "You are Ember, the red handles. Mouse sets the broom line, wheel sets weight, Q/E sets the handle that curls the stone. Click to deliver, then hold mouse or Space to sweep it farther and straighter. Closest stone to the button scores, one per stone inside the other team's best. Four ends, eight stones each. The team that does not score takes the hammer. Keys: P pause, R restart, T practice, 1/2/3 Frost level, M mute.");
}

export function renderFrame(ctx, state) {
  drawSheetIce(ctx);
  drawBrushTrail(ctx, state.trail);
  if (state.practiceTarget) {
    ellipse(ctx, state.practiceTarget.x, state.practiceTarget.y, 0.55, 0.55);
    ctx.strokeStyle = "#ffd94d";
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  if (state.phase === "aim") drawAimPrediction(ctx, state.aim);
  const shot = state.shotStoneId;
  for (const stone of state.match.stones) drawGraniteStone(ctx, stone, stone.id === shot);
  if (state.deliveredStone && state.deliveredStone.live) {
    drawGraniteStone(ctx, state.deliveredStone, true);
  }
  if (state.brushHeads && state.brushHeads.length) {
    drawBrushHeads(ctx, state.brushHeads, state.brushTeam, state.sweepingNow);
  }
  drawScoreboard(ctx, state.match, state.count);
  drawShotPanel(ctx, state);
  if (state.banner) drawBanner(ctx, state.banner.title, state.banner.body);
  if (state.showHelp) drawHelpOverlay(ctx);
  if (state.paused) drawBanner(ctx, "Paused", "Press P to keep playing. The ice waits.");
}

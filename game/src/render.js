// Renderer: paints the race on a 1280x720 canvas. A follow camera tracks the
// player (zooming out slightly at speed), the HUD stays in screen space, and
// the title screen shows the whole circuit from above. Everything drawn is
// the real race state; the screenshot scenes stage that state, never a mock.

import { LAPS, PALETTE, VIEW } from './config.js';
import { kmh } from './car.js';
import { PHASE_COUNTDOWN, PHASE_OVER, PHASE_RACE, PHASE_TITLE } from './race.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  const whole = Math.floor(s);
  const ms = Math.floor((s - whole) * 1000);
  return `${m}:${String(whole).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  function drawTrackPath(track) {
    ctx.beginPath();
    const pts = track.points;
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }

  function drawKerbs(track) {
    const step = 4;
    for (let i = 0; i < track.points.length; i += step) {
      const d = track.cum[i];
      const curve = track.curvatureAt(d);
      if (Math.abs(curve) < 0.0011) continue;
      const p = track.points[i];
      const t = track.tangentAt(d);
      const nx = -t[1];
      const ny = t[0];
      const side = curve > 0 ? 1 : -1;
      const ex = p[0] + nx * track.halfWidth * side;
      const ey = p[1] + ny * track.halfWidth * side;
      ctx.fillStyle = (Math.floor(i / step) % 2 === 0) ? PALETTE.kerbRed : PALETTE.kerbWhite;
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(Math.atan2(t[1], t[0]));
      ctx.fillRect(-14, -7, 28, 14);
      ctx.restore();
    }
  }

  function drawFinishLine(track) {
    const p = track.pointAt(0);
    const t = track.tangentAt(0);
    const nx = -t[1];
    const ny = t[0];
    const angle = Math.atan2(t[1], t[0]);
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(angle);
    const half = track.halfWidth;
    const cell = 12;
    for (let row = 0; row < 2; row += 1) {
      for (let x = -half; x < half; x += cell) {
        const col = Math.floor(x / cell) + row;
        ctx.fillStyle = col % 2 === 0 ? '#111111' : '#f5f2e8';
        ctx.fillRect(x, -8 + row * 8, cell, 8);
      }
    }
    ctx.restore();
    // Grid slots just behind the line: two rows for the four cars.
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(angle);
    ctx.strokeStyle = 'rgba(232, 230, 218, 0.85)';
    ctx.lineWidth = 2;
    for (const [gx, gy] of [[-26, -30], [-26, 28], [-120, -30], [-120, 28]]) {
      ctx.strokeRect(gx - 22, gy - 11, 44, 22);
    }
    ctx.restore();
  }

  function drawDecor(race) {
    for (const d of race.decor) {
      if (d.kind === 'patch') {
        ctx.fillStyle = PALETTE.grassLight;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.r, d.r * 0.55, d.rot, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else if (d.kind === 'tree') {
        ctx.fillStyle = PALETTE.tree;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.treeLight;
        ctx.beginPath();
        ctx.arc(d.x - d.r * 0.25, d.y - d.r * 0.25, d.r * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'tyres') {
        ctx.fillStyle = '#1c1c1c';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3d3d3d';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'stand') {
        ctx.fillStyle = PALETTE.grandstand;
        ctx.fillRect(d.x - 190, d.y - 26, 380, 52);
        ctx.fillStyle = PALETTE.grandstandRoof;
        ctx.fillRect(d.x - 190, d.y - 38, 380, 14);
        ctx.fillStyle = '#e8e6da';
        for (let i = 0; i < 24; i += 1) {
          ctx.fillRect(d.x - 180 + i * 15, d.y - 18 + (i % 3) * 9, 6, 6);
        }
      }
    }
  }

  function drawMarks(race) {
    ctx.strokeStyle = 'rgba(10, 10, 10, 0.55)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const m of race.marks) {
      if (m.life <= 0) continue;
      ctx.globalAlpha = Math.min(0.55, m.life * 0.55);
      ctx.beginPath();
      ctx.moveTo(m.x1, m.y1);
      ctx.lineTo(m.x2, m.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawCar(car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(2, 3, car.length / 2, car.width / 2 + 2, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: nose to the right.
    ctx.fillStyle = car.color;
    ctx.beginPath();
    const L = car.length / 2;
    const W = car.width / 2;
    ctx.moveTo(L, 0);
    ctx.lineTo(L - 8, -W);
    ctx.lineTo(-L + 10, -W);
    ctx.lineTo(-L, -W + 5);
    ctx.lineTo(-L, W - 5);
    ctx.lineTo(-L + 10, W);
    ctx.lineTo(L - 8, W);
    ctx.closePath();
    ctx.fill();
    // Nose stripe.
    ctx.fillStyle = car.accent;
    ctx.fillRect(L - 16, -W + 4, 8, W * 2 - 8);
    // Windshield and roof.
    ctx.fillStyle = '#10161f';
    roundRect(ctx, -2, -W + 5, 16, W * 2 - 10, 4);
    ctx.fill();
    ctx.fillStyle = car.accent;
    ctx.globalAlpha = 0.85;
    roundRect(ctx, -14, -W + 6, 10, W * 2 - 12, 3);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Spoiler at the rear for the player and the red rival.
    if (isPlayer || car.color === '#e5484d') {
      ctx.fillStyle = '#14181f';
      ctx.fillRect(-L - 2, -W - 3, 5, W * 2 + 6);
    }
    // Headlights.
    ctx.fillStyle = '#fff7c0';
    ctx.fillRect(L - 3, -W + 3, 3, 5);
    ctx.fillRect(L - 3, W - 8, 3, 5);
    ctx.restore();
    // Number tag above the car, readable in screenshots.
    if (isPlayer) {
      ctx.fillStyle = '#111111';
      ctx.beginPath();
      ctx.arc(car.x, car.y - car.width, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 13px ' + 'system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('1', car.x, car.y - car.width + 0.5);
    }
  }

  function drawSpeedLines(race) {
    const speed = Math.hypot(race.player.vx, race.player.vy);
    if (speed < 430) return;
    const strength = Math.min(1, (speed - 430) / 110);
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.25 * strength})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i += 1) {
      const seed = Math.sin(i * 127.1 + Math.floor(race.raceTime * 24) * 0.7) * 10000;
      const y = ((seed % 720) + 720) % 720;
      const x = (i % 2 === 0) ? 20 + (seed % 60) : 1200 - (seed % 60);
      const len = 40 + (seed % 50);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (i % 2 === 0 ? -len : len), y);
      ctx.stroke();
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
  }

  function drawHud(race) {
    const player = race.player;
    ctx.textBaseline = 'alphabetic';
    // Top-left: lap, position, lap times.
    panel(16, 14, 250, 128);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${Math.min(race.lap, LAPS)}/${LAPS}`, 32, 52);
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = race.position === 1 ? PALETTE.gold : PALETTE.text;
    ctx.fillText(`P${race.position}  of 4`, 32, 84);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    const last = race.lapTimes.length > 0 ? race.lapTimes[race.lapTimes.length - 1] : null;
    ctx.fillText(`Lap  ${formatTime(race.raceTime - race.lapStart)}`, 32, 110);
    ctx.fillText(`Best  ${formatTime(race.bestLap)}`, 32, 132);
    if (last !== null && race.lapTimes.length > 1) {
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(`Last  ${formatTime(last)}`, 150, 132);
    }
    // Top-centre: race time.
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(formatTime(race.raceTime), VIEW.width / 2, 44);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('EMBER CIRCUIT', VIEW.width / 2, 64);
    // Top-right: speed.
    panel(VIEW.width - 216, 14, 200, 96);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(String(kmh(player)), VIEW.width - 66, 62);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('km/h', VIEW.width - 30, 62);
    // Speed bar.
    const frac = Math.min(1, Math.hypot(player.vx, player.vy) / 560);
    ctx.fillStyle = '#222a35';
    ctx.fillRect(VIEW.width - 200, 78, 168, 10);
    ctx.fillStyle = frac > 0.85 ? PALETTE.red : PALETTE.gold;
    ctx.fillRect(VIEW.width - 200, 78, 168 * frac, 10);
    if (player.offTrack) {
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.red;
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText('OFF TRACK', VIEW.width / 2, 110);
    }
    drawMinimap(race);
  }

  function drawMinimap(race) {
    const w = 210;
    const h = 140;
    const x0 = VIEW.width - w - 16;
    const y0 = VIEW.height - h - 16;
    panel(x0, y0, w, h);
    const sx = w / 2600;
    const sy = h / 1800;
    const s = Math.min(sx, sy) * 0.92;
    const ox = x0 + (w - 2600 * s) / 2;
    const oy = y0 + (h - 1800 * s) / 2;
    ctx.strokeStyle = '#e8e6da';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const pts = race.track.points;
    ctx.moveTo(ox + pts[0][0] * s, oy + pts[0][1] * s);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(ox + pts[i][0] * s, oy + pts[i][1] * s);
    ctx.closePath();
    ctx.stroke();
    for (const car of [...race.rivals, race.player]) {
      const isPlayer = car === race.player;
      ctx.fillStyle = isPlayer ? PALETTE.gold : car.color;
      ctx.beginPath();
      ctx.arc(ox + car.x * s, oy + car.y * s, isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCountdown(race) {
    ctx.fillStyle = 'rgba(8, 10, 14, 0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const cx = VIEW.width / 2;
    const cy = 250;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText('GET READY', cx, cy - 90);
    for (let i = 0; i < 3; i += 1) {
      const lit = race.countdownShown <= 3 - i && race.countdownShown > 0;
      ctx.beginPath();
      ctx.arc(cx - 90 + i * 90, cy, 34, 0, Math.PI * 2);
      ctx.fillStyle = lit ? '#ff2e2e' : '#3a2020';
      ctx.fill();
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 4;
      ctx.stroke();
      if (lit) {
        ctx.fillStyle = 'rgba(255, 90, 90, 0.5)';
        ctx.beginPath();
        ctx.arc(cx - 90 + i * 90, cy, 44, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Hold UP to accelerate on GO', cx, cy + 90);
  }

  function drawTitle(race, bestMs) {
    ctx.fillStyle = 'rgba(8, 10, 14, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const cx = VIEW.width / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('EMBER CIRCUIT', cx, 210);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText('A top-down sprint: 3 laps, 3 rivals, one hairpin.', cx, 258);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Arrow keys or WASD to drive  |  Space to handbrake-drift  |  P to pause  |  M to mute', cx, 310);
    ctx.fillText('Brake early for the hairpin. The S-curve rewards a clean line.', cx, 340);
    if (bestMs) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(`Best total: ${formatTime(bestMs / 1000)}`, cx, 390);
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('Press ENTER or click to race', cx, 450);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('You start last (P4). Overtake all three rivals before the chequered flag.', cx, 486);
  }

  function drawOver(race, bestMs) {
    ctx.fillStyle = 'rgba(8, 10, 14, 0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const cx = VIEW.width / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = race.position === 1 ? PALETTE.gold : PALETTE.text;
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText(race.position === 1 ? 'YOU WIN THE RACE' : `FINISHED P${race.position}`, cx, 190);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText(`Total time  ${formatTime(race.totalTime)}`, cx, 250);
    ctx.fillText(`Best lap  ${formatTime(race.bestLap)}`, cx, 288);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    race.lapTimes.forEach((t, i) => {
      ctx.fillText(`Lap ${i + 1}:  ${formatTime(t)}`, cx, 330 + i * 28);
    });
    if (bestMs) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(`Best total: ${formatTime(bestMs / 1000)}`, cx, 330 + race.lapTimes.length * 28 + 12);
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Press ENTER or click to race again', cx, 560);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 10, 14, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW.width / 2, 340);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P or ENTER to keep racing', VIEW.width / 2, 388);
  }

  function draw(race, screen, bestMs) {
    // Backdrop.
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    // Camera: title shows the whole circuit; racing follows the player.
    let camX;
    let camY;
    let zoom;
    if (screen === SCREEN_TITLE) {
      camX = 1300;
      camY = 900;
      zoom = 0.44;
    } else {
      const speed = Math.hypot(race.player.vx, race.player.vy);
      zoom = 0.82 - Math.min(0.14, speed * 0.00022);
      camX = race.player.x;
      camY = race.player.y;
    }

    ctx.save();
    ctx.translate(VIEW.width / 2, VIEW.height / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    drawDecor(race);
    // Ribbon: border, asphalt, centre dashes.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    drawTrackPath(race.track);
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = race.track.halfWidth * 2 + 10;
    ctx.stroke();
    drawTrackPath(race.track);
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = race.track.halfWidth * 2;
    ctx.stroke();
    drawTrackPath(race.track);
    ctx.strokeStyle = 'rgba(232, 230, 218, 0.45)';
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 34]);
    ctx.stroke();
    ctx.setLineDash([]);
    drawKerbs(race.track);
    drawFinishLine(race.track);
    drawMarks(race);
    for (const rival of race.rivals) drawCar(rival, false);
    drawCar(race.player, true);
    ctx.restore();

    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_COUNTDOWN || screen === SCREEN_OVER) {
      drawSpeedLines(race);
      drawHud(race);
    }
    if (screen === SCREEN_COUNTDOWN) drawCountdown(race);
    if (screen === SCREEN_TITLE) drawTitle(race, bestMs);
    if (screen === SCREEN_PAUSED) drawPaused();
    if (screen === SCREEN_OVER) drawOver(race, bestMs);
  }

  return { draw };
}

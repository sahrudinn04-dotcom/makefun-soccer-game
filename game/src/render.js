// render.js: everything the eye sees, drawn on one canvas.
// Stands and a crowd that jumps when the ball crosses the line, a
// striped pitch with marked areas, two goals with nets, readable kits
// with numbers and names, a ball that reads at speed, and a scoreboard
// with a clock. Title, goal, restart and full-time screens included.

import {
  BALL_R,
  CANVAS_H,
  CANVAS_W,
  CENTRE,
  GOAL_BOTTOM,
  GOAL_DEPTH,
  GOAL_TOP,
  PITCH,
  PLAYER_R,
  TEAMS,
} from './config.js';
import { makeRng, range } from './random.js';
import { clockText } from './match.js';

const CROWD_COLORS = ['#e5e7eb', '#fca5a5', '#93c5fd', '#fcd34d', '#86efac', '#f9a8d4', '#c4b5fd', '#fdba74'];

let crowdCache = null;
let crowdSeed = -1;

function getCrowd(seed) {
  if (crowdCache && crowdSeed === seed) return crowdCache;
  const rng = makeRng(seed + 99);
  const dots = [];
  // Top and bottom stands.
  for (let x = 24; x < CANVAS_W - 20; x += 13) {
    for (let y = 12; y < 96; y += 13) dots.push({ x: x + range(rng, -3, 3), y, c: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)], ph: rng() * 6.28, s: range(rng, 3, 4.6) });
    for (let y = 706; y < 792; y += 13) dots.push({ x: x + range(rng, -3, 3), y, c: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)], ph: rng() * 6.28, s: range(rng, 3, 4.6) });
  }
  // Left and right stands, behind the goals.
  for (let y = 116; y < 690; y += 13) {
    for (let x = 12; x < 142; x += 13) dots.push({ x, y: y + range(rng, -3, 3), c: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)], ph: rng() * 6.28, s: range(rng, 3, 4.6) });
    for (let x = 1140; x < 1270; x += 13) dots.push({ x, y: y + range(rng, -3, 3), c: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)], ph: rng() * 6.28, s: range(rng, 3, 4.6) });
  }
  crowdCache = dots;
  crowdSeed = seed;
  return dots;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStands(ctx, world) {
  ctx.fillStyle = '#17233a';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // Stand blocks around the pitch.
  ctx.fillStyle = '#1e2d4d';
  ctx.fillRect(0, 0, CANVAS_W, 104);
  ctx.fillRect(0, 696, CANVAS_W, 104);
  ctx.fillRect(0, 104, 154, 592);
  ctx.fillRect(1126, 104, 154, 592);
  // Advertising boards between stands and pitch.
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(154, 104, 972, 6);
  ctx.fillRect(154, 690, 972, 6);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ROVERS CUP  •  MAKE.FUN  •  ROVERS CUP  •  MAKE.FUN', 640, 103);
  // The crowd, bouncing with excitement after a goal.
  const dots = getCrowd(world.seed);
  const excite = world.crowd;
  for (const d of dots) {
    const jump = Math.max(0, Math.sin(world.now * 7 + d.ph)) * 7 * excite;
    ctx.fillStyle = d.c;
    ctx.beginPath();
    ctx.arc(d.x, d.y - jump, d.s, 0, 6.2832);
    ctx.fill();
  }
}

function drawPitch(ctx) {
  // Mown stripes.
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3d';
    ctx.fillRect(PITCH.left + (i * (PITCH.right - PITCH.left)) / 12, PITCH.top, (PITCH.right - PITCH.left) / 12 + 1, PITCH.bottom - PITCH.top);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(CENTRE.x, PITCH.top);
  ctx.lineTo(CENTRE.x, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CENTRE.x, CENTRE.y, 78, 0, 6.2832);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(CENTRE.x, CENTRE.y, 4, 0, 6.2832);
  ctx.fill();
  // Penalty boxes, six-yard boxes and arcs, both ends.
  for (const side of [1, -1]) {
    const gx = side === 1 ? PITCH.left : PITCH.right;
    const dir = side === 1 ? 1 : -1;
    ctx.strokeRect(Math.min(gx, gx + dir * 150), CENTRE.y - 130, 150, 260);
    ctx.strokeRect(Math.min(gx, gx + dir * 62), CENTRE.y - 70, 62, 140);
    ctx.beginPath();
    ctx.arc(gx + dir * 150, CENTRE.y, 62, side === 1 ? -0.93 : Math.PI - 0.93, side === 1 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(gx + dir * 108, CENTRE.y, 3.5, 0, 6.2832);
    ctx.fill();
  }
  // Corner arcs.
  for (const [cx, cy, a0] of [
    [PITCH.left, PITCH.top, 0],
    [PITCH.right, PITCH.top, Math.PI / 2],
    [PITCH.right, PITCH.bottom, Math.PI],
    [PITCH.left, PITCH.bottom, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 12, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoal(ctx, side) {
  // side 1: left goal (x = PITCH.left), side -1: right goal.
  const gx = side === 1 ? PITCH.left : PITCH.right;
  const dir = side === 1 ? -1 : 1; // net extends outward
  const x0 = Math.min(gx, gx + dir * GOAL_DEPTH);
  // Net.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x0, GOAL_TOP, GOAL_DEPTH, GOAL_BOTTOM - GOAL_TOP);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let y = GOAL_TOP; y <= GOAL_BOTTOM; y += 10) {
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 + GOAL_DEPTH, y);
    ctx.stroke();
  }
  for (let x = x0; x <= x0 + GOAL_DEPTH; x += 10) {
    ctx.beginPath();
    ctx.moveTo(x, GOAL_TOP);
    ctx.lineTo(x, GOAL_BOTTOM);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(gx, GOAL_TOP);
  ctx.lineTo(gx + dir * GOAL_DEPTH, GOAL_TOP);
  ctx.lineTo(gx + dir * GOAL_DEPTH, GOAL_BOTTOM);
  ctx.lineTo(gx, GOAL_BOTTOM);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(gx, GOAL_TOP, 4.5, 0, 6.2832);
  ctx.arc(gx, GOAL_BOTTOM, 4.5, 0, 6.2832);
  ctx.fill();
}

function drawPlayer(ctx, p, world) {
  const team = TEAMS[p.team];
  const isKeeper = p.role === 'GK';
  const kit = isKeeper ? '#facc15' : team.kit;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x + 2, p.y + PLAYER_R - 1, PLAYER_R * 0.95, PLAYER_R * 0.45, 0, 0, 6.2832);
  ctx.fill();
  // Controlled player: a pulsing white ring and a marker.
  if (p.controlled) {
    const pulse = 3 + Math.sin(world.now * 6) * 1.5;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 5 + pulse * 0.4, 0, 6.2832);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_R - 16);
    ctx.lineTo(p.x - 6, p.y - PLAYER_R - 24);
    ctx.lineTo(p.x + 6, p.y - PLAYER_R - 24);
    ctx.closePath();
    ctx.fill();
  }
  // Body: kit circle with a trim ring.
  ctx.fillStyle = kit;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R, 0, 6.2832);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R - 1, 0, 6.2832);
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(p.x + Math.cos(p.dir) * (PLAYER_R - 3), p.y + Math.sin(p.dir) * (PLAYER_R - 3));
  ctx.lineTo(p.x + Math.cos(p.dir) * (PLAYER_R + 5), p.y + Math.sin(p.dir) * (PLAYER_R + 5));
  ctx.stroke();
  // Number.
  ctx.fillStyle = isKeeper ? '#1f2937' : '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);
  // Name above.
  ctx.font = 'bold 9px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText(p.name, p.x, p.y - PLAYER_R - 8);
  // Tired players get a small amber dot: the stamina story at a glance.
  if (p.stamina < 25 && p.role !== 'GK') {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(p.x + PLAYER_R - 2, p.y - PLAYER_R + 2, 3.5, 0, 6.2832);
    ctx.fill();
  }
  // Shot-charge meter above the carrier.
  if (world.charging && world.ball.owner === p) {
    const w = 44;
    const x = p.x - w / 2;
    const y = p.y - PLAYER_R - 34;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(ctx, x - 1, y - 1, w + 2, 8, 3);
    ctx.fill();
    ctx.fillStyle = world.charge > 0.66 ? '#ef4444' : world.charge > 0.33 ? '#facc15' : '#22c55e';
    rr(ctx, x, y, w * world.charge, 6, 3);
    ctx.fill();
  }
}

function drawBall(ctx, world) {
  const ball = world.ball;
  // Motion streak: the last few positions, fading.
  const trail = ball.trail;
  for (let i = 0; i < trail.length; i++) {
    const t = trail[i];
    const a = (i / trail.length) * 0.28;
    ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y - t.z * 0.9, BALL_R * 0.55, 0, 6.2832);
    ctx.fill();
  }
  const lift = ball.z * 0.9;
  // Shadow stays on the turf.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 3, BALL_R * (1 - Math.min(0.4, ball.z / 300)), BALL_R * 0.45, 0, 0, 6.2832);
  ctx.fill();
  // The ball: white with a dark pentagon, bigger as it rises.
  const r = BALL_R * (1 + Math.min(0.35, ball.z / 400));
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y - lift, r, 0, 6.2832);
  ctx.fill();
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y - lift, r, 0, 6.2832);
  ctx.stroke();
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y - lift, r * 0.38, 0, 6.2832);
  ctx.fill();
}

function drawConfetti(ctx, world) {
  for (const c of world.confetti) {
    ctx.fillStyle = c.color;
    ctx.fillRect(c.x - 2, c.y - 2, 4, 4);
  }
}

function drawScoreboard(ctx, world) {
  const x = 400;
  const y = 12;
  const w = 480;
  const h = 56;
  ctx.fillStyle = 'rgba(10,16,32,0.92)';
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Team names and score.
  ctx.font = 'bold 24px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('ROV', x + 62, y + 20);
  ctx.fillText('HAR', x + w - 62, y + 20);
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`${world.score[0]}  –  ${world.score[1]}`, x + w / 2, y + 21);
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = '#facc15';
  ctx.fillText(clockText(world), x + w / 2, y + 46);
  ctx.font = '11px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('Rovers', x + 62, y + 44);
  ctx.fillText('Harbour', x + w - 62, y + 44);
  // Kit dots.
  ctx.fillStyle = TEAMS[0].kit;
  ctx.beginPath();
  ctx.arc(x + 18, y + 20, 7, 0, 6.2832);
  ctx.fill();
  ctx.fillStyle = TEAMS[1].kit;
  ctx.beginPath();
  ctx.arc(x + w - 18, y + 20, 7, 0, 6.2832);
  ctx.fill();
}

function drawBottomBar(ctx, world) {
  // Stamina of the controlled player, bottom left.
  const controlled = world.players.find((p) => p.controlled);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (controlled && world.state === 'play') {
    ctx.fillStyle = 'rgba(10,16,32,0.85)';
    rr(ctx, 14, 742, 250, 44, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`${controlled.name}  •  stamina`, 26, 756);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    rr(ctx, 26, 766, 226, 9, 4);
    ctx.fill();
    ctx.fillStyle = controlled.stamina < 25 ? '#f59e0b' : '#22c55e';
    rr(ctx, 26, 766, 226 * (controlled.stamina / 100), 9, 4);
    ctx.fill();
  }
  // Controls hint, bottom centre.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD move  •  X pass  •  hold C shoot  •  Shift sprint  •  click a teammate to pass  •  P pause  •  M mute', 640, 786);
  // Recent events, bottom right.
  ctx.textAlign = 'right';
  ctx.font = '12px sans-serif';
  world.events.slice(0, 3).forEach((e, i) => {
    ctx.fillStyle = `rgba(255,255,255,${0.9 - i * 0.25})`;
    ctx.fillText(e, 1266, 750 + i * 15);
  });
}

function drawCenterBanner(ctx, title, sub, color = '#ffffff') {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10,16,32,0.72)';
  rr(ctx, 340, 300, 600, 130, 14);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText(title, 640, 342);
  if (sub) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(sub, 640, 392);
  }
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(8,12,24,0.62)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('M A K E . F U N   •   5 - A - S I D E   S O C C E R', 640, 210);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 92px sans-serif';
  ctx.fillText('ROVERS CUP', 640, 292);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = '#bfdbfe';
  ctx.fillText('Rovers  vs  Harbour  —  a two-minute match, first to the final whistle', 640, 352);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#ffffff';
  const lines = [
    'WASD / arrows — move     X — pass to the best teammate',
    'Hold C or Space — charge a shot, release to shoot     Shift — sprint (drains stamina)',
    'Click a teammate — pass to them     Click near the goal — shoot there',
    'Tired players run slower and shoot weaker. Shape the move — pass, press, then finish.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 640, 408 + i * 26));
  if (Math.floor(world.now * 1.6) % 2 === 0) {
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('Press ENTER to kick off', 640, 540);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '15px sans-serif';
  ctx.fillText('or press D to watch an AI vs AI demo', 640, 574);
}

function drawFullTime(ctx, world) {
  ctx.fillStyle = 'rgba(8,12,24,0.66)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const [a, b] = world.score;
  const winner = a > b ? 'Rovers win!' : b > a ? 'Harbour win!' : 'A draw!';
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('F U L L   T I M E', 640, 168);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 72px sans-serif';
  ctx.fillText(`${a}  –  ${b}`, 640, 238);
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(winner, 640, 292);
  // Scorers.
  ctx.font = '17px sans-serif';
  ctx.fillStyle = '#e5e7eb';
  world.scorers.forEach((s, i) => {
    ctx.fillText(`${s.minute}'  ${s.name}  (${TEAMS[s.team].short})`, 640, 336 + i * 26);
  });
  // Stats.
  const y0 = 336 + world.scorers.length * 26 + 18;
  const possTotal = world.stats.possession[0] + world.stats.possession[1] || 1;
  const poss0 = Math.round((world.stats.possession[0] / possTotal) * 100);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`Shots   ${world.stats.shots[0]} – ${world.stats.shots[1]}      Passes   ${world.stats.passes[0]} – ${world.stats.passes[1]}      Saves   ${world.stats.saves[0]} – ${world.stats.saves[1]}      Possession   ${poss0}% – ${100 - poss0}%`, 640, y0);
  if (Math.floor(world.now * 1.6) % 2 === 0) {
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Press ENTER for a rematch', 640, y0 + 56);
  }
}

export function drawWorld(ctx, world) {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  drawStands(ctx, world);
  drawPitch(ctx);
  drawGoal(ctx, 1);
  drawGoal(ctx, -1);
  // Players, far side first so the near side overlaps naturally.
  const sorted = [...world.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, p, world);
  drawBall(ctx, world);
  drawConfetti(ctx, world);
  drawScoreboard(ctx, world);
  drawBottomBar(ctx, world);

  if (world.state === 'title') drawTitle(ctx, world);
  else if (world.state === 'kickoff') drawCenterBanner(ctx, 'KICK-OFF', world.demo ? 'AI vs AI demo' : 'Rovers to start');
  else if (world.state === 'goal') {
    const scorer = world.scorers[world.scorers.length - 1];
    drawCenterBanner(ctx, 'GOAL!', scorer ? `${scorer.name} scores for ${TEAMS[scorer.team].name} — ${world.score[0]}–${world.score[1]}` : '', '#facc15');
  } else if (world.state === 'restart') {
    drawCenterBanner(ctx, world.restartLabel, `${TEAMS[world.restartTeam].name} take it`, '#ffffff');
  } else if (world.state === 'fulltime') drawFullTime(ctx, world);
  if (world.paused && world.state === 'play') {
    ctx.fillStyle = 'rgba(8,12,24,0.6)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED — press P to resume', 640, 400);
  }
}

// players.js: the eleven-on... five-a-side squads.
// A player is a body on the pitch: position, facing, stamina, role and a
// home spot in the formation. Movement, sprint drain and the tired state
// live here; decisions live in ai.js and match.js.

import { BALL, FORMATION, PITCH, PLAYER_R, SPEED, STAMINA, TEAMS } from './config.js';
import { clamp, dist } from './random.js';

export function makePlayer(teamId, def, index) {
  return {
    id: teamId * 10 + index,
    team: teamId,
    num: def.num,
    name: def.name,
    role: def.role,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    dir: teamId === 0 ? 0 : Math.PI, // facing the goal they attack
    stamina: STAMINA.max,
    home: { x: 0, y: 0 },
    target: null, // {x, y} the AI is steering toward, or null
    speedMul: 1, // stumble or a dive slows a player briefly
    slowUntil: 0,
    tackleAt: -10, // last tackle attempt, in match seconds
    decideAt: 0,
    controlled: false,
  };
}

export function makeSquads() {
  const players = [];
  TEAMS.forEach((team, teamId) => {
    team.players.forEach((def, i) => players.push(makePlayer(teamId, def, i)));
  });
  return players;
}

// Place every player on their formation spot. `kickoffTeam` is the team
// taking the kickoff: their forward stands on the centre spot.
export function resetFormation(players, kickoffTeam) {
  for (const p of players) {
    const spot = FORMATION[p.id % 10];
    const attackDir = TEAMS[p.team].attackDir;
    // Formation spots are written from the left goal outward; mirror them
    // for the team that attacks left.
    const fx = attackDir === 1 ? spot.x : 1 - spot.x;
    p.home.x = PITCH.left + fx * (PITCH.right - PITCH.left);
    p.home.y = PITCH.top + spot.y * (PITCH.bottom - PITCH.top);
    p.x = p.home.x;
    p.y = p.home.y;
    p.vx = 0;
    p.vy = 0;
    p.dir = attackDir === 1 ? 0 : Math.PI;
    p.target = null;
    p.speedMul = 1;
    p.stamina = Math.max(p.stamina, 55); // a breather at every restart
  }
  // The kickoff forward takes the centre spot with the ball.
  const forward = players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  if (forward) {
    forward.x = (PITCH.left + PITCH.right) / 2 - TEAMS[kickoffTeam].attackDir * 14;
    forward.y = (PITCH.top + PITCH.bottom) / 2;
  }
}

export function teamOf(players, teamId) {
  return players.filter((p) => p.team === teamId);
}

export function keeperOf(players, teamId) {
  return players.find((p) => p.team === teamId && p.role === 'GK');
}

// Move a player toward (tx, ty) at `speed`, in one physics step.
// Returns true when the player arrives within 6px.
export function steerToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 6) {
    p.vx = 0;
    p.vy = 0;
    return true;
  }
  const step = Math.min(d, speed * dt);
  p.vx = (dx / d) * speed;
  p.vy = (dy / d) * speed;
  p.x += (dx / d) * step;
  p.y += (dy / d) * step;
  if (Math.abs(p.vx) > 4 || Math.abs(p.vy) > 4) p.dir = Math.atan2(p.vy, p.vx);
  return false;
}

// Direct velocity movement (the human-controlled player). Applies the
// pitch walls and keeps the keeper inside their own half of the pitch.
export function moveByVelocity(p, vx, vy, dt, now) {
  const slowed = now < p.slowUntil;
  const mul = (slowed ? 0.45 : 1) * p.speedMul;
  p.vx = vx * mul;
  p.vy = vy * mul;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  if (Math.abs(vx) > 4 || Math.abs(vy) > 4) p.dir = Math.atan2(vy, vx);
  clampToPitch(p);
}

export function clampToPitch(p) {
  p.x = clamp(p.x, PITCH.left + PLAYER_R, PITCH.right - PLAYER_R);
  p.y = clamp(p.y, PITCH.top + PLAYER_R, PITCH.bottom - PLAYER_R);
}

// Sprint drains stamina, anything else restores it. Below the tired line
// a player runs slower and shoots weaker.
export function updateStamina(p, sprinting, dt) {
  if (sprinting) p.stamina = Math.max(0, p.stamina - STAMINA.sprintDrain * dt);
  else p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.jogRegen * dt);
}

export function isTired(p) {
  return p.stamina < STAMINA.tiredBelow;
}

export function speedFor(p, hasBall, sprinting) {
  let base = sprinting ? SPEED.sprint : SPEED.walk;
  if (hasBall) base = sprinting ? SPEED.withBallSprint : SPEED.withBall;
  if (isTired(p)) base *= STAMINA.tiredSpeed;
  return base;
}

export function nearestTo(players, x, y, teamId = null) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (teamId !== null && p.team !== teamId) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// The best receiver for a pass from `from`: a teammate ahead of the ball
// who is open, weighted by direction, distance and how far upfield they
// are. Returns null when nobody is a sensible target.
export function bestPassTarget(players, from, rng) {
  const goalX = from.team === 0 ? PITCH.right : PITCH.left;
  let best = null;
  let bestScore = -Infinity;
  for (const p of players) {
    if (p.team !== from.team || p === from || p.role === 'GK') continue;
    const d = dist(from.x, from.y, p.x, p.y);
    if (d < 30 || d > 620) continue;
    const ang = Math.atan2(p.y - from.y, p.x - from.x);
    let diff = Math.abs(ang - from.dir);
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    const forward = (p.x - from.x) * TEAMS[from.team].attackDir;
    const score = -diff * 2.2 - d * 0.004 + forward * 0.004 + rng() * 0.3;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

// A loose ball's first touch: whoever is closest and quick enough wins it.
export function nearestPlayerToBall(players, ball, teamId = null) {
  return nearestTo(players, ball.x, ball.y, teamId);
}

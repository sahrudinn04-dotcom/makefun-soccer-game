// match.js: the match itself — the state machine, the clock, goals,
// restarts, tackles, passes, shots, stamina and the record of the game.
// States: title → kickoff → play ⇄ (goal | restart) → fulltime.
// The clock only runs in play; it reads 0:00–90:00 over 120 real seconds.

import {
  BALL,
  CENTRE,
  CLOCK_RATE,
  GOAL_BOTTOM,
  GOAL_DEPTH,
  GOAL_TOP,
  MATCH_MINUTES,
  PITCH,
  STAMINA,
  TACKLE,
  TEAMS,
} from './config.js';
import { clamp, dist, makeRng, range } from './random.js';
import { ballCrossing, dribbleBall, kickBall, makeBall, placeBallAtCentre, updateBall } from './ball.js';
import { autoSwitchControl, keeperSave, updateAI } from './ai.js';
import {
  bestPassTarget,
  isTired,
  keeperOf,
  makeSquads,
  moveByVelocity,
  nearestPlayerToBall,
  nearestTo,
  resetFormation,
  speedFor,
  teamOf,
  updateStamina,
} from './players.js';

export function createWorld(seed = 1) {
  const world = {
    seed,
    rng: makeRng(seed),
    players: makeSquads(),
    ball: makeBall(),
    state: 'title',
    stateT: 0,
    now: 0, // real seconds since boot, for cooldowns
    clock: 0, // match minutes, 0..90
    score: [0, 0],
    scorers: [], // {name, team, minute}
    stats: {
      shots: [0, 0],
      passes: [0, 0],
      saves: [0, 0],
      possession: [0, 0], // seconds with the ball
    },
    events: [], // latest first, newest match events
    crowd: 0.15, // crowd excitement 0..1
    confetti: [], // {x, y, vx, vy, color, life}
    restartLabel: '',
    restartTeam: 0,
    charge: 0, // shot charge 0..1 while the human holds shoot
    charging: false,
    demo: false,
    paused: false,
    lastSwitch: -10,
    sound: null, // set by main.js
  };
  resetFormation(world.players, 0);
  placeBallAtCentre(world.ball);
  const kickoffForward = world.players.find((p) => p.team === 0 && p.role === 'FW');
  world.ball.owner = kickoffForward;
  return world;
}

function logEvent(world, text) {
  world.events.unshift(text);
  if (world.events.length > 5) world.events.pop();
}

function clockText(world) {
  const total = Math.floor(world.clock);
  const min = Math.floor(total);
  const sec = Math.floor((world.clock - min) * 60);
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export { clockText };

function goalXFor(teamId) {
  return TEAMS[teamId].attackDir === 1 ? PITCH.right : PITCH.left;
}

function ownGoalXFor(teamId) {
  return TEAMS[teamId].attackDir === 1 ? PITCH.left : PITCH.right;
}

// --- restarts -------------------------------------------------------------

function startKickoff(world, kickoffTeam) {
  resetFormation(world.players, kickoffTeam);
  placeBallAtCentre(world.ball);
  const forward = world.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  world.ball.owner = forward;
  if (forward) forward.controlled = false;
  world.state = 'kickoff';
  world.stateT = 0;
  world.charge = 0;
  world.charging = false;
  if (!world.demo) autoSwitchControl(world, world.now);
}

function startRestart(world, label, teamId, place, owner) {
  world.ball.x = place.x;
  world.ball.y = place.y;
  world.ball.z = 0;
  world.ball.vz = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.owner = owner;
  world.ball.intended = null;
  if (owner) {
    owner.x = place.x;
    owner.y = place.y;
    owner.vx = 0;
    owner.vy = 0;
  }
  world.restartLabel = label;
  world.restartTeam = teamId;
  world.state = 'restart';
  world.stateT = 0;
  if (!world.demo) autoSwitchControl(world, world.now);
}

// The ball crossed a line: goal, corner, goal kick or throw-in.
function handleCrossing(world, kind) {
  const ball = world.ball;
  if (kind === 'goal-left' || kind === 'goal-right') {
    const scorerTeam = kind === 'goal-right' ? 0 : 1; // Rovers attack right
    const scorer = ball.owner || nearestPlayerToBall(world.players, ball, scorerTeam);
    world.score[scorerTeam]++;
    const minute = Math.max(1, Math.ceil(world.clock));
    const name = scorer ? scorer.name : TEAMS[scorerTeam].name;
    world.scorers.push({ name, team: scorerTeam, minute });
    logEvent(world, `GOAL ${minute}' — ${name} (${TEAMS[scorerTeam].short})`);
    world.crowd = 1;
    spawnConfetti(world, kind === 'goal-right' ? PITCH.right : PITCH.left, CENTRE.y);
    // The net catches the ball: kill most of its speed on the spot.
    ball.vx *= 0.12;
    ball.vy *= 0.12;
    ball.vz = 0;
    ball.z = 0;
    world.sound.horn();
    world.sound.cheer(true);
    world.state = 'goal';
    world.stateT = 0;
    world.goalScorerTeam = scorerTeam;
    return;
  }
  if (kind === 'out-left' || kind === 'out-right') {
    const leftSide = kind === 'out-left';
    const attackingTeam = leftSide ? 1 : 0; // Harbour attacks left, Rovers right
    const gx = leftSide ? PITCH.left : PITCH.right;
    if (ball.lastTouch === attackingTeam) {
      // Attacker touched it last: goal kick for the defending keeper.
      const keeper = keeperOf(world.players, 1 - attackingTeam);
      startRestart(world, 'GOAL KICK', 1 - attackingTeam, { x: gx + (leftSide ? 40 : -40), y: CENTRE.y }, keeper);
    } else {
      // Defender touched it last: corner for the attackers.
      const cornerY = ball.y < CENTRE.y ? PITCH.top + 24 : PITCH.bottom - 24;
      const taker = nearestTo(teamOf(world.players, attackingTeam).filter((p) => p.role !== 'GK'), gx, cornerY);
      startRestart(world, 'CORNER', attackingTeam, { x: gx + (leftSide ? 18 : -18), y: cornerY }, taker);
    }
    return;
  }
  // Throw-in: the team that did not touch it last takes it.
  const throwTeam = 1 - ball.lastTouch;
  const y = kind === 'out-top' ? PITCH.top + 16 : PITCH.bottom - 16;
  const x = clamp(ball.x, PITCH.left + 30, PITCH.right - 30);
  const taker = nearestTo(teamOf(world.players, throwTeam).filter((p) => p.role !== 'GK'), x, y);
  startRestart(world, 'THROW-IN', throwTeam, { x, y }, taker);
}

function spawnConfetti(world, x, y) {
  const colors = ['#facc15', '#ffffff', '#2563eb', '#dc2626', '#22c55e'];
  for (let i = 0; i < 90; i++) {
    world.confetti.push({
      x: x + range(world.rng, -30, 30),
      y: y + range(world.rng, -40, 40),
      vx: range(world.rng, -160, 160),
      vy: range(world.rng, -260, -40),
      color: colors[Math.floor(world.rng() * colors.length)],
      life: range(world.rng, 1.2, 2.4),
    });
  }
}

// --- the human's actions ---------------------------------------------------

function humanPass(world, target) {
  const carrier = world.ball.owner;
  if (!carrier) return;
  const lead = 0.45;
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  kickBall(world.ball, tx, ty, BALL.passSpeed, 0, carrier.team);
  world.ball.intended = target;
  world.stats.passes[carrier.team]++;
  world.sound.kick(0.4);
}

function humanShoot(world, power, aimX, aimY) {
  const carrier = world.ball.owner;
  if (!carrier) return;
  const tired = isTired(carrier);
  const speed = BALL.shotMin + (BALL.shotMax - BALL.shotMin) * power * (tired ? STAMINA.tiredShot : 1);
  const jitter = (1 - power) * 26;
  const ay = clamp(aimY + range(world.rng, -jitter, jitter), GOAL_TOP + 6, GOAL_BOTTOM - 6);
  kickBall(world.ball, aimX, ay, speed, BALL.shotLift * power, carrier.team);
  world.stats.shots[carrier.team]++;
  world.sound.kick(0.9);
}

function updateHuman(world, input, dt) {
  const controlled = world.players.find((p) => p.controlled);
  if (!controlled) return;
  const ball = world.ball;
  const hasBall = ball.owner === controlled;

  // Movement.
  const mv = input.moveVector();
  const sprinting = input.sprint && controlled.stamina > 1;
  const speed = speedFor(controlled, hasBall, sprinting);
  moveByVelocity(controlled, mv.x * speed, mv.y * speed, dt, world.now);
  updateStamina(controlled, sprinting && (mv.x !== 0 || mv.y !== 0), dt);

  // Mouse: click a teammate to pass to them, click the goal to shoot.
  for (const click of input.takeClicks()) {
    if (!hasBall) continue;
    const mate = nearestTo(teamOf(world.players, 0).filter((p) => p.role !== 'GK' && p !== controlled), click.x, click.y);
    if (mate && dist(mate.x, mate.y, click.x, click.y) < 30) {
      humanPass(world, mate);
      return;
    }
    const gx = goalXFor(0);
    if (click.x > PITCH.right - 260) {
      humanShoot(world, 0.7, gx, clamp(click.y, GOAL_TOP + 8, GOAL_BOTTOM - 8));
      return;
    }
  }

  if (!hasBall) {
    world.charging = false;
    world.charge = 0;
    return;
  }

  // X: pass to the best teammate. Hold C/Space: charge a shot.
  if (input.wasPressed('KeyX')) {
    const target = bestPassTarget(world.players, controlled, world.rng);
    if (target) humanPass(world, target);
  }
  if (input.shootHeld) {
    world.charging = true;
    world.charge = Math.min(1, world.charge + dt / 0.9);
  } else if (world.charging || input.wasReleased('KeyC') || input.wasReleased('Space')) {
    if (world.charge > 0.08) {
      const gx = goalXFor(0);
      const aimY = CENTRE.y + (controlled.y - CENTRE.y) * 0.35;
      humanShoot(world, 0.35 + 0.65 * world.charge, gx, aimY);
    }
    world.charging = false;
    world.charge = 0;
  }
}

// --- tackles and loose balls ------------------------------------------------

function updateTackles(world, dt) {
  const carrier = world.ball.owner;
  if (!carrier || world.ball.z > 0) return;
  for (const p of world.players) {
    if (p.team === carrier.team || p.role === 'GK') continue;
    if (world.now - p.tackleAt < TACKLE.cooldown) continue;
    if (dist(p.x, p.y, carrier.x, carrier.y) > TACKLE.range) continue;
    p.tackleAt = world.now;
    if (world.rng() < TACKLE.chance) {
      // Steal: the ball changes feet and the carrier stumbles.
      world.ball.owner = p;
      p.dir = Math.atan2(CENTRE.y - p.y, goalXFor(p.team) - p.x);
      carrier.slowUntil = world.now + TACKLE.stumble;
      world.sound.kick(0.5);
      logEvent(world, `${p.name} wins it back`);
    } else {
      // A mistimed tackle leaves the defender behind.
      p.slowUntil = world.now + TACKLE.stumble;
    }
  }
}

function updateLooseBall(world) {
  const ball = world.ball;
  if (ball.owner || ball.z > 12) return;
  const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  const taker = nearestPlayerToBall(world.players, ball);
  if (!taker) return;
  const d = dist(taker.x, taker.y, ball.x, ball.y);
  if (speed >= 620 && d < 15) {
    // A fast ball — a shot — is blocked, not controlled: it deflects.
    const ang = Math.atan2(ball.vy, ball.vx) + range(world.rng, -0.9, 0.9);
    const ns = speed * 0.45;
    ball.vx = Math.cos(ang) * ns;
    ball.vy = Math.sin(ang) * ns;
    ball.vz = 60;
    ball.intended = null;
    world.sound.kick(0.7);
    return;
  }
  const radius = ball.intended === taker ? BALL.controlRadius + 6 : BALL.controlRadius;
  if (d < radius && speed < 620) {
    ball.owner = taker;
    ball.intended = null;
    ball.vx = 0;
    ball.vy = 0;
    dribbleBall(ball, taker);
  }
}

// --- the main update --------------------------------------------------------

export function updateWorld(world, input, dt) {
  world.now += dt;

  // Global keys, in any state.
  if (input.wasPressed('KeyM')) {
    const muted = world.sound.toggleMute();
    logEvent(world, muted ? 'Sound off' : 'Sound on');
  }
  if (input.wasPressed('KeyP') && (world.state === 'play' || world.state === 'paused')) {
    world.paused = !world.paused;
  }
  if (input.wasPressed('KeyR') && (world.state === 'fulltime' || world.state === 'play' || world.state === 'goal')) {
    const fresh = createWorld(world.seed + 1);
    fresh.sound = world.sound;
    Object.assign(world, fresh);
    world.state = 'kickoff';
    world.stateT = 0;
    input.endFrame();
    return;
  }

  // Crowd excitement and confetti always decay.
  world.crowd = Math.max(0.12, world.crowd - dt * 0.25);
  for (const c of world.confetti) {
    c.vy += 420 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.life -= dt;
  }
  world.confetti = world.confetti.filter((c) => c.life > 0 && c.y < 790);

  if (world.paused && world.state === 'play') {
    // Edges live for exactly one frame: clear them before leaving, or
    // the P that paused the game pauses it off again on the next frame.
    input.endFrame();
    return;
  }

  switch (world.state) {
    case 'title': {
      if (input.wasPressed('Enter')) {
        world.sound.unlock();
        world.sound.click();
        world.state = 'kickoff';
        world.stateT = 0;
      } else if (input.wasPressed('KeyD')) {
        world.sound.unlock();
        world.demo = true;
        world.state = 'kickoff';
        world.stateT = 0;
        logEvent(world, 'Demo: AI vs AI');
      }
      break;
    }
    case 'kickoff': {
      world.stateT += dt;
      if (world.stateT > 1.1) {
        world.state = 'play';
        world.stateT = 0;
        world.sound.whistle(1);
      }
      break;
    }
    case 'play': {
      world.clock += dt * CLOCK_RATE;
      world.stateT += dt;
      if (world.ball.owner) world.stats.possession[world.ball.owner.team] += dt;

      if (!world.demo) updateHuman(world, input, dt);
      updateAI(world, dt, world.now);
      updateBall(world.ball, dt);
      updateTackles(world, dt);
      updateLooseBall(world);
      if (!world.demo) autoSwitchControl(world, world.now);

      // The keeper's save happens before the goal call.
      for (const teamId of [0, 1]) {
        const keeper = keeperOf(world.players, teamId);
        if (keeperSave(keeper, world.ball, world)) break;
      }
      const crossing = ballCrossing(world.ball);
      if (crossing !== 'in') handleCrossing(world, crossing);

      if (world.clock >= MATCH_MINUTES) {
        world.clock = MATCH_MINUTES;
        world.state = 'fulltime';
        world.stateT = 0;
        world.sound.whistle(3);
        world.sound.cheer(false);
        logEvent(world, 'Full time');
      }
      break;
    }
    case 'goal': {
      world.stateT += dt;
      updateBall(world.ball, dt);
      // Keep the ball inside the net while the crowd celebrates.
      const gx = world.goalScorerTeam === 0 ? PITCH.right : PITCH.left;
      if (world.goalScorerTeam === 0) world.ball.x = Math.min(world.ball.x, gx + GOAL_DEPTH - 4);
      else world.ball.x = Math.max(world.ball.x, gx - GOAL_DEPTH + 4);
      if (world.stateT > 2.8) startKickoff(world, 1 - world.goalScorerTeam);
      break;
    }
    case 'restart': {
      world.stateT += dt;
      if (world.stateT > 1.1) {
        world.state = 'play';
        world.stateT = 0;
      }
      break;
    }
    case 'fulltime': {
      if (input.wasPressed('Enter')) {
        const fresh = createWorld(world.seed + 1);
        fresh.sound = world.sound;
        Object.assign(world, fresh);
        world.state = 'kickoff';
        world.stateT = 0;
      }
      break;
    }
  }

  input.endFrame();
}

// --- deterministic setups for screenshots ----------------------------------

// Place the world into a named moment, so screenshots are reproducible.
// start: title screen. play: mid-match, 1-0, ball at Cole's feet.
// goal: just scored, 2-1, ball in the net, crowd roaring. end: full time.
export function setupShot(world, shot) {
  const rng = world.rng;
  if (shot === 'start') {
    world.state = 'title';
    return;
  }
  if (shot === 'play') {
    world.state = 'play';
    world.clock = 34.2;
    world.score = [1, 0];
    world.scorers = [{ name: 'Diaz', team: 0, minute: 12 }];
    world.stats.shots = [4, 2];
    world.stats.passes = [31, 24];
    resetFormation(world.players, 0);
    const cole = world.players.find((p) => p.name === 'Cole');
    cole.x = 560;
    cole.y = 380;
    cole.dir = 0;
    world.ball.owner = cole;
    dribbleBall(world.ball, cole);
    const liam = world.players.find((p) => p.name === 'Liam');
    liam.x = 760;
    liam.y = 400;
    const diaz = world.players.find((p) => p.name === 'Diaz');
    diaz.x = 830;
    diaz.y = 330;
    const kip = world.players.find((p) => p.name === 'Kip');
    kip.x = 640;
    kip.y = 430;
    const ash = world.players.find((p) => p.name === 'Ash');
    ash.x = 420;
    ash.y = 300;
    cole.controlled = true;
    return;
  }
  if (shot === 'goal') {
    world.state = 'goal';
    world.stateT = 0.7;
    world.clock = 67.5;
    world.score = [2, 1];
    world.scorers = [
      { name: 'Diaz', team: 0, minute: 12 },
      { name: 'Liam', team: 1, minute: 41 },
      { name: 'Diaz', team: 0, minute: 68 },
    ];
    world.stats.shots = [9, 6];
    world.stats.passes = [58, 51];
    world.crowd = 1;
    world.goalScorerTeam = 0;
    resetFormation(world.players, 1);
    const diaz = world.players.find((p) => p.name === 'Diaz');
    diaz.x = PITCH.right - 90;
    diaz.y = CENTRE.y - 40;
    const cole = world.players.find((p) => p.name === 'Cole');
    cole.x = PITCH.right - 170;
    cole.y = CENTRE.y + 70;
    const ned = world.players.find((p) => p.name === 'Ned');
    ned.x = PITCH.right - 30;
    ned.y = CENTRE.y + 55;
    world.ball.owner = null;
    world.ball.x = PITCH.right + 12;
    world.ball.y = CENTRE.y - 8;
    world.ball.z = 0;
    world.ball.vx = 0;
    world.ball.vy = 0;
    spawnConfetti(world, PITCH.right, CENTRE.y);
    // Freeze the confetti mid-burst for the shot.
    for (const c of world.confetti) {
      c.x += range(rng, -60, 60);
      c.y += range(rng, -90, 10);
    }
    return;
  }
  if (shot === 'end') {
    world.state = 'fulltime';
    world.clock = MATCH_MINUTES;
    world.score = [3, 2];
    world.scorers = [
      { name: 'Diaz', team: 0, minute: 12 },
      { name: 'Liam', team: 1, minute: 41 },
      { name: 'Diaz', team: 0, minute: 68 },
      { name: 'Cole', team: 0, minute: 79 },
      { name: 'Kip', team: 1, minute: 86 },
    ];
    world.stats.shots = [14, 11];
    world.stats.passes = [88, 79];
    world.stats.saves = [3, 4];
    world.stats.possession = [68, 52];
    resetFormation(world.players, 0);
    return;
  }
}

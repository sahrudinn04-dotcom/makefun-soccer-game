// ai.js: the brains off the ball and on it.
// - Teammates hold their shape, drift toward the ball and make runs.
// - Opponents press the carrier, mark the nearest threat and track back.
// - Keepers shuffle along their line and dive at shots.
// - An AI carrier weighs a shot, a pass to a better-placed teammate, or
//   a dribble into space, and picks one every few tenths of a second.
// The human's controlled player is steered by input, never by this file.

import { AI, BALL, CENTRE, GOAL_BOTTOM, GOAL_TOP, PITCH, SPEED, TEAMS } from './config.js';
import { angleTo, clamp, dist, range } from './random.js';
import { bestPassTarget, keeperOf, nearestTo, speedFor, steerToward, teamOf } from './players.js';
import { kickBall } from './ball.js';

function goalXFor(teamId) {
  return TEAMS[teamId].attackDir === 1 ? PITCH.right : PITCH.left;
}

function ownGoalXFor(teamId) {
  return TEAMS[teamId].attackDir === 1 ? PITCH.left : PITCH.right;
}

// Where a player stands when their team has the ball: their formation
// spot, pulled toward the ball and pushed upfield.
function attackingSpot(p, ball) {
  const dir = TEAMS[p.team].attackDir;
  const pull = AI.supportShift;
  const x = p.home.x + (ball.x - p.home.x) * pull + dir * 60;
  const y = p.home.y + (ball.y - p.home.y) * pull * 0.7;
  return { x: clamp(x, PITCH.left + 20, PITCH.right - 20), y: clamp(y, PITCH.top + 20, PITCH.bottom - 20) };
}

// Where a player stands when defending: goal-side of their spot, between
// the ball and their own goal.
function defendingSpot(p, ball) {
  const gx = ownGoalXFor(p.team);
  const x = p.home.x + (gx - p.home.x) * 0.15 + (ball.x - p.home.x) * 0.12;
  const y = p.home.y + (ball.y - p.home.y) * 0.25;
  return { x: clamp(x, PITCH.left + 20, PITCH.right - 20), y: clamp(y, PITCH.top + 20, PITCH.bottom - 20) };
}

// The keeper: shuffle along the line between the ball and the goal's
// centre, a step off the line; on a shot, commit to a side a beat late
// and dive there, so a well-placed shot beats them. A loose ball close
// to the goal is the keeper's to collect.
export function updateKeeper(keeper, ball, world, dt, now) {
  const gx = ownGoalXFor(keeper.team);
  const lineX = gx + (keeper.team === 0 ? 26 : -26);
  const targetY = clamp(CENTRE.y + (ball.y - CENTRE.y) * 0.45, GOAL_TOP + 14, GOAL_BOTTOM - 14);
  if (!ball.owner && ball.z < 12 && dist(keeper.x, keeper.y, ball.x, ball.y) < 150) {
    steerToward(keeper, ball.x, ball.y, SPEED.gk, dt);
    return;
  }
  const shotIncoming = !ball.owner && Math.abs(ball.vx) > 380 && ball.z < 60;
  if (shotIncoming) {
    const closing = (ball.x - gx) * TEAMS[keeper.team].attackDir > 0;
    if (closing) {
      if (!keeper.diving) {
        keeper.diving = true;
        keeper.diveAt = now;
        // Commit to where the shot is going, with a little error.
        keeper.diveY = clamp(ball.y + (world.rng() - 0.5) * 56, GOAL_TOP + 10, GOAL_BOTTOM - 10);
      }
      // A beat of reaction time before the dive starts.
      if (now - keeper.diveAt > 0.22) {
        steerToward(keeper, lineX, keeper.diveY, SPEED.keeperDive, dt);
      }
      return;
    }
  }
  keeper.diving = false;
  steerToward(keeper, lineX, targetY, SPEED.gk, dt);
}

// A keeper close to a low, fast ball at the goalmouth smothers it.
export function keeperSave(keeper, ball, world) {
  if (ball.owner || ball.z > 46) return false;
  if (world.now - (keeper.saveAt || -10) < 1.0) return false; // one save a second, at most
  const gx = ownGoalXFor(keeper.team);
  if (Math.abs(ball.x - gx) > 34) return false;
  if (dist(keeper.x, keeper.y, ball.x, ball.y) > 30) return false;
  // Parry it wide and high.
  const away = keeper.team === 0 ? 1 : -1;
  kickBall(ball, ball.x + away * 260, ball.y + (ball.y > CENTRE.y ? -180 : 180), 430, 130, keeper.team);
  keeper.saveAt = world.now;
  keeper.diving = false;
  world.stats.saves[keeper.team]++;
  world.events.push(`${keeper.name} saves!`);
  world.sound.kick(0.9);
  return true;
}

// The forward nearest the goal makes a run in behind when a teammate
// has the ball; the rest hold their attacking spots.
function updateOffBall(p, ball, world, dt) {
  // The intended receiver of a pass runs to meet the ball.
  if (ball.intended === p && !ball.owner) {
    steerToward(p, ball.x, ball.y, SPEED.ai + 30, dt);
    return;
  }
  // A loose ball is chased: the nearest outfield player of each team
  // runs at it, so play never stalls with the ball sitting free. The
  // human-controlled player is left out of the pick: they chase it
  // themselves, and otherwise nobody would go.
  if (!ball.owner && ball.z < 12) {
    const mates = teamOf(world.players, p.team).filter((q) => q.role !== 'GK' && !q.controlled);
    if (nearestTo(mates, ball.x, ball.y) === p) {
      steerToward(p, ball.x, ball.y, SPEED.ai + 26, dt);
      return;
    }
  }
  const carrier = ball.owner;
  const myTeamHasIt = carrier && carrier.team === p.team;
  if (myTeamHasIt && p.role === 'FW' && carrier !== p) {
    // Run toward the goal, staying onside of the ball's line.
    const gx = goalXFor(p.team);
    const runX = clamp(ball.x + TEAMS[p.team].attackDir * 170, PITCH.left + 30, PITCH.right - 30);
    steerToward(p, runX, clamp(ball.y * 0.6 + CENTRE.y * 0.4, PITCH.top + 30, PITCH.bottom - 30), SPEED.ai, dt);
    return;
  }
  if (myTeamHasIt) {
    const spot = attackingSpot(p, ball);
    steerToward(p, spot.x, spot.y, SPEED.ai, dt);
    return;
  }
  // Defending: the closest outfield player presses, the rest hold shape.
  const foes = teamOf(world.players, p.team).filter((q) => q.role !== 'GK');
  const presser = carrier ? nearestTo(foes, carrier.x, carrier.y) : null;
  if (carrier && presser === p && dist(p.x, p.y, carrier.x, carrier.y) < AI.pressRange) {
    steerToward(p, carrier.x, carrier.y, SPEED.ai + 22, dt);
    return;
  }
  const spot = defendingSpot(p, ball);
  steerToward(p, spot.x, spot.y, SPEED.ai, dt);
}

// An AI carrier decides: shoot if close and the lane is open, pass to a
// teammate in a better spot, or dribble toward the goal.
export function aiCarrierDecision(carrier, world, dt, now) {
  if (now < carrier.decideAt) return;
  carrier.decideAt = now + AI.decideEvery;
  const ball = world.ball;
  const gx = goalXFor(carrier.team);
  const goalDist = dist(carrier.x, carrier.y, gx, CENTRE.y);
  const keeper = keeperOf(world.players, 1 - carrier.team);
  const keeperGap = keeper ? Math.abs(keeper.y - CENTRE.y) : 0;
  const rng = world.rng;

  // Shoot: inside range, and the keeper is off their line or far away.
  if (goalDist < AI.shootRange && (keeperGap > 34 || goalDist < 150 || rng() < 0.35)) {
    const aimY = CENTRE.y + range(rng, -1, 1) * (GOAL_BOTTOM - GOAL_TOP) * 0.36;
    const power = clamp(1 - goalDist / 700, 0.45, 1);
    kickBall(ball, gx, aimY, BALL.shotMin + (BALL.shotMax - BALL.shotMin) * power, BALL.shotLift * power, carrier.team);
    world.stats.shots[carrier.team]++;
    world.sound.kick(0.8);
    return;
  }
  // Pass: a teammate is better placed than carrying on.
  const target = bestPassTarget(world.players, carrier, rng);
  if (target && rng() < 0.55) {
    const lead = 0.45;
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    kickBall(ball, tx, ty, BALL.passSpeed, 0, carrier.team);
    world.stats.passes[carrier.team]++;
    world.sound.kick(0.4);
    return;
  }
  // Dribble: toward the goal, steering away from the nearest opponent.
  const foe = nearestTo(teamOf(world.players, 1 - carrier.team), carrier.x, carrier.y);
  let ang = angleTo(carrier.x, carrier.y, gx, CENTRE.y);
  if (foe && dist(foe.x, foe.y, carrier.x, carrier.y) < 90) {
    ang += (carrier.y < foe.y ? -1 : 1) * 0.7;
  }
  carrier.dir = ang;
  const speed = speedFor(carrier, true, false);
  carrier.vx = Math.cos(ang) * speed;
  carrier.vy = Math.sin(ang) * speed;
}

// Run one AI step for every player the human does not control.
export function updateAI(world, dt, now) {
  const ball = world.ball;
  for (const p of world.players) {
    if (p.controlled) continue;
    if (p.role === 'GK') {
      updateKeeper(p, ball, world, dt, now);
      continue;
    }
    if (ball.owner === p) {
      aiCarrierDecision(p, world, dt, now);
      // A dribbling carrier keeps moving in their facing direction.
      if (ball.owner === p && (Math.abs(p.vx) < 10 && Math.abs(p.vy) < 10)) {
        const speed = speedFor(p, true, false);
        p.vx = Math.cos(p.dir) * speed;
        p.vy = Math.sin(p.dir) * speed;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.x = clamp(p.x, PITCH.left + 14, PITCH.right - 14);
      p.y = clamp(p.y, PITCH.top + 14, PITCH.bottom - 14);
      continue;
    }
    updateOffBall(p, ball, world, dt);
  }
}

// The human controls the outfield Rover nearest the ball. Switches are
// instant on a turnover, and throttled otherwise so the ring does not
// flicker between two players.
export function autoSwitchControl(world, now) {
  if (world.demo) return;
  const ball = world.ball;
  const rovers = teamOf(world.players, 0).filter((p) => p.role !== 'GK');
  const next = nearestTo(rovers, ball.x, ball.y);
  const current = world.players.find((p) => p.controlled);
  if (!next) return;
  const turnover = ball.owner && ball.owner.team === 0 && ball.owner !== current;
  if (current === next) return;
  if (!turnover && now - world.lastSwitch < 0.6) return;
  if (current) current.controlled = false;
  next.controlled = true;
  world.lastSwitch = now;
}

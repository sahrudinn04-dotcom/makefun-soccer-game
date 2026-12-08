// ball.js: the ball itself — rolling friction, a shot that rises and
// falls, posts that bounce it, and the dribble that keeps it glued to
// its carrier's feet. Goal and out-of-bounds calls belong to match.js;
// this file only moves the ball and says where it is.

import { BALL, BALL_R, CENTRE, GOAL_BOTTOM, GOAL_DEPTH, GOAL_TOP, PITCH } from './config.js';

export function makeBall() {
  return {
    x: CENTRE.x,
    y: CENTRE.y,
    z: 0, // height above the turf; a shot lifts it
    vz: 0,
    vx: 0,
    vy: 0,
    owner: null, // the player dribbling it, or null while it travels
    lastTouch: 0, // team id that last touched it (for throw-ins)
    trail: [], // recent positions, for the motion streak
  };
}

export function placeBallAtCentre(ball) {
  ball.x = CENTRE.x;
  ball.y = CENTRE.y;
  ball.z = 0;
  ball.vz = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.owner = null;
  ball.trail = [];
}

// Kick the ball toward (tx, ty) at `speed`, lifting it by `lift`.
// A lifted ball cannot be controlled until it comes back down.
export function kickBall(ball, tx, ty, speed, lift, teamId) {
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = lift;
  ball.owner = null;
  ball.lastTouch = teamId;
}

// The carrier dribbles: the ball sits just ahead of their feet.
export function dribbleBall(ball, carrier) {
  ball.x = carrier.x + Math.cos(carrier.dir) * BALL.dribbleGap;
  ball.y = carrier.y + Math.sin(carrier.dir) * BALL.dribbleGap;
  ball.z = 0;
  ball.vz = 0;
  ball.vx = carrier.vx;
  ball.vy = carrier.vy;
  ball.lastTouch = carrier.team;
}

export function updateBall(ball, dt) {
  if (ball.owner) {
    dribbleBall(ball, ball.owner);
  } else {
    // Rolling friction.
    const drag = Math.exp(-BALL.friction * dt);
    ball.vx *= drag;
    ball.vy *= drag;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    // A lifted ball rises and falls under gravity.
    if (ball.z > 0 || ball.vz > 0) {
      ball.vz -= BALL.gravity * dt;
      ball.z += ball.vz * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.vz = 0;
      }
    }
    // The posts: two small circles at the mouth corners bounce the ball.
    bounceOffPost(ball, PITCH.left, GOAL_TOP);
    bounceOffPost(ball, PITCH.left, GOAL_BOTTOM);
    bounceOffPost(ball, PITCH.right, GOAL_TOP);
    bounceOffPost(ball, PITCH.right, GOAL_BOTTOM);
  }
  // Trail for the motion streak (skip while dribbling: it barely moves).
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 10) ball.trail.shift();
}

function bounceOffPost(ball, px, py) {
  const dx = ball.x - px;
  const dy = ball.y - py;
  const d = Math.sqrt(dx * dx + dy * dy);
  const min = BALL_R + 4;
  if (d > 0.01 && d < min && ball.z < 30) {
    const nx = dx / d;
    const ny = dy / d;
    const dot = ball.vx * nx + ball.vy * ny;
    if (dot < 0) {
      ball.vx -= 2 * dot * nx;
      ball.vy -= 2 * dot * ny;
      ball.vx *= 0.7;
      ball.vy *= 0.7;
    }
    ball.x = px + nx * min;
    ball.y = py + ny * min;
  }
}

// Where the ball is on the pitch: 'in', 'goal-left', 'goal-right',
// 'out-left', 'out-right', 'out-top', 'out-bottom'. The goal mouth is
// the only gap in the lines; everything else is out of play.
export function ballCrossing(ball) {
  const inMouth = ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM;
  if (ball.x < PITCH.left - GOAL_DEPTH) return inMouth ? 'goal-left' : 'out-left';
  if (ball.x > PITCH.right + GOAL_DEPTH) return inMouth ? 'goal-right' : 'out-right';
  if (ball.y < PITCH.top) return 'out-top';
  if (ball.y > PITCH.bottom) return 'out-bottom';
  return 'in';
}

export function ballSpeed(ball) {
  return Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
}

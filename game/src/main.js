// main.js: the entry point. Boots the canvas, runs the fixed-step loop,
// wires input and sound into the match, and honours the screenshot hooks:
//   ?shot=start|play|goal|end&seed=N  — stage a named moment, deterministically
//   ?clock=NN                          — start the match clock at NN minutes
//   ?demo=1                            — AI plays both sides
//   ?speed=N                           — run the simulation N times faster (tests)
// The match state is exposed as window.__match for play-tests.

import { CANVAS_H, CANVAS_W } from './config.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { createWorld, setupShot, updateWorld } from './match.js';
import { drawWorld } from './render.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '1');
const shot = params.get('shot');
const startClock = Number(params.get('clock') || '0');
const demo = params.get('demo') === '1';
const speed = Math.max(1, Math.min(8, Number(params.get('speed') || '1')));

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const world = createWorld(seed);
world.sound = new SoundBank();
if (startClock > 0) world.clock = startClock;
if (demo) {
  // A demo kicks off on its own: no title screen to press through.
  world.demo = true;
  world.state = 'kickoff';
  world.stateT = 0;
}
if (shot) setupShot(world, shot);

const input = new Input(canvas);
window.__match = world;
window.__input = input;

const status = document.getElementById('status');
function announce() {
  if (!status) return;
  const s = world.score;
  status.textContent = `Rovers ${s[0]}, Harbour ${s[1]}, state ${world.state}`;
}

// Fixed-step loop: 60 physics steps a second, render each frame.
let last = performance.now();
let acc = 0;
let lastAnnounce = 0;
const STEP = 1 / 60;

function frame(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25; // a tab that slept does not fast-forward the match
  acc += dt * speed;
  try {
    while (acc >= STEP) {
      updateWorld(world, input, STEP);
      acc -= STEP;
    }
    drawWorld(ctx, world);
  } catch (err) {
    // One bad frame must never freeze the match: report it and carry on.
    console.error('frame error:', err);
    acc = 0;
  }
  if (now - lastAnnounce > 1000) {
    lastAnnounce = now;
    announce();
  }
  requestAnimationFrame(frame);
}

// First gesture unlocks audio (browsers block sound before one).
window.addEventListener('pointerdown', () => world.sound.unlock(), { once: true });
window.addEventListener('keydown', () => world.sound.unlock(), { once: true });

requestAnimationFrame(frame);
window.__gameReady = true;

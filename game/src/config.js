// Rovers Cup — 5-a-side soccer.
// config.js: every number that shapes the pitch, the teams and the match.
// Nothing here knows about drawing or input; it is pure tuning data.

export const CANVAS_W = 1280;
export const CANVAS_H = 800;

// The pitch lives inside the stands. x: 160..1120, y: 110..690.
export const PITCH = { left: 160, right: 1120, top: 110, bottom: 690 };
export const PITCH_W = PITCH.right - PITCH.left;
export const PITCH_H = PITCH.bottom - PITCH.top;
export const CENTRE = { x: (PITCH.left + PITCH.right) / 2, y: (PITCH.top + PITCH.bottom) / 2 };

// Goals sit on the left and right lines. Mouth height 130, net depth 26.
export const GOAL_MOUTH = 130;
export const GOAL_DEPTH = 26;
export const GOAL_TOP = CENTRE.y - GOAL_MOUTH / 2;
export const GOAL_BOTTOM = CENTRE.y + GOAL_MOUTH / 2;

// A full match lasts 120 real seconds and reads as 90 match minutes.
export const MATCH_REAL_SECONDS = 120;
export const MATCH_MINUTES = 90;
export const CLOCK_RATE = MATCH_MINUTES / MATCH_REAL_SECONDS; // match minutes per real second

export const PLAYER_R = 13;
export const BALL_R = 7;

export const TEAMS = [
  {
    id: 0,
    name: 'Rovers',
    short: 'ROV',
    kit: '#2563eb', // blue shirts
    trim: '#ffffff',
    socks: '#1e40af',
    attackDir: 1, // attacks the right-hand goal
    players: [
      { num: 1, name: 'Gus', role: 'GK' },
      { num: 4, name: 'Ash', role: 'DF' },
      { num: 5, name: 'Ben', role: 'DF' },
      { num: 8, name: 'Cole', role: 'MF' },
      { num: 9, name: 'Diaz', role: 'FW' },
    ],
  },
  {
    id: 1,
    name: 'Harbour',
    short: 'HAR',
    kit: '#dc2626', // red shirts
    trim: '#ffffff',
    socks: '#7f1d1d',
    attackDir: -1, // attacks the left-hand goal
    players: [
      { num: 1, name: 'Ned', role: 'GK' },
      { num: 3, name: 'Ivo', role: 'DF' },
      { num: 6, name: 'Jae', role: 'DF' },
      { num: 7, name: 'Kip', role: 'MF' },
      { num: 10, name: 'Liam', role: 'FW' },
    ],
  },
];

// Kickoff spots, from each team's own half. GK first, then DF, DF, MF, FW.
export const FORMATION = [
  { x: 0.03, y: 0.5 }, // GK
  { x: 0.18, y: 0.24 }, // DF
  { x: 0.18, y: 0.76 }, // DF
  { x: 0.38, y: 0.5 }, // MF
  { x: 0.56, y: 0.5 }, // FW
];

// Movement and stamina tuning.
export const SPEED = {
  walk: 175, // px per real second
  sprint: 258,
  withBall: 152,
  withBallSprint: 212,
  ai: 168,
  gk: 200,
  keeperDive: 380,
};
export const STAMINA = {
  max: 100,
  sprintDrain: 17, // per second
  jogRegen: 9, // per second while not sprinting
  tiredBelow: 25, // below this: slower, weaker shots
  tiredSpeed: 0.78,
  tiredShot: 0.8,
};
export const BALL = {
  friction: 1.9, // rolling drag, per second
  passSpeed: 540,
  shotMin: 620,
  shotMax: 920,
  shotLift: 260, // upward velocity for a full-power shot
  gravity: 520, // pulls a lifted ball back down
  dribbleGap: 17, // ball sits this far ahead of its carrier
  controlRadius: 20, // a loose ball this close is controlled
  interceptRadius: 15,
};
export const TACKLE = {
  range: 20, // a defender this close to the carrier may steal
  chance: 0.34, // per attempt
  cooldown: 1.1, // seconds between attempts
  stumble: 0.55, // seconds a failed tackler is slow
};
export const AI = {
  decideEvery: 0.45, // seconds between carrier decisions
  shootRange: 270, // px from the goal: shoot if inside
  pressRange: 320, // an opponent this close presses the carrier
  supportShift: 0.3, // how far teammates drift toward the ball
};

// Colours for the stands and the crowd.
export const STAND = {
  top: 74,
  bottom: 716,
  left: 118,
  right: 1162,
};

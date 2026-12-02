// Ember Circuit: every tuning number and colour in one place.
// The world is a fixed 2600x1800 circuit; the renderer follows the player
// with a camera, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race. */
export const LAPS = 3;

export const WORLD = { width: 2600, height: 1800 };

export const TRACK = {
  /** Half the drivable ribbon width, in world units. */
  halfWidth: 62,
  /** How far past the ribbon edge a car may run before the wall pushes it back. */
  wallMargin: 24,
};

/** Player car tuning. Speeds are world units per second. */
export const PLAYER = {
  length: 46,
  width: 24,
  accel: 430,
  brake: 760,
  reverseMax: 140,
  /** Top speed on tarmac; off-track the cap drops to offTrackMax. */
  topSpeed: 540,
  offTrackMax: 230,
  /** Steering rate at full lock, radians per second. */
  steerRate: 2.7,
  /** Extra lateral grip loss while drifting. */
  driftGrip: 3.2,
  normalGrip: 9.0,
};

/** The three rivals: colour, silhouette tweak, pace and racing-line offset. */
export const RIVALS = [
  { name: 'Vex', color: '#e5484d', accent: '#ffd166', length: 48, width: 25, topSpeed: 512, accel: 415, offset: -26, skill: 0.97 },
  { name: 'Juno', color: '#3a86ff', accent: '#ffffff', length: 44, width: 23, topSpeed: 498, accel: 425, offset: 24, skill: 0.94 },
  { name: 'Moss', color: '#2fbf71', accent: '#123524', length: 47, width: 26, topSpeed: 488, accel: 405, offset: 0, skill: 0.9 },
];

export const PALETTE = {
  grass: '#2e6b34',
  grassDark: '#27592d',
  grassLight: '#35803c',
  asphalt: '#3b3f47',
  asphaltEdge: '#2c2f36',
  kerbRed: '#d43d2f',
  kerbWhite: '#f2ede2',
  lineWhite: '#e8e6da',
  sand: '#c9a86a',
  grandstand: '#8a5a3b',
  grandstandRoof: '#b8452f',
  tree: '#1f4d24',
  treeLight: '#2f7a33',
  player: '#ffb703',
  playerAccent: '#1d3557',
  panel: 'rgba(12, 16, 24, 0.82)',
  text: '#f4f1e6',
  muted: '#b9c0c9',
  gold: '#ffd166',
  red: '#e5484d',
  sky: '#10151d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total time is kept between visits (this browser only). */
export const BEST_KEY = 'ember-circuit.best-total-ms';

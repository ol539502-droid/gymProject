import type { Fit, Pose, Pt } from "./anatomy";
import { getExercise } from "./exercises";
import type { MovementPattern } from "./types";

/**
 * The movement library.
 *
 * Each entry is two poses — where the lifter starts, and the far end of the
 * range — plus whatever equipment defines the movement. The renderer morphs
 * between them, so the figure performs the lift rather than standing beside a
 * diagram of it.
 *
 * `start` is always the position the lifter begins in (usually the top or
 * lockout). The animation therefore runs start → end → start, which is
 * eccentric then concentric, and the renderer gives the eccentric more time
 * because that is how the lift is actually performed.
 *
 * Equipment anchored to a joint name tracks the figure: a barbell sits at the
 * wrists and so follows the real bar path, and a cable stays attached to the
 * hand throughout.
 */

export type RigPart =
  | { kind: "ground" }
  | { kind: "bar"; at: JointRef }
  | { kind: "dumbbell"; at: JointRef }
  | { kind: "kettlebell"; at: JointRef }
  | { kind: "cable"; from: JointRef; to: Pt }
  | { kind: "bench"; a: Pt; b: Pt; legs?: boolean }
  | { kind: "pad"; a: Pt; b: Pt }
  | { kind: "pullupBar"; a: Pt; b: Pt }
  | { kind: "platform"; at: JointRef; angle: number }
  | { kind: "roller"; at: JointRef }
  | { kind: "rackBar"; at: JointRef }
  | { kind: "post"; a: Pt; b: Pt };

export type JointRef = "wrist" | "wristFar" | "ankle" | "ankleFar" | "shoulder" | "hip";

export interface Movement {
  start: Pose;
  end: Pose;
  rig: RigPart[];
  fit?: Fit;
  /** Seconds for one full repetition. Heavy lifts are slower. */
  tempo?: number;
  /** Short line under the diagram. */
  cue: string;
  /** Isometric holds legitimately have almost no travel. */
  isometric?: boolean;
}

const GROUND: RigPart = { kind: "ground" };

/* Standing reference points, from lib/anatomy. */
const FOOT: Pt = { x: 52, y: 108.1 };
const HIP_TALL: Pt = { x: 52, y: 59.0 };

/* ------------------------------------------------------------------ */
/* Squat pattern                                                       */
/* ------------------------------------------------------------------ */

const backSquat: Movement = {
  cue: "Sit down and back, drive through mid-foot",
  tempo: 3.4,
  rig: [GROUND, { kind: "rackBar", at: "shoulder" }],
  start: { hip: HIP_TALL, torso: 6, ankle: FOOT, hand: { rel: { x: -8, y: 2 } }, elbow: "down" },
  // Hip finishes level with the knee and roughly 15 units behind the ankle,
  // which puts the bar back over mid-foot — the position the lift is judged on.
  end: { hip: { x: 38, y: 83 }, torso: 36, ankle: FOOT, hand: { rel: { x: -8, y: 2 } }, elbow: "down" },
};

const frontSquat: Movement = {
  cue: "Elbows high, torso upright",
  tempo: 3.4,
  rig: [GROUND, { kind: "bar", at: "wrist" }],
  start: { hip: HIP_TALL, torso: 4, ankle: FOOT, hand: { rel: { x: 9, y: -2 } }, elbow: "up" },
  end: { hip: { x: 41, y: 83 }, torso: 20, ankle: FOOT, hand: { rel: { x: 9, y: -2 } }, elbow: "up" },
};

const gobletSquat: Movement = {
  cue: "Weight at the chest keeps you upright",
  tempo: 3.2,
  rig: [GROUND, { kind: "kettlebell", at: "wrist" }],
  start: { hip: HIP_TALL, torso: 8, ankle: FOOT, hand: { rel: { x: 7, y: 8 } } },
  end: { hip: { x: 41, y: 84 }, torso: 22, ankle: FOOT, hand: { rel: { x: 7, y: 8 } } },
};

const legPress: Movement = {
  cue: "Press the platform away, control it back",
  tempo: 3.2,
  fit: { scale: 0.94 },
  rig: [
    { kind: "pad", a: { x: 34, y: 66 }, b: { x: 62, y: 84 } },
    { kind: "platform", at: "ankle", angle: -42 },
  ],
  // Reclined: the torso leans back, and the legs press up and forward.
  start: { hip: { x: 58, y: 78 }, torso: -58, ankle: { x: 96, y: 46 }, hand: { x: 44, y: 84 }, knee: "back" },
  end: { hip: { x: 58, y: 78 }, torso: -58, ankle: { x: 82, y: 62 }, hand: { x: 44, y: 84 }, knee: "back" },
};

const hackSquat: Movement = {
  cue: "Back flat on the pad, knees track the toes",
  tempo: 3.2,
  rig: [GROUND, { kind: "pad", a: { x: 30, y: 40 }, b: { x: 46, y: 90 } }],
  start: { hip: { x: 48, y: 60 }, torso: -10, ankle: { x: 60, y: 108 }, hand: { rel: { x: -6, y: 10 } } },
  end: { hip: { x: 42, y: 84 }, torso: -8, ankle: { x: 60, y: 108 }, hand: { rel: { x: -6, y: 10 } } },
};

/* ------------------------------------------------------------------ */
/* Lunge pattern                                                       */
/* ------------------------------------------------------------------ */

const splitSquat: Movement = {
  cue: "Drop straight down, drive through the front heel",
  tempo: 3.2,
  rig: [GROUND, { kind: "bench", a: { x: 24, y: 92 }, b: { x: 44, y: 92 }, legs: true }, { kind: "dumbbell", at: "wrist" }],
  start: {
    hip: { x: 52, y: 62 },
    torso: 8,
    ankle: { x: 66, y: 108 },
    ankleFar: { x: 34, y: 90 },
    hand: { rel: { x: 0, y: 33 } },
  },
  end: {
    hip: { x: 52, y: 82 },
    torso: 12,
    ankle: { x: 66, y: 108 },
    ankleFar: { x: 34, y: 90 },
    hand: { rel: { x: 0, y: 33 } },
  },
};

const lunge: Movement = {
  cue: "Both knees to about ninety degrees",
  tempo: 3.0,
  rig: [GROUND, { kind: "dumbbell", at: "wrist" }],
  start: {
    hip: { x: 52, y: 62 },
    torso: 6,
    ankle: { x: 70, y: 108 },
    ankleFar: { x: 34, y: 108 },
    hand: { rel: { x: 0, y: 33 } },
  },
  end: {
    hip: { x: 52, y: 82 },
    torso: 8,
    ankle: { x: 70, y: 108 },
    ankleFar: { x: 32, y: 104 },
    hand: { rel: { x: 0, y: 33 } },
  },
};

/* ------------------------------------------------------------------ */
/* Hinge pattern                                                       */
/* ------------------------------------------------------------------ */

const deadlift: Movement = {
  cue: "Bar stays against the legs, hips and chest rise together",
  tempo: 3.6,
  rig: [GROUND, { kind: "bar", at: "wrist" }],
  // Lockout is the start; the bar travels in a near-vertical line over mid-foot.
  start: { hip: HIP_TALL, torso: 4, ankle: FOOT, hand: { x: 55, y: 63 } },
  end: { hip: { x: 40, y: 80 }, torso: 52, ankle: FOOT, hand: { x: 56, y: 92 } },
};

const rdl: Movement = {
  cue: "Push the hips back, knees stay softly bent",
  tempo: 3.4,
  rig: [GROUND, { kind: "bar", at: "wrist" }],
  start: { hip: HIP_TALL, torso: 4, ankle: FOOT, hand: { x: 55, y: 63 } },
  // The knee angle barely changes — the range comes from the hips.
  end: { hip: { x: 46, y: 64 }, torso: 64, ankle: FOOT, hand: { x: 58, y: 86 } },
};

const kbSwing: Movement = {
  cue: "Snap the hips, the bell floats",
  tempo: 2.2,
  rig: [GROUND, { kind: "kettlebell", at: "wrist" }],
  start: { hip: { x: 44, y: 66 }, torso: 54, ankle: FOOT, hand: { x: 70, y: 84 } },
  end: { hip: HIP_TALL, torso: 0, ankle: FOOT, hand: { x: 76, y: 44 } },
};

const hipThrust: Movement = {
  cue: "Finish with the glutes, ribs down",
  tempo: 2.8,
  rig: [
    GROUND,
    { kind: "bench", a: { x: 14, y: 80 }, b: { x: 42, y: 80 }, legs: true },
    { kind: "bar", at: "hip" },
  ],
  start: { hip: { x: 58, y: 92 }, torso: -70, ankle: { x: 82, y: 108 }, hand: { rel: { x: 6, y: 12 } } },
  end: { hip: { x: 58, y: 74 }, torso: -80, ankle: { x: 82, y: 108 }, hand: { rel: { x: 6, y: 12 } } },
};

const gluteBridge: Movement = {
  cue: "Drive through the heels, squeeze at the top",
  tempo: 2.6,
  rig: [GROUND],
  start: { hip: { x: 56, y: 100 }, torso: -86, ankle: { x: 80, y: 108 }, hand: { rel: { x: 8, y: 16 } } },
  end: { hip: { x: 56, y: 86 }, torso: -80, ankle: { x: 80, y: 108 }, hand: { rel: { x: 8, y: 16 } } },
};

/* ------------------------------------------------------------------ */
/* Horizontal push                                                     */
/* ------------------------------------------------------------------ */

const benchPress: Movement = {
  cue: "Lower to the chest, press up and slightly back",
  tempo: 3.2,
  fit: { scale: 0.92 },
  rig: [
    GROUND,
    { kind: "bench", a: { x: 24, y: 84 }, b: { x: 78, y: 84 }, legs: true },
    { kind: "bar", at: "wrist" },
  ],
  // Supine: torso -90 lays the body flat with the head to the left.
  start: { hip: { x: 66, y: 80 }, torso: -90, ankle: { x: 88, y: 108 }, hand: { x: 37, y: 48 } },
  end: { hip: { x: 66, y: 80 }, torso: -90, ankle: { x: 88, y: 108 }, hand: { x: 41, y: 70 } },
};

const inclinePress: Movement = {
  cue: "Around thirty degrees — steeper becomes a shoulder press",
  tempo: 3.2,
  fit: { scale: 0.92 },
  rig: [
    GROUND,
    { kind: "bench", a: { x: 30, y: 92 }, b: { x: 76, y: 66 }, legs: true },
    { kind: "dumbbell", at: "wrist" },
  ],
  start: { hip: { x: 64, y: 84 }, torso: -62, ankle: { x: 86, y: 108 }, hand: { x: 36, y: 44 } },
  end: { hip: { x: 64, y: 84 }, torso: -62, ankle: { x: 86, y: 108 }, hand: { x: 44, y: 66 } },
};

const seatedPress: Movement = {
  cue: "Back flat on the pad, press straight forward",
  tempo: 3.0,
  rig: [
    GROUND,
    { kind: "bench", a: { x: 30, y: 84 }, b: { x: 58, y: 84 }, legs: true },
    { kind: "pad", a: { x: 30, y: 84 }, b: { x: 30, y: 52 } },
  ],
  start: { hip: { x: 44, y: 84 }, torso: 0, ankle: { x: 66, y: 108 }, hand: { x: 76, y: 58 } },
  end: { hip: { x: 44, y: 84 }, torso: 0, ankle: { x: 66, y: 108 }, hand: { x: 54, y: 60 } },
};

const pushUp: Movement = {
  cue: "One straight line from head to heels",
  tempo: 2.8,
  fit: { scale: 0.8, dy: 4 },
  rig: [GROUND],
  start: { hip: { x: 56, y: 80 }, torso: -68, ankle: { x: 103, y: 100 }, hand: { x: 34, y: 108 } },
  end: { hip: { x: 61, y: 93 }, torso: -80, ankle: { x: 103, y: 100 }, hand: { x: 34, y: 108 } },
};

const cableFly: Movement = {
  cue: "Fixed elbow angle — hug, do not press",
  tempo: 3.0,
  rig: [
    GROUND,
    { kind: "post", a: { x: 96, y: 20 }, b: { x: 96, y: 108 } },
    { kind: "cable", from: "wrist", to: { x: 96, y: 40 } },
  ],
  start: { hip: HIP_TALL, torso: 10, ankle: FOOT, hand: { x: 84, y: 44 }, elbow: "down" },
  end: { hip: HIP_TALL, torso: 10, ankle: FOOT, hand: { x: 60, y: 44 }, elbow: "down" },
};

const dip: Movement = {
  cue: "Lean forward to load the chest",
  tempo: 3.0,
  fit: { scale: 0.9 },
  rig: [{ kind: "post", a: { x: 40, y: 66 }, b: { x: 40, y: 112 } }, { kind: "pad", a: { x: 30, y: 66 }, b: { x: 58, y: 66 } }],
  start: { hip: { x: 40, y: 62 }, torso: 12, ankle: { x: 30, y: 92 }, hand: { x: 44, y: 66 }, knee: "back" },
  end: { hip: { x: 39, y: 80 }, torso: 14, ankle: { x: 28, y: 108 }, hand: { x: 44, y: 66 }, knee: "back" },
};

/* ------------------------------------------------------------------ */
/* Vertical push                                                       */
/* ------------------------------------------------------------------ */

const overheadPress: Movement = {
  cue: "Squeeze the glutes so you press, not lean",
  tempo: 3.0,
  fit: { scale: 0.86, dy: 10 },
  rig: [GROUND, { kind: "bar", at: "wrist" }],
  start: { hip: HIP_TALL, torso: 2, ankle: FOOT, hand: { x: 57, y: 34 } },
  end: { hip: HIP_TALL, torso: -2, ankle: FOOT, hand: { x: 54, y: -3 } },
};

const seatedOverheadPress: Movement = {
  cue: "Ribs down, press to a full lockout",
  tempo: 3.0,
  fit: { scale: 0.86, dy: 8 },
  rig: [
    GROUND,
    { kind: "bench", a: { x: 32, y: 88 }, b: { x: 58, y: 88 }, legs: true },
    { kind: "pad", a: { x: 32, y: 88 }, b: { x: 32, y: 50 } },
    { kind: "dumbbell", at: "wrist" },
  ],
  start: { hip: { x: 46, y: 88 }, torso: -4, ankle: { x: 68, y: 108 }, hand: { x: 52, y: 62 } },
  end: { hip: { x: 46, y: 88 }, torso: -4, ankle: { x: 68, y: 108 }, hand: { x: 48, y: 26 } },
};

/* ------------------------------------------------------------------ */
/* Vertical pull                                                       */
/* ------------------------------------------------------------------ */

const pullUp: Movement = {
  cue: "Pull the elbows down to the ribs",
  tempo: 3.0,
  fit: { scale: 0.82, dy: -4 },
  rig: [{ kind: "pullupBar", a: { x: 22, y: 20 }, b: { x: 82, y: 20 } }],
  start: { hip: { x: 52, y: 84 }, torso: 2, ankle: { x: 44, y: 124 }, hand: { x: 52, y: 22 }, knee: "back" },
  end: { hip: { x: 52, y: 62 }, torso: 2, ankle: { x: 44, y: 102 }, hand: { x: 52, y: 22 }, knee: "back" },
};

const latPulldown: Movement = {
  cue: "Lead with the elbows, small backward lean",
  tempo: 3.0,
  rig: [
    GROUND,
    { kind: "bench", a: { x: 32, y: 88 }, b: { x: 60, y: 88 }, legs: true },
    { kind: "post", a: { x: 52, y: 8 }, b: { x: 84, y: 8 } },
    { kind: "cable", from: "wrist", to: { x: 52, y: 10 } },
    { kind: "bar", at: "wrist" },
  ],
  start: { hip: { x: 46, y: 86 }, torso: -6, ankle: { x: 66, y: 108 }, hand: { x: 48, y: 26 } },
  end: { hip: { x: 46, y: 86 }, torso: -14, ankle: { x: 66, y: 108 }, hand: { x: 52, y: 52 } },
};

const straightArmPulldown: Movement = {
  cue: "Elbows stay fixed — the lats do the work",
  tempo: 2.8,
  rig: [
    GROUND,
    { kind: "post", a: { x: 88, y: 14 }, b: { x: 88, y: 108 } },
    { kind: "cable", from: "wrist", to: { x: 88, y: 18 } },
  ],
  start: { hip: { x: 50, y: 60 }, torso: 14, ankle: FOOT, hand: { x: 78, y: 36 } },
  end: { hip: { x: 50, y: 60 }, torso: 14, ankle: FOOT, hand: { x: 70, y: 70 } },
};

/* ------------------------------------------------------------------ */
/* Horizontal pull                                                     */
/* ------------------------------------------------------------------ */

const bentRow: Movement = {
  cue: "Torso angle stays constant, bar to the lower ribs",
  tempo: 3.0,
  rig: [GROUND, { kind: "bar", at: "wrist" }],
  start: { hip: { x: 48, y: 64 }, torso: 58, ankle: FOOT, hand: { x: 74, y: 88 } },
  end: { hip: { x: 48, y: 64 }, torso: 58, ankle: FOOT, hand: { x: 70, y: 62 } },
};

const oneArmRow: Movement = {
  cue: "Row to the hip, do not twist the torso",
  tempo: 3.0,
  rig: [
    GROUND,
    { kind: "bench", a: { x: 72, y: 82 }, b: { x: 104, y: 82 }, legs: true },
    { kind: "dumbbell", at: "wrist" },
  ],
  start: {
    hip: { x: 46, y: 68 },
    torso: 64,
    ankle: { x: 48, y: 108 },
    ankleFar: { x: 30, y: 108 },
    hand: { x: 76, y: 94 },
    handFar: { x: 88, y: 80 },
  },
  end: {
    hip: { x: 46, y: 68 },
    torso: 64,
    ankle: { x: 48, y: 108 },
    ankleFar: { x: 30, y: 108 },
    hand: { x: 72, y: 70 },
    handFar: { x: 88, y: 80 },
  },
};

const seatedRow: Movement = {
  cue: "Chest up — elbows back, not torso rocking",
  tempo: 3.0,
  rig: [
    GROUND,
    { kind: "bench", a: { x: 28, y: 92 }, b: { x: 60, y: 92 } },
    { kind: "platform", at: "ankle", angle: 0 },
    { kind: "cable", from: "wrist", to: { x: 96, y: 64 } },
    { kind: "post", a: { x: 96, y: 56 }, b: { x: 96, y: 108 } },
  ],
  start: { hip: { x: 40, y: 88 }, torso: 10, ankle: { x: 76, y: 100 }, hand: { x: 78, y: 66 } },
  end: { hip: { x: 40, y: 88 }, torso: -8, ankle: { x: 76, y: 100 }, hand: { x: 54, y: 64 } },
};

const facePull: Movement = {
  cue: "Finish with the hands beside the ears",
  tempo: 2.6,
  rig: [
    GROUND,
    { kind: "post", a: { x: 92, y: 24 }, b: { x: 92, y: 108 } },
    { kind: "cable", from: "wrist", to: { x: 92, y: 30 } },
  ],
  start: { hip: HIP_TALL, torso: 4, ankle: FOOT, hand: { x: 82, y: 34 }, elbow: "up" },
  end: { hip: HIP_TALL, torso: 2, ankle: FOOT, hand: { x: 60, y: 26 }, elbow: "up" },
};

const uprightRow: Movement = {
  cue: "Lead with the elbows, stop at chest height",
  tempo: 2.6,
  rig: [GROUND, { kind: "bar", at: "wrist" }],
  start: { hip: HIP_TALL, torso: 3, ankle: FOOT, hand: { x: 56, y: 64 } },
  end: { hip: HIP_TALL, torso: 3, ankle: FOOT, hand: { x: 58, y: 40 }, elbow: "up" },
};

/* ------------------------------------------------------------------ */
/* Curl / extension / raise                                            */
/* ------------------------------------------------------------------ */

const standingCurl: Movement = {
  cue: "Elbows pinned — if they travel, the delts are helping",
  tempo: 2.8,
  rig: [GROUND, { kind: "bar", at: "wrist" }],
  start: { hip: HIP_TALL, torso: 2, ankle: FOOT, hand: { x: 53, y: 63 } },
  end: { hip: HIP_TALL, torso: 2, ankle: FOOT, hand: { x: 68, y: 40 } },
};

const preacherCurl: Movement = {
  cue: "The pad removes the cheat — use less weight",
  tempo: 3.0,
  rig: [
    GROUND,
    { kind: "bench", a: { x: 30, y: 96 }, b: { x: 56, y: 96 }, legs: true },
    { kind: "pad", a: { x: 62, y: 60 }, b: { x: 86, y: 82 } },
    { kind: "bar", at: "wrist" },
  ],
  start: { hip: { x: 46, y: 82 }, torso: 18, ankle: { x: 64, y: 108 }, hand: { x: 80, y: 78 } },
  end: { hip: { x: 46, y: 82 }, torso: 18, ankle: { x: 64, y: 108 }, hand: { x: 68, y: 50 } },
};

const pushdown: Movement = {
  cue: "Only the forearms move",
  tempo: 2.6,
  rig: [
    GROUND,
    { kind: "post", a: { x: 60, y: 12 }, b: { x: 88, y: 12 } },
    { kind: "cable", from: "wrist", to: { x: 62, y: 14 } },
  ],
  start: { hip: HIP_TALL, torso: 6, ankle: FOOT, hand: { x: 62, y: 48 }, elbow: "down" },
  end: { hip: HIP_TALL, torso: 6, ankle: FOOT, hand: { x: 59, y: 64 }, elbow: "down" },
};

const overheadExtension: Movement = {
  cue: "Stretches the long head, which pressing misses",
  tempo: 2.8,
  fit: { scale: 0.88, dy: 8 },
  rig: [GROUND, { kind: "dumbbell", at: "wrist" }],
  start: { hip: HIP_TALL, torso: 2, ankle: FOOT, hand: { x: 56, y: -2 }, elbow: "up" },
  end: { hip: HIP_TALL, torso: 2, ankle: FOOT, hand: { x: 38, y: 32 }, elbow: "up" },
};

const skullCrusher: Movement = {
  cue: "Angle the arms back to keep tension at the top",
  tempo: 2.8,
  fit: { scale: 0.92 },
  rig: [
    GROUND,
    { kind: "bench", a: { x: 24, y: 84 }, b: { x: 78, y: 84 }, legs: true },
    { kind: "bar", at: "wrist" },
  ],
  start: { hip: { x: 66, y: 80 }, torso: -90, ankle: { x: 88, y: 108 }, hand: { x: 36, y: 48 }, elbow: "up" },
  end: { hip: { x: 66, y: 80 }, torso: -90, ankle: { x: 88, y: 108 }, hand: { x: 24, y: 58 }, elbow: "up" },
};

const benchDip: Movement = {
  cue: "Stay close to the bench to protect the shoulder",
  tempo: 2.6,
  rig: [GROUND, { kind: "bench", a: { x: 22, y: 76 }, b: { x: 46, y: 76 }, legs: true }],
  start: { hip: { x: 52, y: 76 }, torso: -8, ankle: { x: 92, y: 104 }, hand: { x: 40, y: 76 }, elbow: "up" },
  end: { hip: { x: 52, y: 90 }, torso: -8, ankle: { x: 92, y: 104 }, hand: { x: 40, y: 76 } },
};

const lateralRaise: Movement = {
  cue: "Lead with the elbows, stop at shoulder height",
  tempo: 2.6,
  rig: [GROUND, { kind: "dumbbell", at: "wrist" }],
  // A true lateral raise cannot be shown from a pure side view, so the far arm
  // mirrors the near one — that reads as "arms out to the sides" rather than a
  // front raise, which is what a single forward arm would look like.
  start: { hip: HIP_TALL, torso: 2, ankle: FOOT, hand: { x: 50, y: 62 }, handFar: { x: 54, y: 62 } },
  end: { hip: HIP_TALL, torso: 2, ankle: FOOT, hand: { x: 82, y: 34 }, handFar: { x: 24, y: 34 } },
};

const rearDeltFly: Movement = {
  cue: "Sweep out, do not row",
  tempo: 2.6,
  rig: [GROUND, { kind: "dumbbell", at: "wrist" }],
  start: { hip: { x: 48, y: 64 }, torso: 56, ankle: FOOT, hand: { x: 76, y: 82 }, handFar: { x: 72, y: 84 } },
  end: { hip: { x: 48, y: 64 }, torso: 56, ankle: FOOT, hand: { x: 48, y: 52 }, handFar: { x: 96, y: 62 } },
};

const calfRaise: Movement = {
  cue: "Full stretch at the bottom, pause at the top",
  tempo: 2.4,
  rig: [GROUND, { kind: "platform", at: "ankle", angle: 0 }],
  start: { hip: HIP_TALL, torso: 2, ankle: FOOT, hand: { rel: { x: 0, y: 33 } }, footTilt: 0 },
  end: {
    hip: { x: 52, y: 49 },
    torso: 2,
    ankle: { x: 52, y: 98 },
    hand: { rel: { x: 0, y: 33 } },
    footTilt: -42,
  },
};

const legExtension: Movement = {
  cue: "Squeeze at the top — that is where the work is",
  tempo: 2.6,
  rig: [
    GROUND,
    { kind: "bench", a: { x: 28, y: 90 }, b: { x: 56, y: 90 }, legs: true },
    { kind: "pad", a: { x: 28, y: 90 }, b: { x: 28, y: 58 } },
    { kind: "roller", at: "ankle" },
  ],
  start: { hip: { x: 42, y: 86 }, torso: -6, ankle: { x: 66, y: 108 }, hand: { x: 34, y: 94 } },
  end: { hip: { x: 42, y: 86 }, torso: -6, ankle: { x: 90, y: 86 }, hand: { x: 34, y: 94 } },
};

const legCurl: Movement = {
  cue: "Hips stay pressed into the pad",
  tempo: 2.6,
  fit: { scale: 0.9 },
  rig: [
    GROUND,
    { kind: "bench", a: { x: 20, y: 104 }, b: { x: 92, y: 104 }, legs: true },
    { kind: "roller", at: "ankle" },
  ],
  // Prone: the torso runs to the right, face down. Both ankle targets sit on a
  // circle centred on the knee, so the knee itself stays planted on the bench —
  // only the shin rotates, which is the whole point of the movement.
  start: { hip: { x: 60, y: 98 }, torso: 96, ankle: { x: 11, y: 98 }, hand: { x: 94, y: 108 }, knee: "forward" },
  end: { hip: { x: 60, y: 98 }, torso: 96, ankle: { x: 36, y: 74 }, hand: { x: 94, y: 108 }, knee: "forward" },
};

/* ------------------------------------------------------------------ */
/* Core                                                                */
/* ------------------------------------------------------------------ */

const plank: Movement = {
  cue: "Brace the abs, squeeze the glutes, breathe",
  tempo: 4.0,
  isometric: true,
  fit: { scale: 0.8, dy: 4 },
  rig: [GROUND],
  start: { hip: { x: 58, y: 86 }, torso: -72, ankle: { x: 104, y: 102 }, hand: { x: 36, y: 106 }, elbow: "down" },
  end: { hip: { x: 58, y: 89 }, torso: -74, ankle: { x: 104, y: 102 }, hand: { x: 36, y: 106 }, elbow: "down" },
};

const hangingLegRaise: Movement = {
  cue: "The rep starts when the pelvis tilts up",
  tempo: 3.0,
  fit: { scale: 0.8, dy: -4 },
  rig: [{ kind: "pullupBar", a: { x: 22, y: 20 }, b: { x: 82, y: 20 } }],
  start: { hip: { x: 52, y: 84 }, torso: 0, ankle: { x: 50, y: 126 }, hand: { x: 52, y: 22 } },
  end: { hip: { x: 52, y: 84 }, torso: 6, ankle: { x: 98, y: 84 }, hand: { x: 52, y: 22 } },
};

const cableCrunch: Movement = {
  cue: "Round the spine — this is not a hip hinge",
  tempo: 2.6,
  rig: [
    GROUND,
    { kind: "post", a: { x: 60, y: 12 }, b: { x: 88, y: 12 } },
    { kind: "cable", from: "wrist", to: { x: 62, y: 14 } },
  ],
  start: { hip: { x: 48, y: 86 }, torso: 10, ankle: { x: 28, y: 104 }, hand: { rel: { x: 4, y: -6 } }, knee: "back" },
  end: { hip: { x: 48, y: 86 }, torso: 54, ankle: { x: 28, y: 104 }, hand: { rel: { x: 4, y: -6 } }, knee: "back" },
};

const russianTwist: Movement = {
  cue: "Rotate through the ribcage, not the arms",
  tempo: 2.2,
  rig: [GROUND, { kind: "kettlebell", at: "wrist" }],
  start: { hip: { x: 46, y: 94 }, torso: -34, ankle: { x: 76, y: 98 }, hand: { x: 66, y: 74 } },
  end: { hip: { x: 46, y: 94 }, torso: -34, ankle: { x: 76, y: 98 }, hand: { x: 40, y: 78 } },
};

const abWheel: Movement = {
  cue: "Only roll as far as you can keep a flat back",
  tempo: 3.2,
  fit: { scale: 0.84, dy: 2 },
  rig: [GROUND],
  start: { hip: { x: 52, y: 92 }, torso: -50, ankle: { x: 40, y: 108 }, hand: { x: 74, y: 106 }, knee: "back" },
  end: { hip: { x: 56, y: 100 }, torso: -74, ankle: { x: 40, y: 108 }, hand: { x: 104, y: 106 }, knee: "back" },
};

const deadBug: Movement = {
  cue: "Keep the lower back pressed into the floor",
  tempo: 3.0,
  rig: [GROUND],
  start: {
    hip: { x: 56, y: 100 },
    torso: -92,
    ankle: { x: 74, y: 74 },
    ankleFar: { x: 74, y: 74 },
    hand: { x: 26, y: 74 },
    handFar: { x: 26, y: 74 },
    knee: "back",
  },
  end: {
    hip: { x: 56, y: 100 },
    torso: -92,
    ankle: { x: 96, y: 100 },
    ankleFar: { x: 74, y: 74 },
    hand: { x: 22, y: 96 },
    handFar: { x: 26, y: 74 },
    knee: "back",
  },
};

const mountainClimber: Movement = {
  cue: "Hips stay level as the knees drive",
  tempo: 1.6,
  fit: { scale: 0.8, dy: 4 },
  rig: [GROUND],
  start: {
    hip: { x: 57, y: 84 },
    torso: -70,
    ankle: { x: 103, y: 102 },
    ankleFar: { x: 70, y: 96 },
    hand: { x: 34, y: 108 },
  },
  end: {
    hip: { x: 57, y: 84 },
    torso: -70,
    ankle: { x: 70, y: 96 },
    ankleFar: { x: 103, y: 102 },
    hand: { x: 34, y: 108 },
  },
};

/* ------------------------------------------------------------------ */
/* Cardio                                                              */
/* ------------------------------------------------------------------ */

const run: Movement = {
  cue: "Tall posture, relaxed arms",
  tempo: 1.1,
  rig: [GROUND],
  start: {
    hip: { x: 52, y: 62 },
    torso: 8,
    ankle: { x: 36, y: 104 },
    ankleFar: { x: 70, y: 94 },
    hand: { x: 66, y: 54 },
    handFar: { x: 38, y: 60 },
    kneeFar: "forward",
  },
  end: {
    hip: { x: 52, y: 60 },
    torso: 8,
    ankle: { x: 72, y: 96 },
    ankleFar: { x: 36, y: 102 },
    hand: { x: 40, y: 58 },
    handFar: { x: 66, y: 54 },
  },
};

const walk: Movement = {
  cue: "Hands off the rails keeps it honest",
  tempo: 1.6,
  rig: [GROUND],
  start: {
    hip: { x: 52, y: 61 },
    torso: 10,
    ankle: { x: 40, y: 106 },
    ankleFar: { x: 66, y: 104 },
    hand: { x: 60, y: 58 },
    handFar: { x: 44, y: 62 },
  },
  end: {
    hip: { x: 52, y: 61 },
    torso: 10,
    ankle: { x: 66, y: 104 },
    ankleFar: { x: 40, y: 106 },
    hand: { x: 44, y: 62 },
    handFar: { x: 60, y: 58 },
  },
};

const cycle: Movement = {
  cue: "Seat height so the knee stays softly bent",
  tempo: 1.4,
  rig: [
    GROUND,
    { kind: "bench", a: { x: 30, y: 78 }, b: { x: 50, y: 78 }, legs: true },
    { kind: "post", a: { x: 78, y: 60 }, b: { x: 78, y: 108 } },
  ],
  start: {
    hip: { x: 42, y: 76 },
    torso: 30,
    ankle: { x: 78, y: 88 },
    ankleFar: { x: 70, y: 102 },
    hand: { x: 76, y: 58 },
  },
  end: {
    hip: { x: 42, y: 76 },
    torso: 30,
    ankle: { x: 70, y: 102 },
    ankleFar: { x: 78, y: 88 },
    hand: { x: 76, y: 58 },
  },
};

const rowErg: Movement = {
  cue: "Legs, body, arms — then arms, body, legs",
  tempo: 2.4,
  rig: [
    GROUND,
    { kind: "platform", at: "ankle", angle: -20 },
    { kind: "cable", from: "wrist", to: { x: 100, y: 88 } },
  ],
  start: { hip: { x: 64, y: 88 }, torso: 14, ankle: { x: 92, y: 98 }, hand: { x: 88, y: 76 } },
  end: { hip: { x: 46, y: 86 }, torso: -18, ankle: { x: 92, y: 98 }, hand: { x: 58, y: 74 } },
};

const jumpRope: Movement = {
  cue: "Small hops, turn the rope with the wrists",
  tempo: 0.9,
  rig: [GROUND],
  start: { hip: HIP_TALL, torso: 2, ankle: FOOT, hand: { x: 64, y: 60 }, handFar: { x: 40, y: 60 } },
  end: {
    hip: { x: 52, y: 52 },
    torso: 2,
    ankle: { x: 52, y: 101 },
    hand: { x: 66, y: 57 },
    handFar: { x: 38, y: 57 },
    footTilt: -30,
  },
};

const burpee: Movement = {
  cue: "Pace it — burpees punish anyone who sprints",
  tempo: 2.0,
  fit: { scale: 0.86, dy: 2 },
  rig: [GROUND],
  start: { hip: HIP_TALL, torso: 4, ankle: FOOT, hand: { rel: { x: 0, y: 33 } } },
  end: { hip: { x: 57, y: 88 }, torso: -70, ankle: { x: 100, y: 104 }, hand: { x: 34, y: 108 } },
};

const stairs: Movement = {
  cue: "Full steps, hands off the rails",
  tempo: 1.5,
  rig: [GROUND],
  start: {
    hip: { x: 52, y: 60 },
    torso: 12,
    ankle: { x: 66, y: 92 },
    ankleFar: { x: 44, y: 108 },
    hand: { x: 60, y: 58 },
    handFar: { x: 44, y: 62 },
  },
  end: {
    hip: { x: 52, y: 60 },
    torso: 12,
    ankle: { x: 44, y: 108 },
    ankleFar: { x: 66, y: 92 },
    hand: { x: 44, y: 62 },
    handFar: { x: 60, y: 58 },
  },
};

/* ------------------------------------------------------------------ */
/* Mobility                                                            */
/* ------------------------------------------------------------------ */

const catCow: Movement = {
  cue: "Move with the breath, do not force the range",
  tempo: 3.6,
  fit: { scale: 0.86, dy: 4 },
  rig: [GROUND],
  start: {
    hip: { x: 58, y: 80 },
    torso: 99,
    ankle: { x: 34, y: 106 },
    hand: { x: 94, y: 106 },
    headTilt: -24,
    knee: "back",
  },
  end: {
    hip: { x: 58, y: 92 },
    torso: 80,
    ankle: { x: 34, y: 106 },
    hand: { x: 94, y: 106 },
    headTilt: 26,
    knee: "back",
  },
};

const kneelingLunge: Movement = {
  cue: "Squeeze the back glute — that is what makes it work",
  tempo: 3.4,
  rig: [GROUND],
  start: {
    hip: { x: 46, y: 78 },
    torso: 16,
    ankle: { x: 70, y: 108 },
    ankleFar: { x: 30, y: 100 },
    hand: { rel: { x: 4, y: 30 } },
  },
  end: {
    hip: { x: 61, y: 71 },
    torso: -12,
    ankle: { x: 70, y: 108 },
    ankleFar: { x: 30, y: 100 },
    hand: { rel: { x: 4, y: 30 } },
  },
};

const thoracicRotation: Movement = {
  cue: "Rotate from the upper back, follow the hand with your eyes",
  tempo: 3.2,
  fit: { scale: 0.86, dy: 4 },
  rig: [GROUND],
  start: {
    hip: { x: 58, y: 84 },
    torso: 92,
    ankle: { x: 34, y: 106 },
    hand: { x: 94, y: 106 },
    handFar: { x: 88, y: 92 },
    headTilt: 0,
    knee: "back",
  },
  end: {
    hip: { x: 58, y: 84 },
    torso: 92,
    ankle: { x: 34, y: 106 },
    hand: { x: 94, y: 106 },
    handFar: { x: 84, y: 56 },
    headTilt: -30,
    knee: "back",
    elbowFar: "up",
  },
};

/* ------------------------------------------------------------------ */
/* Wiring                                                              */
/* ------------------------------------------------------------------ */

/** Exercise id → movement. Anything not listed falls back by pattern. */
export const MOVEMENT_BY_EXERCISE: Record<string, Movement> = {
  // Chest
  "bench-press": benchPress,
  "db-bench-press": { ...benchPress, rig: [benchPress.rig[0], benchPress.rig[1], { kind: "dumbbell", at: "wrist" }] },
  "incline-db-press": inclinePress,
  "machine-chest-press": seatedPress,
  "push-up": pushUp,
  "cable-fly": cableFly,
  "pec-deck": { ...seatedPress, cue: "Shoulders stay back against the pad" },
  dip: dip,

  // Back
  deadlift: deadlift,
  "pull-up": pullUp,
  "chin-up": { ...pullUp, cue: "Underhand grip lets the biceps help" },
  "lat-pulldown": latPulldown,
  "barbell-row": bentRow,
  "db-row": oneArmRow,
  "seated-row": seatedRow,
  "t-bar-row": { ...bentRow, cue: "Chest supported takes the lower back out" },
  "face-pull": facePull,
  "straight-arm-pulldown": straightArmPulldown,

  // Legs
  "back-squat": backSquat,
  "front-squat": frontSquat,
  "goblet-squat": gobletSquat,
  "leg-press": legPress,
  "hack-squat": hackSquat,
  "bulgarian-split-squat": splitSquat,
  "walking-lunge": lunge,
  "romanian-deadlift": rdl,
  "leg-curl": legCurl,
  "leg-extension": legExtension,
  "hip-thrust": hipThrust,
  "glute-bridge": gluteBridge,
  "calf-raise": calfRaise,
  "kettlebell-swing": kbSwing,

  // Shoulders
  "overhead-press": overheadPress,
  "db-shoulder-press": seatedOverheadPress,
  "arnold-press": { ...seatedOverheadPress, cue: "Rotate the palms as you press" },
  "lateral-raise": lateralRaise,
  "rear-delt-fly": rearDeltFly,
  "upright-row": uprightRow,

  // Arms
  "barbell-curl": standingCurl,
  "db-curl": { ...standingCurl, rig: [{ kind: "ground" }, { kind: "dumbbell", at: "wrist" }] },
  "hammer-curl": {
    ...standingCurl,
    cue: "Neutral grip loads the brachialis",
    rig: [{ kind: "ground" }, { kind: "dumbbell", at: "wrist" }],
  },
  "preacher-curl": preacherCurl,
  "cable-curl": {
    ...standingCurl,
    cue: "Constant tension all the way down",
    rig: [
      { kind: "ground" },
      { kind: "post", a: { x: 88, y: 84 }, b: { x: 88, y: 108 } },
      { kind: "cable", from: "wrist", to: { x: 88, y: 90 } },
    ],
  },
  "tricep-pushdown": pushdown,
  "overhead-tricep-ext": overheadExtension,
  "skull-crusher": skullCrusher,
  "close-grip-bench": { ...benchPress, cue: "Shoulder-width grip, elbows tucked" },
  "bench-dip": benchDip,

  // Core
  plank: plank,
  "hanging-leg-raise": hangingLegRaise,
  "cable-crunch": cableCrunch,
  "russian-twist": russianTwist,
  "ab-wheel": abWheel,
  "dead-bug": deadBug,
  "mountain-climber": mountainClimber,

  // Cardio
  "treadmill-run": run,
  "incline-walk": walk,
  cycling: cycle,
  "rowing-machine": rowErg,
  "jump-rope": jumpRope,
  burpee: burpee,
  "stair-climber": stairs,

  // Mobility
  "cat-cow": catCow,
  "hip-flexor-stretch": kneelingLunge,
  "thoracic-rotation": thoracicRotation,
};

/** Fallback when an exercise has no bespoke movement of its own. */
const BY_PATTERN: Record<MovementPattern, Movement> = {
  squat: backSquat,
  hinge: rdl,
  lunge: lunge,
  horizontal_push: pushUp,
  vertical_push: overheadPress,
  horizontal_pull: bentRow,
  vertical_pull: latPulldown,
  curl: standingCurl,
  extension: pushdown,
  raise: lateralRaise,
  carry: walk,
  core: plank,
  cardio: run,
};

export function movementFor(exerciseId: string | undefined, pattern: MovementPattern): Movement {
  if (exerciseId && MOVEMENT_BY_EXERCISE[exerciseId]) return MOVEMENT_BY_EXERCISE[exerciseId];
  if (exerciseId) {
    const ex = getExercise(exerciseId);
    if (ex) return BY_PATTERN[ex.pattern];
  }
  return BY_PATTERN[pattern];
}

/** Used by the verification harness. */
export const ALL_MOVEMENTS = MOVEMENT_BY_EXERCISE;

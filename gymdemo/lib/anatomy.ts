/**
 * A skeleton for the exercise diagrams.
 *
 * The previous figures were hand-drawn paths: limb lengths drifted between
 * poses, joints did not articulate, and the body never actually moved. This
 * replaces them with a real linkage.
 *
 * Segment lengths are the Drillis & Contini anthropometric ratios, expressed
 * as a fraction of standing height. Because every pose is solved from these
 * same lengths, bones can never stretch — a limb that cannot reach its target
 * straightens instead, which is exactly what a real limb does.
 *
 * Poses are authored as *positions* (where the hip is, where the foot is
 * planted, where the hands are) rather than as joint angles. That is both far
 * easier to get right and closer to how a lift is actually described: a squat
 * is "hips down and back with the feet planted", not "78 degrees of hip
 * flexion".  The knee and elbow are then solved by two-link inverse
 * kinematics.
 */

export interface Pt {
  x: number;
  y: number;
}

/** Standing height in diagram units. The viewBox is 120 wide. */
export const H = 100;

/** Drillis & Contini segment lengths, x H. */
export const SEG = {
  tibia: 0.246 * H, // knee → ankle
  femur: 0.245 * H, // hip → knee
  torso: 0.288 * H, // hip → shoulder (0.818 − 0.530)
  neck: 0.118 * H, // shoulder → head centre
  humerus: 0.186 * H, // shoulder → elbow
  forearm: 0.146 * H, // elbow → wrist
  foot: 0.152 * H, // ankle → toe
  headR: 0.065 * H,
} as const;

/** Floor line, and the ankle height above it when standing. */
export const GROUND = 112;
export const ANKLE_Y = GROUND - 0.039 * H;

/** Neutral standing reference, used as the default for anything unspecified. */
export const STAND = {
  ankle: { x: 52, y: ANKLE_Y },
  hip: { x: 52, y: ANKLE_Y - SEG.tibia - SEG.femur },
  shoulder: { x: 52, y: ANKLE_Y - SEG.tibia - SEG.femur - SEG.torso },
} as const;

const rad = (deg: number) => (deg * Math.PI) / 180;
const dist = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);

/**
 * Two-link inverse kinematics.
 *
 * Returns the middle joint (knee or elbow) for a chain from `a` to `b`.
 * `bend` picks which of the two mirror solutions to use: -1 puts the joint on
 * the clockwise side, +1 on the other. When the target is out of reach the
 * distance is clamped, which straightens the limb rather than detaching it.
 */
export function ik(a: Pt, b: Pt, l1: number, l2: number, bend: 1 | -1): Pt {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 0.001;

  const base = Math.atan2(dy, dx);
  const cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const angle = base + bend * Math.acos(Math.max(-1, Math.min(1, cosA)));

  return { x: a.x + l1 * Math.cos(angle), y: a.y + l1 * Math.sin(angle) };
}

/**
 * Pull a target back to where the limb can actually reach it.
 *
 * Authoring a pose means naming where the hand or foot should be, and it is
 * easy to name somewhere slightly too far away. Clamping the *distance* alone
 * is not enough — the end joint would still be drawn at the unreachable point
 * and the bone would visibly stretch. Clamping the target instead makes the
 * limb straighten and stop short, which is what a real limb does.
 */
export function clampReach(origin: Pt, target: Pt, l1: number, l2: number): Pt {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const d = Math.hypot(dx, dy) || 0.001;

  const max = l1 + l2 - 0.02;
  const min = Math.abs(l1 - l2) + 0.02;
  if (d <= max && d >= min) return target;

  const k = (d > max ? max : min) / d;
  return { x: origin.x + dx * k, y: origin.y + dy * k };
}

/** A hand or foot target, either absolute or fixed relative to the shoulder. */
export type Target = Pt | { rel: Pt };

function resolve(t: Target, shoulder: Pt): Pt {
  return "rel" in t ? { x: shoulder.x + t.rel.x, y: shoulder.y + t.rel.y } : t;
}

export interface Pose {
  hip: Pt;
  /** Torso lean from vertical in degrees. Positive leans forward (to the right). */
  torso: number;
  /** Near-side ankle. */
  ankle: Pt;
  /** Far-side ankle. Defaults to the near one, drawn faintly for depth. */
  ankleFar?: Pt;
  /** Near-side wrist. */
  hand: Target;
  handFar?: Target;
  /** Head tilt relative to the torso, degrees. */
  headTilt?: number;
  /** Knee bend direction. Forward is anatomically normal. */
  knee?: "forward" | "back";
  kneeFar?: "forward" | "back";
  /** Elbow bend direction. */
  elbow?: "down" | "up";
  elbowFar?: "down" | "up";
  /** Ankle angle override, degrees from the shin's perpendicular. */
  footTilt?: number;
}

export interface Joints {
  hip: Pt;
  shoulder: Pt;
  head: Pt;
  knee: Pt;
  ankle: Pt;
  toe: Pt;
  kneeFar: Pt;
  ankleFar: Pt;
  toeFar: Pt;
  elbow: Pt;
  wrist: Pt;
  elbowFar: Pt;
  wristFar: Pt;
}

/** Uniform scale + offset, so horizontal poses still fit the square viewBox. */
export interface Fit {
  scale?: number;
  dx?: number;
  dy?: number;
}

/**
 * Turn a pose into concrete joint coordinates.
 *
 * Everything downstream — the drawn paths, the barbell that tracks the hands,
 * the cable that follows the wrist — reads from this one result.
 */
export function solve(pose: Pose, fit: Fit = {}): Joints {
  const { hip, torso } = pose;

  const shoulder: Pt = {
    x: hip.x + SEG.torso * Math.sin(rad(torso)),
    y: hip.y - SEG.torso * Math.cos(rad(torso)),
  };

  const headAngle = torso + (pose.headTilt ?? 0);
  const head: Pt = {
    x: shoulder.x + SEG.neck * Math.sin(rad(headAngle)),
    y: shoulder.y - SEG.neck * Math.cos(rad(headAngle)),
  };

  const kneeBend = (pose.knee ?? "forward") === "forward" ? -1 : 1;
  const kneeFarBend = (pose.kneeFar ?? pose.knee ?? "forward") === "forward" ? -1 : 1;
  const elbowBend = (pose.elbow ?? "down") === "down" ? -1 : 1;
  const elbowFarBend = (pose.elbowFar ?? pose.elbow ?? "down") === "down" ? -1 : 1;

  // Targets are pulled into reach first, so no bone can ever be drawn stretched.
  const ankle = clampReach(hip, pose.ankle, SEG.femur, SEG.tibia);
  const ankleFar = clampReach(hip, pose.ankleFar ?? pose.ankle, SEG.femur, SEG.tibia);
  const knee = ik(hip, ankle, SEG.femur, SEG.tibia, kneeBend);
  const kneeFar = ik(hip, ankleFar, SEG.femur, SEG.tibia, kneeFarBend);

  const wrist = clampReach(shoulder, resolve(pose.hand, shoulder), SEG.humerus, SEG.forearm);
  const wristFar = clampReach(
    shoulder,
    resolve(pose.handFar ?? pose.hand, shoulder),
    SEG.humerus,
    SEG.forearm,
  );
  const elbow = ik(shoulder, wrist, SEG.humerus, SEG.forearm, elbowBend);
  const elbowFar = ik(shoulder, wristFar, SEG.humerus, SEG.forearm, elbowFarBend);

  /**
   * The foot sits perpendicular to the shin, pointing forward — the figure
   * always faces right, so the toe must end up at a greater x than the ankle.
   * Taking the other perpendicular puts the feet on backwards.
   */
  const toeOf = (k: Pt, a: Pt): Pt => {
    const vx = a.x - k.x;
    const vy = a.y - k.y;
    const len = Math.hypot(vx, vy) || 1;
    const t = rad(pose.footTilt ?? 0);
    const px = vy / len;
    const py = -vx / len;
    const cx = px * Math.cos(t) - py * Math.sin(t);
    const cy = px * Math.sin(t) + py * Math.cos(t);
    return { x: a.x + SEG.foot * cx, y: a.y + SEG.foot * cy };
  };

  const raw: Joints = {
    hip,
    shoulder,
    head,
    knee,
    ankle,
    toe: toeOf(knee, ankle),
    kneeFar,
    ankleFar,
    toeFar: toeOf(kneeFar, ankleFar),
    elbow,
    wrist,
    elbowFar,
    wristFar,
  };

  const s = fit.scale ?? 1;
  if (s === 1 && !fit.dx && !fit.dy) return raw;

  // Scale about the viewBox centre so the figure stays framed.
  const cx = 60;
  const cy = 60;
  const map = (p: Pt): Pt => ({
    x: cx + (p.x - cx) * s + (fit.dx ?? 0),
    y: cy + (p.y - cy) * s + (fit.dy ?? 0),
  });

  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, map(v)])) as unknown as Joints;
}

/** Head radius after a fit is applied. */
export const headRadius = (fit: Fit = {}) => SEG.headR * (fit.scale ?? 1);

/** Ground line y after a fit is applied. */
export function groundY(fit: Fit = {}): number {
  const s = fit.scale ?? 1;
  return 60 + (GROUND - 60) * s + (fit.dy ?? 0);
}

/** Verify a solved pose kept every bone at its true length. Used by tests. */
export function boneErrors(j: Joints, fit: Fit = {}): string[] {
  const s = fit.scale ?? 1;
  const check = (name: string, a: Pt, b: Pt, expected: number) => {
    const actual = dist(a, b);
    const want = expected * s;
    return Math.abs(actual - want) > 0.6 ? `${name} ${actual.toFixed(1)} vs ${want.toFixed(1)}` : null;
  };
  return [
    check("femur", j.hip, j.knee, SEG.femur),
    check("tibia", j.knee, j.ankle, SEG.tibia),
    check("torso", j.hip, j.shoulder, SEG.torso),
    check("humerus", j.shoulder, j.elbow, SEG.humerus),
    check("forearm", j.elbow, j.wrist, SEG.forearm),
  ].filter((x): x is string => x !== null);
}

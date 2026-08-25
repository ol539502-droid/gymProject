"use client";

import { useId } from "react";
import { headRadius, groundY, solve, type Fit, type Joints, type Pt } from "@/lib/anatomy";
import { movementFor, type JointRef, type RigPart } from "@/lib/movements";
import type { MovementPattern } from "@/lib/types";
import { cn } from "@/lib/cn";
import { useReducedMotion } from "./motion";

/**
 * Exercise movement diagram.
 *
 * The figure is a solved skeleton (see `lib/anatomy.ts`) drawn in two poses —
 * the start of the lift and the far end of its range — and morphed between
 * them. Bones cannot stretch, joints articulate properly, and equipment
 * anchored to a hand or foot follows it, so a barbell traces the real bar path.
 *
 * Morphing is done with SMIL rather than JavaScript: it costs nothing per
 * frame, which matters because the exercise library renders dozens of these at
 * once. The library passes `animated={false}` regardless, so only the detail
 * and workout views actually move.
 *
 * Timing is deliberately uneven — 55% of the cycle is spent on the eccentric,
 * because that is how the lift is performed.
 */

const KEY_TIMES = "0;0.55;1";
const SPLINES = "0.4 0 0.2 1;0.4 0 0.2 1";

const fmt = (n: number) => (Math.round(n * 10) / 10).toString();
const poly = (...pts: Pt[]) => pts.map((p, i) => `${i ? "L" : "M"}${fmt(p.x)},${fmt(p.y)}`).join(" ");

/** One morphing attribute. Renders nothing when the figure is static. */
function Morph({
  attr,
  from,
  to,
  dur,
  animate,
}: {
  attr: string;
  from: string | number;
  to: string | number;
  dur: number;
  animate: boolean;
}) {
  if (!animate || from === to) return null;
  return (
    <animate
      attributeName={attr}
      values={`${from};${to};${from}`}
      keyTimes={KEY_TIMES}
      dur={`${dur}s`}
      calcMode="spline"
      keySplines={SPLINES}
      repeatCount="indefinite"
    />
  );
}

function jointAt(j: Joints, ref: JointRef): Pt {
  return j[ref];
}

/* ------------------------------------------------------------------ */
/* Equipment                                                           */
/* ------------------------------------------------------------------ */

function Rig({
  part,
  a,
  b,
  dur,
  animate,
  fit,
}: {
  part: RigPart;
  a: Joints;
  b: Joints;
  dur: number;
  animate: boolean;
  fit: Fit;
}) {
  const s = fit.scale ?? 1;
  const line = "var(--line-strong)";
  const metal = "var(--faint)";

  switch (part.kind) {
    case "ground":
      return (
        <line
          x1={2}
          x2={118}
          y1={groundY(fit)}
          y2={groundY(fit)}
          stroke={line}
          strokeWidth={2}
          strokeLinecap="round"
        />
      );

    case "bench":
    case "pad":
    case "post":
    case "pullupBar": {
      const map = (p: Pt) => ({
        x: 60 + (p.x - 60) * s + (fit.dx ?? 0),
        y: 60 + (p.y - 60) * s + (fit.dy ?? 0),
      });
      const p1 = map(part.a);
      const p2 = map(part.b);
      const width = part.kind === "bench" ? 5 : part.kind === "pullupBar" ? 4 : 3.5;
      return (
        <>
          <line
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            stroke={part.kind === "pullupBar" ? metal : line}
            strokeWidth={width}
            strokeLinecap="round"
          />
          {part.kind === "bench" && part.legs && (
            <>
              <line x1={p1.x + 4} y1={p1.y} x2={p1.x + 4} y2={groundY(fit)} stroke={line} strokeWidth={2.5} />
              <line x1={p2.x - 4} y1={p2.y} x2={p2.x - 4} y2={groundY(fit)} stroke={line} strokeWidth={2.5} />
            </>
          )}
        </>
      );
    }

    case "bar":
    case "rackBar": {
      const pa = jointAt(a, part.at);
      const pb = jointAt(b, part.at);
      const r = 6 * s;
      return (
        <g>
          <circle cx={pa.x} cy={pa.y} r={r} fill="none" stroke={metal} strokeWidth={2.5}>
            <Morph attr="cx" from={fmt(pa.x)} to={fmt(pb.x)} dur={dur} animate={animate} />
            <Morph attr="cy" from={fmt(pa.y)} to={fmt(pb.y)} dur={dur} animate={animate} />
          </circle>
          <line
            x1={pa.x - r - 3}
            y1={pa.y}
            x2={pa.x + r + 3}
            y2={pa.y}
            stroke={metal}
            strokeWidth={2}
            strokeLinecap="round"
          >
            <Morph attr="x1" from={fmt(pa.x - r - 3)} to={fmt(pb.x - r - 3)} dur={dur} animate={animate} />
            <Morph attr="x2" from={fmt(pa.x + r + 3)} to={fmt(pb.x + r + 3)} dur={dur} animate={animate} />
            <Morph attr="y1" from={fmt(pa.y)} to={fmt(pb.y)} dur={dur} animate={animate} />
            <Morph attr="y2" from={fmt(pa.y)} to={fmt(pb.y)} dur={dur} animate={animate} />
          </line>
        </g>
      );
    }

    case "dumbbell": {
      const pa = jointAt(a, part.at);
      const pb = jointAt(b, part.at);
      const w = 9 * s;
      return (
        <line
          x1={pa.x - w / 2}
          y1={pa.y}
          x2={pa.x + w / 2}
          y2={pa.y}
          stroke={metal}
          strokeWidth={6 * s}
          strokeLinecap="round"
        >
          <Morph attr="x1" from={fmt(pa.x - w / 2)} to={fmt(pb.x - w / 2)} dur={dur} animate={animate} />
          <Morph attr="x2" from={fmt(pa.x + w / 2)} to={fmt(pb.x + w / 2)} dur={dur} animate={animate} />
          <Morph attr="y1" from={fmt(pa.y)} to={fmt(pb.y)} dur={dur} animate={animate} />
          <Morph attr="y2" from={fmt(pa.y)} to={fmt(pb.y)} dur={dur} animate={animate} />
        </line>
      );
    }

    case "kettlebell": {
      const pa = jointAt(a, part.at);
      const pb = jointAt(b, part.at);
      const r = 5.5 * s;
      return (
        <circle cx={pa.x} cy={pa.y + r} r={r} fill="none" stroke={metal} strokeWidth={2.5}>
          <Morph attr="cx" from={fmt(pa.x)} to={fmt(pb.x)} dur={dur} animate={animate} />
          <Morph attr="cy" from={fmt(pa.y + r)} to={fmt(pb.y + r)} dur={dur} animate={animate} />
        </circle>
      );
    }

    case "cable": {
      const pa = jointAt(a, part.from);
      const pb = jointAt(b, part.from);
      const to = {
        x: 60 + (part.to.x - 60) * s + (fit.dx ?? 0),
        y: 60 + (part.to.y - 60) * s + (fit.dy ?? 0),
      };
      return (
        <line x1={pa.x} y1={pa.y} x2={to.x} y2={to.y} stroke={metal} strokeWidth={1.5} strokeDasharray="3 3">
          <Morph attr="x1" from={fmt(pa.x)} to={fmt(pb.x)} dur={dur} animate={animate} />
          <Morph attr="y1" from={fmt(pa.y)} to={fmt(pb.y)} dur={dur} animate={animate} />
        </line>
      );
    }

    case "platform": {
      const pa = jointAt(a, part.at);
      const pb = jointAt(b, part.at);
      const half = 11 * s;
      const t = (part.angle * Math.PI) / 180;
      const dx = Math.cos(t) * half;
      const dy = Math.sin(t) * half;
      return (
        <line
          x1={pa.x - dx}
          y1={pa.y - dy}
          x2={pa.x + dx}
          y2={pa.y + dy}
          stroke={line}
          strokeWidth={4}
          strokeLinecap="round"
        >
          <Morph attr="x1" from={fmt(pa.x - dx)} to={fmt(pb.x - dx)} dur={dur} animate={animate} />
          <Morph attr="y1" from={fmt(pa.y - dy)} to={fmt(pb.y - dy)} dur={dur} animate={animate} />
          <Morph attr="x2" from={fmt(pa.x + dx)} to={fmt(pb.x + dx)} dur={dur} animate={animate} />
          <Morph attr="y2" from={fmt(pa.y + dy)} to={fmt(pb.y + dy)} dur={dur} animate={animate} />
        </line>
      );
    }

    case "roller": {
      const pa = jointAt(a, part.at);
      const pb = jointAt(b, part.at);
      return (
        <circle cx={pa.x} cy={pa.y} r={5 * s} fill="none" stroke={metal} strokeWidth={2.5}>
          <Morph attr="cx" from={fmt(pa.x)} to={fmt(pb.x)} dur={dur} animate={animate} />
          <Morph attr="cy" from={fmt(pa.y)} to={fmt(pb.y)} dur={dur} animate={animate} />
        </circle>
      );
    }
  }
}

/* ------------------------------------------------------------------ */
/* Figure                                                              */
/* ------------------------------------------------------------------ */

export function ExerciseFigure({
  pattern,
  exerciseId,
  className,
  animated = true,
  compact = false,
}: {
  pattern: MovementPattern;
  /** Selects the bespoke movement for this exercise; falls back to the pattern. */
  exerciseId?: string;
  className?: string;
  animated?: boolean;
  compact?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const reduced = useReducedMotion();

  const move = movementFor(exerciseId, pattern);
  const fit = move.fit ?? {};
  const a = solve(move.start, fit);
  const b = solve(move.end, fit);

  const play = animated && !reduced;
  const dur = move.tempo ?? 3;
  const r = headRadius(fit);

  /** Near limbs draw solid; far limbs sit behind at reduced opacity for depth. */
  const chains = [
    { key: "legFar", from: poly(a.hip, a.kneeFar, a.ankleFar, a.toeFar), to: poly(b.hip, b.kneeFar, b.ankleFar, b.toeFar), far: true },
    { key: "armFar", from: poly(a.shoulder, a.elbowFar, a.wristFar), to: poly(b.shoulder, b.elbowFar, b.wristFar), far: true },
    { key: "spine", from: poly(a.hip, a.shoulder), to: poly(b.hip, b.shoulder), far: false },
    { key: "leg", from: poly(a.hip, a.knee, a.ankle, a.toe), to: poly(b.hip, b.knee, b.ankle, b.toe), far: false },
    { key: "arm", from: poly(a.shoulder, a.elbow, a.wrist), to: poly(b.shoulder, b.elbow, b.wrist), far: false },
  ];

  return (
    <div
      className={cn(
        "relative grid place-items-center overflow-hidden rounded-xl border border-line bg-bg/50",
        className,
      )}
    >
      {/* Faint measurement grid — reads as a technical diagram rather than a gap */}
      <svg className="absolute inset-0 h-full w-full opacity-[0.35]" aria-hidden>
        <defs>
          <pattern id={`grid-${uid}`} width="14" height="14" patternUnits="userSpaceOnUse">
            <path d="M14 0 L0 0 0 14" fill="none" stroke="var(--line)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#grid-${uid})`} />
      </svg>

      {/* `zoom-media` lets a parent `.zoom-host` card scale the diagram on hover. */}
      <svg
        viewBox="0 0 120 120"
        className="zoom-media relative h-full w-full max-h-[240px]"
        fill="none"
        role="img"
        aria-label={`${(exerciseId ?? pattern).replace(/[-_]/g, " ")} movement diagram`}
      >
        {/* Static equipment first, so the figure draws over it. */}
        <g>
          {move.rig.map((part, i) => (
            <Rig key={i} part={part} a={a} b={b} dur={dur} animate={play} fit={fit} />
          ))}
        </g>

        <g strokeLinecap="round" strokeLinejoin="round" fill="none">
          {chains.map((c) => (
            <path
              key={c.key}
              d={c.from}
              stroke="var(--muted)"
              strokeWidth={c.far ? 2.6 : 3.4}
              opacity={c.far ? 0.4 : 1}
            >
              <Morph attr="d" from={c.from} to={c.to} dur={dur} animate={play} />
            </path>
          ))}

          <circle cx={a.head.x} cy={a.head.y} r={r} stroke="var(--muted)" strokeWidth={3} fill="var(--bg)">
            <Morph attr="cx" from={fmt(a.head.x)} to={fmt(b.head.x)} dur={dur} animate={play} />
            <Morph attr="cy" from={fmt(a.head.y)} to={fmt(b.head.y)} dur={dur} animate={play} />
          </circle>
        </g>
      </svg>

      {!compact && (
        <div className="absolute bottom-2 left-1/2 max-w-[92%] -translate-x-1/2 truncate whitespace-nowrap rounded-full border border-line bg-surface/90 px-2.5 py-1 text-center text-[10.5px] font-medium text-muted backdrop-blur">
          {move.cue}
        </div>
      )}
    </div>
  );
}

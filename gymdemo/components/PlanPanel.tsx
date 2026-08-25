"use client";

/**
 * Current plan and remaining allowance.
 *
 * Reads /api/entitlements, which mirrors the gate's own reasoning — so the
 * number shown here is the number that will actually be enforced. This is
 * display only; nothing on this panel decides what is permitted.
 *
 * While billing is off it says so plainly rather than showing a tier nobody
 * is paying for. A "Premium" badge on a free preview is the kind of small
 * dishonesty that makes the eventual real paywall feel like a bait and switch.
 */

import { useEffect, useState } from "react";
import { POLICY, type Capability, type Tier } from "@/lib/entitlements";
import { Icon } from "@/components/icons";
import { Callout, Chip, Panel, ProgressBar } from "@/components/ui";

interface Entitlements {
  tier: Tier;
  label: string;
  signedIn: boolean;
  billingEnabled: boolean;
  capabilities: Capability[];
  effectiveCapabilities: Capability[];
  text: { used: number; limit: number | null; remaining: number | null };
}

const CAPABILITY_LABEL: Record<Capability, string> = {
  "chat.text": "AI coach",
  "chat.history": "Saved chat history",
  "knowledge.web": "Cited answers from the web",
  "vision.meal": "Meal photo scanner",
  "video.formcheck": "Video form check",
  "audio.realtime": "Voice workout partner",
  "plan.adaptive": "Adaptive weekly plan",
};

export function PlanPanel() {
  const [data, setData] = useState<Entitlements | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/entitlements", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Entitlements) => alive && setData(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  if (failed) return null;

  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="display mb-1 text-lg">Your plan</h3>
          <p className="text-sm text-muted">
            {!data
              ? "Checking…"
              : data.billingEnabled
                ? `You are on ${data.label}.`
                : "Every feature is unlocked while Pulse is in preview. Nothing is charged and there is no plan to pick yet."}
          </p>
        </div>
        {data && (
          <Chip tone={data.billingEnabled ? "primary" : "info"}>
            {data.billingEnabled ? data.label : "Preview"}
          </Chip>
        )}
      </div>

      {data && (
        <>
          {/* Only shown when there is a real ceiling. A meter reading
              "0 of unlimited" is noise. */}
          {data.text.limit !== null && (
            <div className="mt-4">
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <span className="eyebrow">Coach questions</span>
                <span className="numeric text-xs text-muted">
                  {data.text.used} of {data.text.limit} used
                </span>
              </div>
              <ProgressBar value={data.text.used} max={data.text.limit} size="sm" />
              {!data.signedIn && (
                <p className="mt-2 text-xs text-faint">
                  This allowance is per browser. Signing in gives you your own.
                </p>
              )}
            </div>
          )}

          <div className="mt-4">
            <div className="eyebrow mb-2">Included</div>
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {(Object.keys(CAPABILITY_LABEL) as Capability[]).map((c) => {
                const has = data.effectiveCapabilities.includes(c);
                const needs = (["free", "basic", "premium"] as Tier[]).find((t) =>
                  POLICY[t].capabilities.includes(c),
                );
                return (
                  <li
                    key={c}
                    className={`flex items-center gap-2 text-[13px] ${has ? "text-muted" : "text-faint"}`}
                  >
                    <span className={`shrink-0 ${has ? "text-primary" : "text-faint/50"}`}>
                      <Icon name={has ? "check" : "lock"} size={13} />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{CAPABILITY_LABEL[c]}</span>
                    {!has && needs && (
                      <span className="shrink-0 text-[11px] text-faint">{POLICY[needs].label}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          {!data.billingEnabled && (
            <Callout tone="info" icon="info" className="mt-4">
              Paid plans are not live. When they are, you will be told before anything changes — the
              features you are using now will not quietly become locked.
            </Callout>
          )}
        </>
      )}
    </Panel>
  );
}

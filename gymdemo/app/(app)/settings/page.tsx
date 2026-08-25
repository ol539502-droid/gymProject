"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { exportState, parseImported, stateSizeKb } from "@/lib/storage";
import { useStore } from "@/components/store";
import { Icon } from "@/components/icons";
import { PlanPanel } from "@/components/PlanPanel";
import {
  Button,
  Callout,
  Chip,
  Modal,
  Panel,
  SectionHead,
  Segmented,
  Toggle,
  WhyNote,

} from "@/components/ui";

export default function SettingsPage() {
  const router = useRouter();
  const { state, updateSettings, reset, importState, loadDemo, notify, auth, signOut } = useStore();
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const s = state.settings;
  const sizeKb = stateSizeKb(state);

  const doExport = () => {
    try {
      const blob = new Blob([exportState(state)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pulse-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify({ title: "Data exported", tone: "success" });
    } catch {
      notify({ title: "Export failed", body: "Your browser blocked the download.", tone: "warn" });
    }
  };

  const doImport = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseImported(reader.result as string);
      if (!parsed) {
        notify({ title: "That file could not be read", body: "It does not look like a Pulse export.", tone: "warn" });
        return;
      }
      importState(parsed);
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-5 pb-8">
      <SectionHead eyebrow="Account" title="Settings" />

      {/* ------------------------------------------------------ account */}
      <Panel>
        <h3 className="display mb-1 text-lg">Account</h3>
        <p className="mb-4 text-sm text-muted">
          {auth.status === "signed-in"
            ? "Your training is stored on your account, so it follows you between devices."
            : auth.accountsEnabled
              ? "You are using Pulse without an account. Everything works, but your training lives only in this browser."
              : "This server has no database configured, so everything lives in this browser."}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 p-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-dim text-lg font-bold text-primary-ink">
              {state.profile?.name.charAt(0).toUpperCase() ?? "?"}
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">{state.profile?.name}</div>
              <div className="truncate text-xs text-faint">
                {auth.status === "signed-in"
                  ? auth.user?.email
                  : auth.status === "checking"
                    ? "Checking…"
                    : "Guest · this browser only"}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => router.push("/profile")}>
              Edit fitness info
            </Button>
            {auth.accountsEnabled &&
              (auth.status === "signed-in" ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    await signOut();
                    notify({ title: "Signed out", body: "Back to browser-only storage.", tone: "default" });
                  }}
                >
                  Sign out
                </Button>
              ) : (
                <Button variant="primary" size="sm" onClick={() => router.push("/account")}>
                  Save my training
                </Button>
              ))}
          </div>
        </div>

        {auth.status === "guest" && auth.accountsEnabled && (
          <Callout tone="warn" icon="alert" className="mt-3">
            Clearing your browser data would erase your history permanently. An account is the only thing
            that prevents that.
          </Callout>
        )}
      </Panel>

      <PlanPanel />

      {/* -------------------------------------------------------- units */}
      <Panel>
        <h3 className="display mb-4 text-lg">Units and display</h3>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium">Weight and height</div>
              <p className="mt-0.5 text-xs text-muted">Applies everywhere, including charts and workout weights.</p>
            </div>
            <Segmented
              value={s.units}
              onChange={(v) => updateSettings({ units: v })}
              options={[
                { value: "metric", label: "kg / cm" },
                { value: "imperial", label: "lb / in" },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <div>
              <div className="text-sm font-medium">Week starts on</div>
              <p className="mt-0.5 text-xs text-muted">Affects your weekly plan and every weekly chart.</p>
            </div>
            <Segmented
              value={String(s.weekStartsOn)}
              onChange={(v) => updateSettings({ weekStartsOn: parseInt(v, 10) as 0 | 1 })}
              options={[
                { value: "1", label: "Monday" },
                { value: "0", label: "Sunday" },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <div>
              <div className="text-sm font-medium">Theme</div>
              <p className="mt-0.5 text-xs text-muted">Dark is the design this app was built for.</p>
            </div>
            <Segmented
              value={s.theme}
              onChange={(v) => updateSettings({ theme: v })}
              options={[
                { value: "dark", label: "Dark" },
                { value: "light", label: "Light" },
              ]}
            />
          </div>
        </div>
      </Panel>

      {/* ------------------------------------------------ notifications */}
      <Panel>
        <h3 className="display mb-1 text-lg">Notifications</h3>
        <p className="mb-2 text-sm text-muted">
          These control which recommendation cards appear in the app. Nothing is pushed to your device.
        </p>

        <div className="divide-y divide-line">
          <Toggle
            checked={s.notifications.workoutReminders}
            onChange={(v) => updateSettings({ notifications: { ...s.notifications, workoutReminders: v } })}
            label="Workout reminders"
            description="Nudges when you have a session scheduled and have not trained yet."
          />
          <Toggle
            checked={s.notifications.hydration}
            onChange={(v) => updateSettings({ notifications: { ...s.notifications, hydration: v } })}
            label="Hydration reminders"
            description="Flags when you are well under your water target late in the day."
          />
          <Toggle
            checked={s.notifications.milestones}
            onChange={(v) => updateSettings({ notifications: { ...s.notifications, milestones: v } })}
            label="Milestones and records"
            description="Celebrations when you set a personal record or unlock an achievement."
          />
          <Toggle
            checked={s.notifications.weeklySummary}
            onChange={(v) => updateSettings({ notifications: { ...s.notifications, weeklySummary: v } })}
            label="Weekly summary"
            description="An end-of-week review of what went well and what to change."
          />
          <Toggle
            checked={s.sounds}
            onChange={(v) => updateSettings({ sounds: v })}
            label="Rest timer sound"
            description="A short chime and a vibration when your rest period ends. The visual notification shows either way."
          />
        </div>
      </Panel>

      {/* ----------------------------------------------------- privacy */}
      <Panel>
        <h3 className="display mb-1 text-lg">Privacy</h3>
        <p className="mb-2 text-sm text-muted">
          No analytics and no tracking. Your training data never leaves this browser. The one setting that
          makes any network request at all is the last one below, and it is off unless you turn it on.
        </p>

        <div className="divide-y divide-line">
          <Toggle
            checked={s.privatePhotos}
            onChange={(v) => updateSettings({ privatePhotos: v })}
            label="Blur progress photos by default"
            description="Photos stay hidden until you tap reveal, so they are not exposed if someone glances at your screen."
          />
          <Toggle
            checked={s.webKnowledge}
            onChange={(v) => updateSettings({ webKnowledge: v })}
            label="Look up general fitness questions"
            description="When the coach cannot answer from your own data, it searches a fixed list of evidence-based sources — examine.com, PubMed, NIH, Mayo Clinic, ACSM — and shows you every source it used. Only the question you typed is sent; your profile, sessions and logs are never included. Anything about pain, injury or medication is never sent and always gets a referral instead."
          />
        </div>

        <div className="mt-3">
          <Callout tone="info" icon="lock">
            Everything — your profile, sessions, weight history, food log and photos — is stored in this
            browser&apos;s local storage. Clearing your browser data deletes it permanently, and it is not
            recoverable.
          </Callout>
        </div>
      </Panel>

      {/* --------------------------------------------- data management */}
      <Panel>
        <h3 className="display mb-1 text-lg">Data management</h3>
        <p className="mb-4 text-sm text-muted">
          Currently storing <span className="numeric font-semibold text-text">{sizeKb} KB</span> —{" "}
          {state.sessions.length} sessions, {state.weights.length} weigh-ins, {state.photos.length} photos.
        </p>

        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="outline" icon="download" onClick={doExport}>
            Export my data
          </Button>
          <Button variant="outline" icon="upload" onClick={() => fileRef.current?.click()}>
            Import from a file
          </Button>
          <Button variant="outline" icon="sparkle" onClick={loadDemo}>
            Load demo data
          </Button>
          <Button variant="danger" icon="trash" onClick={() => setConfirmReset(true)}>
            Delete everything
          </Button>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => {
            doImport(e.target.files?.[0]);
            e.target.value = "";
          }}
        />

        <WhyNote className="mt-4">
          Export gives you a JSON file with everything in it. Because there is no server, that file is your only
          backup — worth taking one before you clear your browser or switch device.
        </WhyNote>
      </Panel>

      {/* -------------------------------------------- connected devices */}
      <Panel>
        <h3 className="display mb-1 text-lg">Connected devices</h3>
        <p className="mb-4 text-sm text-muted">
          Wearables and health platforms would sync steps, sleep and heart rate automatically.
        </p>

        <div className="space-y-2">
          {[
            { name: "Apple Health", icon: "heart" as const },
            { name: "Google Fit", icon: "steps" as const },
            { name: "Garmin Connect", icon: "clock" as const },
            { name: "Whoop", icon: "bed" as const },
          ].map((d) => (
            <div
              key={d.name}
              className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3 opacity-60"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-3 text-faint">
                <Icon name={d.icon} size={15} />
              </span>
              <span className="flex-1 text-sm">{d.name}</span>
              <Chip>Not connected</Chip>
            </div>
          ))}
        </div>

        <Callout tone="info" icon="info">
          Device sync needs a backend to hold OAuth tokens, which this build does not have. Until then, steps and
          sleep come from what you enter in your profile — and the recovery score uses those values.
        </Callout>
      </Panel>

      {/* -------------------------------------------------- reset modal */}
      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Delete everything?"
        sub="This cannot be undone."
        footer={
          <div className="flex gap-2">
            <Button variant="ghost" className="flex-1" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              onClick={() => {
                reset();
                setConfirmReset(false);
                router.push("/");
              }}
            >
              Delete everything
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-muted">
            This removes your profile, plan, {state.sessions.length} logged session
            {state.sessions.length === 1 ? "" : "s"}, {state.weights.length} weigh-in
            {state.weights.length === 1 ? "" : "s"}, all measurements, {state.photos.length} progress photo
            {state.photos.length === 1 ? "" : "s"}, your nutrition log, records, goals and achievements.
          </p>
          <Callout tone="warn" title="Export first?">
            If there is any chance you want this back, export your data before deleting. There is no server copy.
          </Callout>
        </div>
      </Modal>
    </div>
  );
}

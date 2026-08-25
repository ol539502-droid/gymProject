"use client";

/**
 * Sign in / create account.
 *
 * Standalone, like onboarding — no app shell, because someone reaching this
 * page may not have a profile yet.
 *
 * The framing throughout is that an account is optional. The app has always
 * worked without one and still does; this only adds durability and sync. That
 * is a real product position, not a disclaimer, so the copy says it plainly.
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStore } from "@/components/store";
import { Icon, Logo } from "@/components/icons";
import { Button, Callout, Divider, Field, Input, Panel } from "@/components/ui";

type Mode = "signin" | "signup";

export default function AccountPage() {
  const router = useRouter();
  const { auth, signIn, signUp, signOut, state } = useStore();

  const [mode, setMode] = useState<Mode>("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const hasLocalData = state.profile !== null || state.sessions.length > 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);

    const message = mode === "signup" ? await signUp(email, password) : await signIn(email, password);

    setBusy(false);
    if (message) {
      setError(message);
      return;
    }
    router.push("/dashboard");
  };

  /* ------------------------------------------------ accounts disabled */
  if (auth.status !== "checking" && !auth.accountsEnabled) {
    return (
      <Shell>
        <Panel>
          <h1 className="display text-2xl">Accounts are not set up</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            This server has no database configured, so there is nowhere to keep an account. Everything
            still works — your training is saved in this browser exactly as before.
          </p>
          <Callout tone="info" icon="info" className="mt-4">
            To enable accounts, set <code>DATABASE_URL</code> and run the migration in{" "}
            <code>migrations/001_accounts.sql</code>.
          </Callout>
          <Button variant="primary" className="mt-4" onClick={() => router.push("/dashboard")}>
            Back to the app
          </Button>
        </Panel>
      </Shell>
    );
  }

  /* --------------------------------------------------- already signed in */
  if (auth.status === "signed-in") {
    return (
      <Shell>
        <Panel>
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary-dim text-lg font-bold text-primary-ink">
              {auth.user?.email.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold">Signed in</div>
              <div className="truncate text-sm text-muted">{auth.user?.email}</div>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-muted">
            Your training is saved to your account and will follow you to any browser you sign in from.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => router.push("/dashboard")}>
              Back to the app
            </Button>
            <Button
              variant="outline"
              icon="left"
              onClick={async () => {
                await signOut();
                router.push("/dashboard");
              }}
            >
              Sign out
            </Button>
          </div>

          <Callout tone="info" icon="info" className="mt-5">
            Signing out returns this browser to guest mode. Your account data stays on the server and
            comes back when you sign in again.
          </Callout>
        </Panel>
      </Shell>
    );
  }

  /* ------------------------------------------------------------- form */
  return (
    <Shell>
      <div className="mb-6 text-center">
        <h1 className="display text-3xl">
          {mode === "signup" ? "Keep your training safe" : "Welcome back"}
        </h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">
          {mode === "signup"
            ? "An account moves your history off this browser, so clearing your data or switching to your phone does not lose it."
            : "Sign in to pick up your plan and history on this device."}
        </p>
      </div>

      <Panel>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email">
            <Input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </Field>

          <Field
            label="Password"
            hint={mode === "signup" ? "At least 10 characters. Length beats symbols." : undefined}
          >
            <Input
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "signup" ? "10 characters or more" : "Your password"}
            />
          </Field>

          {error && (
            <Callout tone="warn" icon="alert">
              {error}
            </Callout>
          )}

          {mode === "signup" && hasLocalData && (
            <Callout tone="info" icon="check">
              The training already in this browser — your profile
              {state.sessions.length > 0 ? ` and ${state.sessions.length} logged sessions` : ""} — moves
              into your new account.
            </Callout>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full"
            status={busy ? "loading" : "idle"}
            disabled={busy || !email.trim() || !password}
          >
            {mode === "signup" ? "Create account" : "Sign in"}
          </Button>
        </form>

        <div className="my-5"><Divider label="or" /></div>

        <button
          type="button"
          onClick={() => {
            setMode(mode === "signup" ? "signin" : "signup");
            setError(null);
          }}
          className="w-full text-center text-sm text-muted transition-colors hover:text-text"
        >
          {mode === "signup" ? "I already have an account" : "Create an account instead"}
        </button>
      </Panel>

      <div className="mt-5 text-center">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm text-faint transition-colors hover:text-text"
        >
          <Icon name="left" size={14} />
          Keep using it without an account
        </Link>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-7 flex justify-center">
        <Logo />
      </div>
      {children}
    </div>
  );
}

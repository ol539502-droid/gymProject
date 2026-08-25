"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { STARTER_PROMPTS } from "@/lib/assistant";
import { useStore } from "@/components/store";
import { Icon } from "@/components/icons";
import { Button, Chip, Panel, SectionHead, cn } from "@/components/ui";
import { LoadingDots, StatusSequence } from "@/components/motion";

/**
 * Minimal inline formatter for assistant replies.
 * Handles **bold** and bullet lines — deliberately not a full markdown parser,
 * since the assistant only ever produces those two constructs.
 */
function formatLine(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-text">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function MessageBody({ text }: { text: string }) {
  return (
    <div className="space-y-2">
      {text.split("\n").map((line, i) => {
        if (!line.trim()) return null;
        if (line.startsWith("• ")) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-primary" />
              <span className="leading-relaxed">{formatLine(line.slice(2))}</span>
            </div>
          );
        }
        return (
          <p key={i} className="leading-relaxed">
            {formatLine(line)}
          </p>
        );
      })}
    </div>
  );
}

export default function AssistantPage() {
  const { state, sendMessage, clearChat } = useStore();
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const messages = state.chat;
  const firstName = state.profile?.name.split(" ")[0] ?? "there";

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, thinking]);

  /**
   * The status lines shown while a reply is composed (spec §18).
   *
   * The engine is synchronous, so this is capped deliberately short — three
   * lines at 240ms each. It exists to show *what* is being consulted, not to
   * manufacture the impression of work. The lines are picked from the question
   * so they describe what actually gets read.
   */
  const [pending, setPending] = useState<string | null>(null);

  const statusFor = (q: string): string[] => {
    const t = q.toLowerCase();
    if (/eat|food|calorie|protein|macro|meal|diet/.test(t)) {
      return ["Reading your profile…", "Checking today's food log…", "Building your answer…"];
    }
    if (/weight|progress|stronger|pr|record|stall/.test(t)) {
      return ["Reading your profile…", "Analysing your logged sessions…", "Building your answer…"];
    }
    if (/rest|recover|sore|tired|sleep/.test(t)) {
      return ["Reading your profile…", "Checking your recent training load…", "Building your answer…"];
    }
    return ["Reading your profile…", "Checking your workouts…", "Building your recommendation…"];
  };

  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || thinking) return;
    setInput("");
    setThinking(true);
    setPending(trimmed);
  };

  const commit = useCallback(() => {
    if (!pending) return;
    void sendMessage(pending);
    setPending(null);
    setThinking(false);
  }, [pending, sendMessage]);

  return (
    <div className="flex min-h-[calc(100vh-8rem)] flex-col">
      <SectionHead
        eyebrow="Coach"
        title="AI Coach"
        sub="Answers built from your profile, plan, and logged history — not generic advice."
        action={
          messages.length > 0 ? (
            <Button variant="ghost" size="sm" icon="trash" onClick={clearChat}>
              Clear
            </Button>
          ) : undefined
        }
      />

      {/* --------------------------------------------------- messages */}
      <div className="flex-1 space-y-4 pb-4">
        {messages.length === 0 && (
          <div className="space-y-5">
            <Panel className="text-center">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary-soft text-primary">
                <Icon name="chat" size={26} />
              </span>
              <h2 className="display mt-4 text-xl">Ask me anything, {firstName}.</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
                I can see your plan, your logged sessions, your weight history, and what you have eaten today —
                so ask about your training rather than fitness in general.
              </p>
            </Panel>

            <div>
              <div className="eyebrow mb-3">Try asking</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {STARTER_PROMPTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => send(p)}
                    className="flex items-center gap-2.5 rounded-xl border border-line bg-surface-2 p-3.5 text-left text-sm transition-colors hover:border-primary hover:bg-primary-soft"
                  >
                    <span className="shrink-0 text-primary">
                      <Icon name="sparkle" size={14} />
                    </span>
                    <span className="min-w-0 flex-1">{p}</span>
                    <Icon name="right" size={14} className="shrink-0 text-faint" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={cn("flex gap-3", m.role === "user" && "justify-end")}>
            {m.role === "assistant" && (
              <span className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary-dim text-primary-ink">
                <Icon name="sparkle" size={15} />
              </span>
            )}

            <div className={cn("min-w-0 max-w-[min(46rem,88%)]", m.role === "user" && "flex flex-col items-end")}>
              <div
                className={cn(
                  "rounded-2xl px-4 py-3 text-[14.5px] enter",
                  m.role === "user"
                    ? "rounded-br-md bg-primary-dim text-primary-ink"
                    : "rounded-bl-md border border-line bg-surface-2 text-muted",
                )}
              >
                {m.pending ? (
                  <span className="flex items-center gap-2 text-muted">
                    Checking cited sources
                    <LoadingDots className="text-primary" />
                  </span>
                ) : (
                  <MessageBody text={m.text} />
                )}

                {/* Web answers are labelled rather than blended in. The user
                    should always be able to tell advice computed from their own
                    logged data from a general answer found on the internet. */}
                {m.sourced && m.citations && m.citations.length > 0 && (
                  <div className="mt-3 border-t border-line pt-2.5">
                    <div className="eyebrow mb-1.5 flex items-center gap-1.5 text-faint">
                      <Icon name="library" size={12} />
                      General guidance, not from your data
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {m.citations.map((c) => (
                        <a
                          key={c.source}
                          href={c.source}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-line bg-surface-3 px-2 py-1 text-[11px] text-muted transition-colors hover:border-primary hover:text-primary"
                        >
                          {c.host}
                          <Icon name="right" size={10} />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {m.action?.href && (
                <Link
                  href={m.action.href}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary-soft px-3 py-1.5 text-[13px] font-semibold text-primary transition-colors hover:bg-primary/20"
                >
                  {m.action.label}
                  <Icon name="right" size={13} />
                </Link>
              )}

              {m.suggestions && m.suggestions.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {m.suggestions.map((s) => (
                    <Chip key={s} onClick={() => send(s)}>
                      {s}
                    </Chip>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

        {thinking && pending && (
          <div className="flex gap-3 enter">
            <span className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary-dim text-primary-ink">
              <Icon name="sparkle" size={15} />
            </span>
            <div className="rounded-2xl rounded-bl-md border border-line bg-surface-2 px-4 py-3.5">
              <StatusSequence steps={statusFor(pending)} stepMs={240} onDone={commit} />
            </div>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* ----------------------------------------------------- composer */}
      <div className="sticky bottom-20 z-10 lg:bottom-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex items-end gap-2 rounded-2xl border border-line bg-surface-2/95 p-2 backdrop-blur-xl"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={1}
            placeholder="Ask about your training, food, or recovery…"
            className="max-h-32 min-h-[40px] flex-1 resize-none bg-transparent px-3 py-2.5 text-[15px] outline-none placeholder:text-faint"
          />
          <Button type="submit" variant="primary" disabled={!input.trim() || thinking} className="shrink-0" aria-label="Send">
            <Icon name="right" size={17} />
          </Button>
        </form>

        <p className="mt-2 px-1 text-[11px] leading-relaxed text-faint">
          General fitness guidance only, generated from your own logged data. Not medical advice — for
          injuries, health conditions, pregnancy, or medication, speak to a qualified professional.
        </p>
      </div>
    </div>
  );
}

/**
 * Grounded knowledge fallback for the coach. Server-only.
 *
 * The coach's primary brain stays lib/assistant.ts: a deterministic engine that
 * answers from the user's own profile, plan and logged history. For anything
 * about *this user* that engine is strictly better than a language model — it
 * reads the real numbers instead of guessing at them, it is instant, it is
 * free, and it works with no network. Nothing here replaces it.
 *
 * The one thing it cannot do is answer general fitness questions outside its
 * sixteen intents, where it currently returns "I did not quite catch that".
 * That gap is the only thing this module fills.
 *
 * ---------------------------------------------------------------------------
 * Provider notes — You.com Answer API
 *
 * This is a web-search-grounded answer engine, not a chat model, and its
 * shape constrains the whole design:
 *
 *  - The request takes a single `query` string. There is no system prompt, no
 *    conversation history, and no way to attach a persona or safety rules.
 *    Every guardrail therefore has to live on our side of the call.
 *
 *  - Asked about two weeks of knee pain it answered "most consistent with a
 *    possible meniscus tear", citing two orthopedic clinic marketing blogs.
 *    The app must never do that, and no request parameter suppresses it — so
 *    isMedical() runs as a hard pre-filter in the route and this module is
 *    never reached for those questions.
 *
 *  - Unrestricted, it cites SEO content farms and Reddit threads. The same
 *    protein question restricted to the list below returned a tighter answer
 *    citing examine.com. ALLOWED_DOMAINS is what makes this acceptable for
 *    health content — treat widening it as a safety change, not a tweak.
 *
 * ---------------------------------------------------------------------------
 * Swapping providers: implement KnowledgeProvider and reassign `provider`.
 * Nothing outside this file knows which service answers, so moving to a real
 * chat model later (one that can hold a persona and see the user's data) is a
 * single-file change.
 */

/**
 * Server-only guard, without taking a dependency on the `server-only` package
 * — this project ships zero runtime dependencies and that is worth keeping.
 *
 * The real protection is a framework guarantee: Next.js only inlines env vars
 * prefixed NEXT_PUBLIC_ into the client bundle, so YOUCOM_API_KEY reads as
 * undefined in a browser and cannot leak even if this module were imported
 * client-side. This throw just turns that silent misconfiguration into a loud
 * one at the point of mistake.
 */
if (typeof window !== "undefined") {
  throw new Error("lib/knowledge.ts is server-only; call it through /api/coach.");
}

export interface Citation {
  source: string;
  /** Bare hostname, for display. */
  host: string;
}

export interface KnowledgeAnswer {
  text: string;
  citations: Citation[];
}

export interface KnowledgeProvider {
  readonly id: string;
  /** Whether the provider is configured. False disables the feature entirely. */
  isConfigured(): boolean;
  answer(question: string, signal: AbortSignal): Promise<KnowledgeAnswer>;
}

export class KnowledgeError extends Error {
  constructor(
    message: string,
    readonly kind: "unconfigured" | "upstream" | "timeout" | "empty",
  ) {
    super(message);
    this.name = "KnowledgeError";
  }
}

/**
 * Sources the answer engine is allowed to draw on.
 *
 * Evidence reviews, primary literature, public health bodies and the two
 * strength-science organisations. Deliberately excludes supplement retailers,
 * coaching businesses and general lifestyle media, all of which the engine
 * otherwise reaches for first.
 */
const ALLOWED_DOMAINS = [
  "examine.com",
  "strongerbyscience.com",
  "pubmed.ncbi.nlm.nih.gov",
  "ncbi.nlm.nih.gov",
  "jissn.biomedcentral.com",
  "nih.gov",
  "who.int",
  "cdc.gov",
  "nhs.uk",
  "mayoclinic.org",
  "health.harvard.edu",
  "acsm.org",
  "nsca.com",
  "eatright.org",
  "sleepfoundation.org",
] as const;

/** Observed latency is 2.5–3.1s; this is a ceiling, not a target. */
export const TIMEOUT_MS = 12_000;

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * The engine returns inline markers like `[[1, 2]]` that refer to citation
 * indices. We render sources as a separate list, so the markers are noise —
 * stripped here rather than in the UI so every consumer gets clean prose.
 */
function stripMarkers(text: string): string {
  return text
    .replace(/\[\[[\d,\s]+\]\]/g, "")
    .replace(/[ \t]+([.,;:])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

class YouComProvider implements KnowledgeProvider {
  readonly id = "you.com";

  isConfigured(): boolean {
    return Boolean(process.env.YOUCOM_API_KEY);
  }

  async answer(question: string, signal: AbortSignal): Promise<KnowledgeAnswer> {
    const key = process.env.YOUCOM_API_KEY;
    if (!key) throw new KnowledgeError("YOUCOM_API_KEY is not set", "unconfigured");

    let res: Response;
    try {
      res = await fetch("https://api.you.com/v1/answer", {
        method: "POST",
        headers: { "X-API-Key": key, "Content-Type": "application/json" },
        body: JSON.stringify({
          query: question,
          include_domains: ALLOWED_DOMAINS,
          safesearch: "moderate",
        }),
        signal,
        cache: "no-store",
      });
    } catch (err) {
      if (signal.aborted) throw new KnowledgeError("Upstream timed out", "timeout");
      throw new KnowledgeError(`Upstream unreachable: ${String(err)}`, "upstream");
    }

    if (!res.ok) {
      // The body can carry the key back in an error echo, so it is never
      // forwarded to the client — only the status is.
      throw new KnowledgeError(`Upstream returned ${res.status}`, "upstream");
    }

    const json = (await res.json()) as {
      answer?: string;
      citations?: { source?: string }[];
    };

    const text = stripMarkers(json.answer ?? "");
    if (!text) throw new KnowledgeError("Upstream returned no answer", "empty");

    const seen = new Set<string>();
    const citations: Citation[] = [];
    for (const c of json.citations ?? []) {
      if (!c.source || seen.has(c.source)) continue;
      seen.add(c.source);
      citations.push({ source: c.source, host: hostOf(c.source) });
    }

    return { text, citations: citations.slice(0, 4) };
  }
}

export const provider: KnowledgeProvider = new YouComProvider();

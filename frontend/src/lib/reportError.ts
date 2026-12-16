// Sends browser errors to the backend (convex/errorReports.ts) so failures in production reach the
// owner. A report holds the message, stack, page path, browser and app version. It never holds
// the page's query string, user ids, emails or form contents.

export interface ErrorReport {
  message: string;
  stack?: string;
  route: string;
  source: "boundary" | "window" | "promise";
  userAgent?: string;
  release?: string;
}

/** The Convex HTTP origin for a deployment URL: https://x.convex.cloud becomes https://x.convex.site/errors. */
export function errorEndpoint(convexUrl: string | undefined): string | null {
  if (!convexUrl) return null;
  try {
    const u = new URL(convexUrl);
    if (!u.hostname.endsWith(".convex.cloud")) return null;
    return `https://${u.hostname.replace(/\.convex\.cloud$/, ".convex.site")}/errors`;
  } catch {
    return null;
  }
}

/** Errors that say nothing about this app: browser quirks and extensions. */
export function isNoise(message: string, filename?: string): boolean {
  if (/ResizeObserver loop/i.test(message)) return true;
  if (/^Script error\.?$/i.test(message.trim())) return true;
  if (filename && /^(chrome|moz|safari)-extension:/.test(filename)) return true;
  return false;
}

export function buildReport(
  error: unknown,
  source: ErrorReport["source"],
  where: { pathname: string; userAgent?: string; release?: string },
): ErrorReport {
  const err = error instanceof Error ? error : new Error(typeof error === "string" ? error : "Non-error thrown");
  return {
    message: err.message || err.name || "Error",
    stack: err.stack,
    route: where.pathname, // pathname only: never the query string or hash
    source,
    userAgent: where.userAgent,
    release: where.release,
  };
}

const sent = new Set<string>();
const MAX_PER_SESSION = 5;

/** Report once per distinct error, at most a few per visit. Never throws. */
export function reportError(error: unknown, source: ErrorReport["source"], filename?: string) {
  try {
    if (!import.meta.env.PROD) return;
    const endpoint = errorEndpoint(import.meta.env.VITE_CONVEX_URL);
    if (!endpoint) return;
    const report = buildReport(error, source, {
      pathname: window.location.pathname,
      userAgent: navigator.userAgent,
      release: import.meta.env.VITE_APP_VERSION,
    });
    if (isNoise(report.message, filename)) return;
    const key = report.message + "|" + (report.stack ?? "").split("\n")[1];
    if (sent.has(key) || sent.size >= MAX_PER_SESSION) return;
    sent.add(key);
    // text/plain keeps this a "simple" request, so the browser sends it without a preflight.
    void fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify(report),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* reporting must never cause an error of its own */
  }
}

/** Catches errors that React's boundary cannot: event handlers, timers, and rejected promises. */
export function installGlobalErrorReporting() {
  window.addEventListener("error", (e) => reportError(e.error ?? e.message, "window", e.filename));
  window.addEventListener("unhandledrejection", (e) => reportError(e.reason, "promise"));
}

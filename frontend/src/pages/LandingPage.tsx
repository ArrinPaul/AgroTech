import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { BookOpen, ShieldCheck, ScanSearch, ClipboardCheck } from "lucide-react";
import { BRAND } from "../config/brand";

/* Public landing page. Clean, calm, teal on warm neutrals. Mirrors marketing-site/. */

function Panel({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={`card p-5 ${className}`} style={{ boxShadow: "var(--shadow-md)" }}>
      <p className="text-xs font-semibold text-[var(--text-muted)] mb-3">{title}</p>
      {children}
    </div>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone?: "neg" | "pos" }) {
  const color = tone === "neg" ? "var(--status-danger-text)" : tone === "pos" ? "var(--status-success-text)" : undefined;
  return (
    <div className="flex justify-between py-2 text-sm">
      <span className="text-[var(--text-secondary)]">{label}</span>
      <b className="tabular-nums font-mono" style={{ color }}>{value}</b>
    </div>
  );
}

function Meter({ label, text, pct, tone }: { label: string; text: string; pct: number; tone?: "full" }) {
  return (
    <div className="py-1.5">
      <div className="flex justify-between text-xs text-[var(--text-secondary)] mb-1.5">
        <span>{label}</span>
        <span className="tabular-nums">{text}</span>
      </div>
      <div className="h-2 rounded-full" style={{ background: "var(--chart-track)" }}>
        <div
          className="h-full rounded-full"
          style={{ width: `${pct}%`, background: tone === "full" ? "var(--status-danger-text)" : "var(--accent)" }}
        />
      </div>
    </div>
  );
}

const PILL = "inline-block text-xs font-semibold px-3 py-1 rounded-full";

export default function LandingPage() {
  return (
    <div className="min-h-screen" style={{ background: "var(--bg-primary)", color: "var(--text-primary)" }}>
      <header className="max-w-[1120px] mx-auto px-6 h-[68px] flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg flex items-center justify-center text-white" style={{ background: "var(--accent)" }} aria-hidden="true">
            <BookOpen size={17} />
          </span>
          <span className="font-display font-semibold text-lg">{BRAND.name}</span>
        </Link>
        <nav aria-label="Primary" className="flex items-center gap-2 text-sm font-medium">
          <a href="#how" className="hidden md:inline px-3 py-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]">How it works</a>
          <Link to="/login" className="px-3 py-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]">Sign in</Link>
          <Link to="/sign-up" className="btn btn-primary">Create workspace</Link>
        </nav>
      </header>

      <section className="max-w-[1120px] mx-auto px-6 pt-14 pb-20 grid lg:grid-cols-[1.1fr_1fr] gap-14 items-center">
        <div>
          <span className={PILL} style={{ background: "var(--accent-subtle)", color: "var(--accent-text)" }}>
            Inventory and warehouse software
          </span>
          <h1 className="font-display font-semibold text-4xl md:text-[52px] leading-[1.08] tracking-tight mt-5" style={{ textWrap: "balance" }}>
            Know what is on every shelf, before you promise it.
          </h1>
          <p className="text-lg leading-relaxed mt-5 max-w-xl text-[var(--text-secondary)]">
            StockLedger is for small operators with one or a few stockrooms. Every unit in, out or moved is written down once,
            and nothing leaves a bay that cannot hold it.
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-8">
            <Link to="/sign-up" className="btn btn-primary px-5 py-3 text-base">Create workspace</Link>
            <Link to="/login" className="btn btn-secondary px-5 py-3 text-base">Sign in</Link>
          </div>
        </div>
        <div className="space-y-4">
          <Panel title="Bay B · today">
            <Row label="Received · Pallet 114" value="+240" tone="pos" />
            <Row label="Picked · Order SO-2031" value="−60" tone="neg" />
            <Row label="Count adjustment · approved" value="−3" tone="neg" />
            <div className="mt-2 pt-3 border-t border-[var(--border)]">
              <Row label="On hand" value="177" />
            </div>
          </Panel>
          <Panel title="Capacity">
            <Meter label="Bay A" text="148 / 240" pct={62} />
            <Meter label="Bay B" text="240 / 240 · full" pct={100} tone="full" />
            <Meter label="Cold room" text="38 / 100" pct={38} />
          </Panel>
        </div>
      </section>

      <section id="how" className="max-w-[1120px] mx-auto px-6 py-16">
        <h2 className="font-display font-semibold text-3xl tracking-tight max-w-xl">Say no early, while it is still cheap.</h2>
        <p className="text-[var(--text-secondary)] mt-3 max-w-xl">Three things StockLedger will not let you do by accident.</p>
        <div className="grid md:grid-cols-3 gap-5 mt-10">
          {[
            { icon: ShieldCheck, h: "Overbook a bay", d: "Capacity is checked when stock is allocated. If the bay cannot take it, the allocation is refused with the reason." },
            { icon: ScanSearch, h: "Ship a recalled lot", d: "Lots and serials are tracked from receipt to shipment. Search one lot and see every bay and open order it touches." },
            { icon: ClipboardCheck, h: "Change a count unseen", d: "A cycle count proposes an adjustment. A manager approves it before stock changes, and it is logged." },
          ].map(({ icon: Icon, h, d }) => (
            <div key={h} className="card card-hover p-6">
              <span className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ background: "var(--accent-subtle)", color: "var(--accent-text)" }} aria-hidden="true">
                <Icon size={20} />
              </span>
              <h3 className="font-display font-semibold text-lg mt-4">{h}</h3>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)] mt-2">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-[1120px] mx-auto px-6 pb-20">
        <div className="rounded-2xl p-10 md:p-14 grid md:grid-cols-[1.3fr_1fr] gap-10 items-center" style={{ background: "var(--rail-bg)", color: "var(--rail-text)" }}>
          <div>
            <h2 className="font-display font-semibold text-3xl tracking-tight">Written down once.</h2>
            <p className="mt-3 leading-relaxed" style={{ color: "var(--rail-text-muted)" }}>
              A spreadsheet lets anyone overwrite last week. StockLedger keeps stock as a list of movements, so the number on
              screen can always be explained. Mistakes are corrected with a new line, never erased.
            </p>
          </div>
          <div className="md:text-right">
            <Link to="/sign-up" className="btn px-5 py-3 text-base" style={{ background: "var(--rail-active-bg)", color: "var(--rail-active-text)" }}>
              Start your ledger
            </Link>
            <p className="text-xs mt-3" style={{ color: "var(--rail-text-muted)" }}>Admin, Manager and Operator roles. Each organization sees only its own stock.</p>
          </div>
        </div>
      </section>

      <footer className="max-w-[1120px] mx-auto px-6 py-8 text-xs flex flex-wrap justify-between gap-3 text-[var(--text-muted)]">
        <span>{BRAND.name} · inventory and warehouse software for small operators</span>
        <span className="flex gap-5">
          <Link to="/login" className="hover:underline">Sign in</Link>
          <Link to="/sign-up" className="hover:underline">Create workspace</Link>
        </span>
      </footer>
    </div>
  );
}

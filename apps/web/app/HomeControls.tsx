"use client";
import { useState, lazy, Suspense } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  GitBranch,
  Menu,
  Play,
  Sparkles,
  X,
} from "lucide-react";
const VideoModal = lazy(() =>
  import("../components/VideoModal").then((m) => ({ default: m.VideoModal })),
);

export function Navigation() {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <>
      <nav
        onClick={() => setMenuOpen(false)}
        className={`${menuOpen ? "flex" : "hidden"} absolute left-5 right-5 top-16 flex-col gap-5 rounded-xl border border-border bg-card p-5 text-sm md:static md:flex md:flex-row md:items-center md:gap-8 md:border-0 md:bg-transparent md:p-0`}
      >
        <a href="/docs/v1" className="text-primary hover:underline">
          v1 preview
        </a>
        <a
          href="#how"
          className="text-muted-foreground transition-colors hover:text-foreground"
        >
          How it works
        </a>
        <a
          href="/features"
          className="text-muted-foreground transition-colors hover:text-foreground"
        >
          Features
        </a>
        <a
          href="/docs"
          className="text-muted-foreground transition-colors hover:text-foreground"
        >
          Docs
        </a>
        <a
          href="/blogs"
          className="text-muted-foreground transition-colors hover:text-foreground"
        >
          Guides
        </a>
      </nav>
      <div className="flex items-center gap-3">
        <a
          href="https://github.com/zuhaib-dev/traceora"
          target="_blank"
          aria-label="GitHub"
          className="hidden text-muted-foreground transition-colors hover:text-foreground sm:block"
        >
          <GitBranch className="size-4" />
        </a>
        <a
          href="/docs"
          className="hidden rounded-full border border-border px-4 py-2 text-xs font-medium transition-colors hover:border-primary/50 hover:bg-primary/5 sm:block"
        >
          Read the docs <ArrowRight className="ml-1 inline size-3" />
        </a>
        <button
          className="md:hidden"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
    </>
  );
}
export function WatchDemo() {
  const [videoOpen, setVideoOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setVideoOpen(true)}
        className="group inline-flex items-center gap-2.5 rounded-full border border-border bg-card/40 px-5 py-3 text-sm font-medium transition-all hover:border-primary/50 hover:bg-primary/10 hover:shadow-lg hover:shadow-primary/5 cursor-pointer"
      >
        <span className="grid size-5 place-items-center rounded-full bg-primary/20 text-primary transition-transform group-hover:scale-110">
          <Play className="size-2.5 fill-current ml-0.5" />
        </span>
        See how it works
      </button>
      {videoOpen && (
        <Suspense fallback={<span role="status">Loading video…</span>}>
          <VideoModal isOpen onClose={() => setVideoOpen(false)} />
        </Suspense>
      )}
    </>
  );
}

function CodeWindow({ label, code }: { label: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      setFailed(true);
      setTimeout(() => setFailed(false), 2000);
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-[#0b1110] shadow-2xl shadow-primary/5">
      <div className="flex items-center justify-between border-b border-white/8 px-4 py-3 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-2">
          <span className="flex gap-1.5">
            <i className="size-2 rounded-full bg-[#ff5f57]" />
            <i className="size-2 rounded-full bg-[#febc2e]" />
            <i className="size-2 rounded-full bg-[#28c840]" />
          </span>
          <span className="ml-2 font-mono">{label}</span>
        </div>
        <button
          aria-label="Copy code"
          onClick={copy}
          className="flex items-center gap-1.5 transition-colors hover:text-foreground"
        >
          {copied ? (
            <Check className="size-3.5 text-primary" />
          ) : (
            <Copy className="size-3.5" />
          )}
          {failed ? "Select code to copy" : copied ? "copied" : "copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-5 text-[12px] leading-6 text-[#b6c8c2]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function Setup({
  children,
  install,
  vite,
  express,
}: {
  children: React.ReactNode;
  install: string;
  vite: string;
  express: string;
}) {
  const [activeStep, setActiveStep] = useState(0);
  return (
    <div className="grid gap-14 lg:grid-cols-[0.65fr_1.35fr] lg:gap-24">
      <div>
        {children}
        <div className="mt-10 flex flex-col gap-2">
          {["React + Vite", "Express backend", "Explore your traces"].map(
            (step, i) => (
              <button
                key={step}
                aria-pressed={activeStep === i}
                onClick={() => setActiveStep(i)}
                className={`flex items-center gap-4 rounded-lg px-3 py-3 text-left text-sm transition-colors ${activeStep === i ? "bg-primary/10 text-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                <span
                  className={`grid size-7 place-items-center rounded-full border font-mono text-[10px] ${activeStep === i ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
                >
                  0{i + 1}
                </span>
                {step}
                <ChevronDown
                  className={`ml-auto size-4 transition-transform ${activeStep === i ? "-rotate-90 text-primary" : "-rotate-90"}`}
                />
              </button>
            ),
          )}
        </div>
      </div>
      <div id="docs" className="min-w-0">
        {activeStep === 0 ? (
          <div className="flex flex-col gap-5">
            <CodeWindow label="terminal" code={install} />
            <CodeWindow label="vite.config.ts" code={vite} />
            <a className="text-sm text-primary" href="/docs#provider">
              Next, wrap your React app →
            </a>
          </div>
        ) : activeStep === 1 ? (
          <div className="grid gap-4">
            <CodeWindow label="server.ts" code={express} />
            <a className="text-sm text-primary" href="/docs/express">
              Install and configure Express →
            </a>
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-card p-8">
            <div className="flex items-center gap-3 text-primary">
              <Sparkles className="size-5" />
              <span className="font-mono text-xs">traceora.devtools</span>
            </div>
            <h3 className="mt-8 text-2xl">Your app, with context.</h3>
            <p className="mt-3 max-w-md leading-7 text-muted-foreground">
              Events can be correlated when you start a trace and pass its
              handle to trace.fetch(). Other events remain independently
              inspectable.
            </p>
            <a
              href="/docs/devtools"
              className="mt-8 inline-flex items-center gap-2 text-sm text-primary"
            >
              Read the full guide <ArrowRight className="size-4" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

const steps = [
  [
    "evt_1",
    "Checkout",
    "0",
    "The click starts one trace. Follow the IDs to see which request belongs to it.",
  ],
  [
    "evt_2",
    "POST /api/checkout",
    "1",
    "This request points to evt_1. Its two children record server work and the HTTP result.",
  ],
  [
    "evt_3",
    "Order.create",
    "29",
    "The server logged a 15 ms operation under evt_2. This event alone cannot establish whether the order was saved.",
  ],
  [
    "evt_4",
    "HTTP 400",
    "34",
    "The POST returned a client error after 33 ms. Inspect validation in the handler before blaming the database.",
  ],
  [
    "evt_5",
    "Checkout failed",
    "35",
    "The UI recorded a failed checkout one millisecond after the response. Check the state update against the returned status.",
  ],
] as const;

export function Checkout() {
  const [selected, select] = useState(3);
  return (
    <section aria-labelledby="checkout-title" className="checkout">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-16 lg:grid-cols-[1fr_1.18fr] lg:px-8 lg:py-24">
        <div>
          <p className="font-mono text-xs text-primary">
            Interactive example / 35 ms
          </p>
          <h2
            id="checkout-title"
            className="mt-5 max-w-md text-balance text-4xl tracking-[-0.04em] sm:text-5xl"
          >
            Why did checkout fail?
          </h2>
          <p className="mt-5 max-w-md leading-7 text-muted-foreground">
            Select an event from a saved report. Follow the request through the
            server and back to the UI.
          </p>
          <a
            className="mt-7 inline-flex items-center gap-2 text-sm text-primary hover:underline"
            href="/docs/v1"
          >
            Try this report with MCP · v1 preview <ArrowRight size={15} />
          </a>
        </div>
        <div className="trace-sample">
          <div className="flex justify-between border-b border-border px-4 py-3 font-mono text-xs text-muted-foreground">
            <span>Checkout</span>
            <span>5 events</span>
          </div>
          <div role="group" aria-label="Checkout events">
            {steps.map(([id, title, time], i) => (
              <button
                key={id}
                type="button"
                aria-pressed={selected === i}
                onClick={() => select(i)}
              >
                <span>{id}</span>
                <strong>{title}</strong>
                <span className="track" aria-hidden>
                  <i style={{ left: (Number(time) / 35) * 96 + "%" }} />
                </span>
                <span>{time} ms</span>
              </button>
            ))}
          </div>
          <p
            className="border-t border-border px-4 py-4 text-sm leading-6 text-muted-foreground"
            aria-live="polite"
          >
            {steps[selected][3]}
          </p>
        </div>
      </div>
    </section>
  );
}

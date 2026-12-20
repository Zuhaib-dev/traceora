import { ArrowRight, GitBranch, Hexagon, X } from "lucide-react";
import { Navigation, Setup, WatchDemo } from "./HomeControls";
import { pageMetadata } from "./metadata";
import { site, published, previewVersion, repo } from "./docs/releases";
import { catalog } from "./docs/catalog";

const description =
  "Trace a React click through fetch, Express or Next.js and database queries. Inspect the local timeline and attach diagnostics to Playwright failures.";
export const metadata = pageMetadata(
  "/",
  "Traceora | React and Node.js debugging tools",
  description,
);
const software = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Traceora",
  url: site,
  operatingSystem: "Cross-platform",
  applicationCategory: "DeveloperApplication",
  softwareVersion: published,
  author: {
    "@type": "Person",
    name: "Zuhaib Rashid",
    url: "https://zuhaibrashid.com",
  },
  license: repo + "/blob/main/LICENSE",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  description,
};

function Logo() {
  return (
    <div className="flex items-center gap-2.5 text-sm font-semibold tracking-[-0.03em]">
      <span className="grid size-7 place-items-center rounded-[8px] bg-primary text-primary-foreground">
        <Hexagon className="size-4 fill-current" />
      </span>
      <span>
        traceora<span className="text-primary">.</span>
      </span>
    </div>
  );
}

export default function Page() {
  const topics = catalog(false);
  const snippet = (slug: string, id: string) =>
    topics
      .find((t) => t.slug === slug)!
      .sections.find((section) => section.id === id)!.code!;
  const install =
    "npm install " +
    topics[0].sections[0].install +
    "\nnpm install -D @traceora/vite-plugin@" +
    published;
  return (
    <main className="min-h-screen overflow-hidden bg-background text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(software) }}
      />
      <div className="pointer-events-none fixed inset-0 grid-bg opacity-40" />
      <header className="relative z-20 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 lg:px-8">
        <Logo />
        <Navigation />
      </header>

      <section className="relative mx-auto max-w-7xl px-5 py-16 lg:px-8 lg:py-28 grid gap-14 lg:gap-10 items-center lg:grid-cols-[1fr_1.18fr]">
        <div className="min-w-0">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/8 px-3 py-1.5 text-[10px] sm:text-[11px] font-medium uppercase tracking-[0.1em] text-primary">
            <span className="size-1.5 animate-pulse rounded-full bg-primary" />
            Traceora v{published} · React + Node.js
          </div>
          <h1 className="max-w-4xl text-balance text-[clamp(2.3rem,9vw,3.2rem)] font-medium leading-[1.01] tracking-[-0.055em] sm:text-7xl lg:text-[clamp(3rem,4.8vw,4.1rem)]">
            Follow a React click
            <br />
            <span className="text-primary">to the database.</span>
          </h1>
          <p className="mt-8 max-w-xl text-pretty text-lg leading-8 text-muted-foreground">
            Traceora puts slow queries, failed requests and state changes in one
            local timeline. See which events belong to the same interaction.
          </p>
          <div className="mt-10 flex flex-wrap items-center gap-3">
            <a
              href="/docs"
              className="group inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-medium text-primary-foreground transition-transform hover:scale-[1.02]"
            >
              Start tracing{" "}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </a>
            <WatchDemo />
          </div>
        </div>
        <figure className="min-w-0">
          <a
            className="block rounded-xl border border-primary/20 bg-primary/5 p-1.5 shadow-2xl shadow-primary/5 sm:p-2.5 hover:border-primary/50"
            href="/docs/preview/devtools"
          >
            <img
              src="/traceora-devtools.png"
              alt="Traceora shows the server error behind a failed checkout in the request waterfall"
              width={810}
              height={524}
              className="w-full rounded-md"
            />
          </a>
          <figcaption className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>Playground · HTTP 400 on checkout</span>
            <a
              className="text-primary hover:underline"
              href="/docs/preview/devtools"
            >
              DevTools v{previewVersion} preview{" "}
              <ArrowRight className="inline size-3" />
            </a>
          </figcaption>
        </figure>
      </section>

      <section id="features" className="border-y border-border bg-card/35">
        <div className="mx-auto grid max-w-7xl divide-y divide-border px-5 md:grid-cols-3 md:divide-x md:divide-y-0 lg:px-8">
          <div className="p-8 lg:p-12">
            <span className="font-mono text-xs text-primary">
              01 / component signals
            </span>
            <h2 className="mt-8 text-2xl tracking-tight">
              See mounts and
              <br />
              render activity.
            </h2>
            <p className="mt-4 text-sm leading-7 text-muted-foreground">
              The Vite plugin instruments named function components. Use the
              hook directly for other component shapes.
            </p>
          </div>
          <div className="p-8 lg:p-12">
            <span className="font-mono text-xs text-primary">
              02 / explicit correlation
            </span>
            <h2 className="mt-8 text-2xl tracking-tight">
              Start a trace.
              <br />
              Carry its ID.
            </h2>
            <p className="mt-4 text-sm leading-7 text-muted-foreground">
              Call <code>trace.fetch()</code> on the trace handle to connect the
              interaction, request, and instrumented backend events.
            </p>
          </div>
          <div className="p-8 lg:p-12">
            <span className="font-mono text-xs text-primary">
              03 / local diagnostics
            </span>
            <h2 className="mt-8 text-2xl tracking-tight">
              Inspect events
              <br />
              in your app.
            </h2>
            <p className="mt-4 text-sm leading-7 text-muted-foreground">
              The development overlay shows bounded event history. Request
              bodies and headers are excluded by default.
            </p>
          </div>
        </div>
      </section>

      <section
        id="how"
        className="mx-auto max-w-7xl px-5 py-24 lg:px-8 lg:py-32"
      >
        <Setup
          install={install}
          vite={snippet("vite-plugin", "configure")}
          express={snippet("express", "middleware")}
        >
          <div className="mb-5 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-primary">
            <span className="size-1.5 rounded-full bg-primary" /> Get started
          </div>
          <h2 className="max-w-md text-4xl tracking-[-0.04em] sm:text-5xl">
            Capture events.
            <br />
            Follow the evidence.
          </h2>
          <p className="mt-6 max-w-sm leading-7 text-muted-foreground">
            Add the integrations you need. Correlate browser requests with
            server events explicitly using a trace handle.
          </p>
        </Setup>
      </section>

      <section className="mx-5 mb-24 overflow-hidden rounded-2xl border border-primary/20 bg-primary/8 lg:mx-auto lg:max-w-7xl">
        <div className="flex flex-col items-start justify-between gap-8 p-8 sm:p-12 lg:flex-row lg:items-center lg:p-16">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-primary">
              React quickstart
            </p>
            <h2 className="mt-4 max-w-xl text-4xl tracking-[-0.04em] sm:text-5xl">
              Trace your first request.
            </h2>
          </div>
          <a
            href="/docs"
            className="group flex shrink-0 items-center gap-3 rounded-full bg-foreground px-5 py-3 text-sm font-medium text-background transition-transform hover:scale-[1.02]"
          >
            Install Traceora{" "}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </a>
        </div>
      </section>

      <footer id="footer" className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-10 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between lg:px-8">
          <div>
            <Logo />
            <p className="mt-3 text-xs">
              Local-first runtime diagnostics for React and Node.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs">
            <span>
              Built by{" "}
              <a
                href="https://zuhaibrashid.com"
                target="_blank"
                className="text-foreground hover:text-primary"
              >
                Zuhaib Rashid
              </a>
            </span>
            <a
              href="https://github.com/zuhaib-dev/traceora"
              target="_blank"
              aria-label="GitHub"
              className="hover:text-foreground"
            >
              <GitBranch className="size-4" />
            </a>
            <a
              href="https://x.com/xuhaib_x9"
              target="_blank"
              aria-label="X"
              className="hover:text-foreground"
            >
              <X className="size-4" />
            </a>
            <a
              href="https://www.linkedin.com/in/zuhaib-rashid-661345318/"
              target="_blank"
              className="hover:text-foreground"
            >
              LinkedIn
            </a>
            <a
              href="https://zuhaibrashid.com"
              target="_blank"
              className="hover:text-foreground"
            >
              Portfolio
            </a>
          </div>
        </div>
      </footer>
    </main>
  );
}

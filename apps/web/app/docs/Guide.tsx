import Link from "next/link";
import { notFound } from "next/navigation";
import hljs from "highlight.js/lib/core";
import typescript from "highlight.js/lib/languages/typescript";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Atom,
  BookOpen,
  Box,
  Boxes,
  Braces,
  ChevronRight,
  CircuitBoard,
  FileJson,
  FolderGit2,
  History,
  Info,
  Layers,
  LifeBuoy,
  ListTree,
  Monitor,
  Play,
  Rocket,
  Server,
  Zap,
} from "lucide-react";
import { pageMetadata } from "../metadata";
import { catalog, type Topic } from "./catalog";
import {
  type Edition,
  versionLabel,
  published,
  archiveVersion,
  repo,
  site,
  url,
} from "./releases";
import { Copy, Install, Menu, Search, Theme, Toc, Versions } from "./Controls";
import "./docs.css";

hljs.registerLanguage("typescript", typescript);

const icons: Record<string, typeof Box> = {
  cli: Braces,
  mcp: CircuitBoard,
  tools: Boxes,
  "": Rocket,
  installation: Layers,
  core: Box,
  react: Atom,
  "vite-plugin": Zap,
  express: Server,
  node: Boxes,
  next: Braces,
  playwright: Play,
  devtools: Monitor,
  state: ListTree,
  reports: FileJson,
  performance: Activity,
  troubleshooting: LifeBuoy,
  releases: History,
};

export function guideMetadata(slug: string, edition: Edition) {
  const topic = catalog(edition).find((item) => item.slug === slug);
  if (!topic) notFound();
  const name =
    topic.group === "Packages" ? topic.title + " integration" : topic.title;
  return pageMetadata(
    url(slug, edition),
    name +
      " | Traceora Docs v" +
      (versionLabel[edition] + (edition === "archived" ? " Archive" : "")),
    topic.summary,
    edition !== "stable",
  );
}

function Navigation({
  topics,
  slug,
  edition,
}: {
  topics: Topic[];
  slug: string;
  edition: Edition;
}) {
  return (
    <nav className="doc-nav" aria-label="Documentation">
      {Array.from(new Set(topics.map((topic) => topic.group))).map((group) => (
        <div key={group}>
          <h2>{group}</h2>
          {topics
            .filter((topic) => topic.group === group)
            .map((item) => {
              const Icon = icons[item.slug] ?? BookOpen;
              return (
                <Link
                  prefetch={false}
                  key={item.slug}
                  href={url(item.slug, edition)}
                  aria-current={item.slug === slug ? "page" : undefined}
                >
                  <Icon size={16} />
                  {item.title}
                </Link>
              );
            })}
        </div>
      ))}
    </nav>
  );
}

export function Guide({ slug, edition }: { slug: string; edition: Edition }) {
  const topics = catalog(edition);
  const index = topics.findIndex((item) => item.slug === slug);
  const topic = topics[index];
  if (!topic) notFound();
  const nav = <Navigation {...{ topics, slug, edition }} />;
  const current = versionLabel[edition];
  const isPreview = edition === "preview";
  const stableSlug =
    isPreview && !catalog().some((t) => t.slug === slug) ? "" : slug;
  const structured = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: topic.title,
    description: topic.summary,
    url: site + url(slug, edition),
    inLanguage: "en",
    about: {
      "@type": "SoftwareSourceCode",
      name: "Traceora",
      version: current,
      codeRepository: repo,
    },
  };
  const npm =
    topic.group === "Packages"
      ? slug
      : !slug || slug === "devtools"
        ? "react"
        : "core";
  return (
    <div className="docs">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structured).replace(/</g, "\\u003c"),
        }}
      />
      <a className="skip" href="#guide">
        Skip to guide
      </a>
      <header className="docs-bar">
        <div>
          <Menu>{nav}</Menu>
          <Link prefetch={false} className="docs-brand" href="/">
            <img src="/logo.svg" width={27} height={27} alt="" />
            Traceora
          </Link>
          <span className="docs-label">Docs</span>
          <Versions
            current={current}
            edition={edition}
            stableLink={url(stableSlug)}
            previewLink={url(
              catalog("preview").some((t) => t.slug === slug) ? slug : "",
              "preview",
            )}
            archiveLink={url(stableSlug, "archived")}
            published={published}
            archiveVersion={archiveVersion}
          />
          <Search key={current} edition={edition} />
          <a className="docs-git" href={repo} aria-label="Traceora on GitHub">
            <FolderGit2 size={17} />
            <span>GitHub</span>
            <ArrowUpRight size={14} />
          </a>
          <Theme />
        </div>
      </header>
      <div className="docs-grid">
        <aside className="docs-sidebar">{nav}</aside>
        <main id="guide" className="docs-article">
          <div className="docs-crumb">
            <BookOpen size={15} />
            {topic.group}
            <ChevronRight size={14} />
            <span>
              {topic.group === "Packages" ? "@traceora/" + slug : topic.title}
            </span>
          </div>
          <h1>{topic.title}</h1>
          <p className="docs-lede">{topic.summary}</p>
          {isPreview && (
            <div className="docs-note">
              <Info size={17} />
              <span>
                Local v1 preview · Run these examples from a built checkout.{" "}
                <a href={repo}>Get the source</a> or{" "}
                <Link prefetch={false} href={url(stableSlug)}>
                  read v{published} docs
                </Link>
              </span>
            </div>
          )}
          {edition === "stable" && (!slug || slug === "releases") && (
            <p className="docs-also">
              Exploring v1?{" "}
              <Link prefetch={false} href="/docs/v1">
                Try the local MCP demo <ArrowRight size={14} />
              </Link>
            </p>
          )}
          {edition === "archived" && (
            <div className="docs-note">
              <Info size={17} />
              <span>
                Archived instructions for v{current}. For the current release,
                see the{" "}
                <Link prefetch={false} href={url(slug)}>
                  v{published} guide
                </Link>
                .
              </span>
            </div>
          )}
          {!slug && !isPreview && (
            <p className="docs-also">
              Using{" "}
              <Link prefetch={false} href={url("next", edition)}>
                Next.js
              </Link>{" "}
              or{" "}
              <Link prefetch={false} href={url("express", edition)}>
                Express
              </Link>
              ?{" "}
              <Link prefetch={false} href={url("installation", edition)}>
                Choose your stack <ArrowRight size={14} />
              </Link>
            </p>
          )}
          <details className="docs-jump">
            <summary>On this page</summary>
            <nav aria-label="Page sections">
              {topic.sections.map(({ id, title }) => (
                <a key={id} href={"#" + id}>
                  {title}
                </a>
              ))}
            </nav>
          </details>
          {topic.sections.map((s, i) => (
            <section id={s.id} key={s.id}>
              <h2>
                {!slug && <span aria-hidden="true">{i + 1}</span>}
                <a href={"#" + s.id}>{s.title}</a>
              </h2>
              <p>{s.text}</p>
              {edition === "stable" && slug === "devtools" && i === 0 && (
                <img
                  loading="lazy"
                  decoding="async"
                  className="mt-5 rounded-lg"
                  width={810}
                  height={524}
                  src="/traceora-devtools.png"
                  alt="Network view showing a checkout HTTP 400 error and the server event that preceded it"
                />
              )}
              {!isPreview &&
                s.id === "verify" &&
                (!slug || slug === "react") && (
                  <div className="doc-pkgs">
                    <Link prefetch={false} href={url("express", edition)}>
                      Connect Express <ArrowRight size={14} />
                    </Link>
                    <Link prefetch={false} href={url("next", edition)}>
                      Connect Next.js <ArrowRight size={14} />
                    </Link>
                  </div>
                )}
              {s.install && <Install packages={s.install} dev={s.dev} />}
              {s.code && (
                <div className="snippet">
                  <div>
                    <span>{s.file}</span>
                    <Copy value={s.code} />
                  </div>
                  <pre tabIndex={0} aria-label={s.file}>
                    {s.file?.startsWith("Terminal") ? (
                      <code>{s.code}</code>
                    ) : (
                      <code
                        dangerouslySetInnerHTML={{
                          __html: hljs.highlight(s.code, {
                            language: "typescript",
                          }).value,
                        }}
                      />
                    )}
                  </pre>
                </div>
              )}
              {s.rows && (
                <dl>
                  {s.rows.map(([name, value]) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {s.note && (
                <div className="docs-note">
                  <Info size={17} />
                  <span>
                    {s.note}
                    {edition === "archived" &&
                      (s.id === "provider" || s.id === "inspect") && (
                        <>
                          {" "}
                          <Link prefetch={false} href={url("devtools")}>
                            Open the current guide
                          </Link>
                        </>
                      )}
                  </span>
                </div>
              )}
            </section>
          ))}
          {slug === "installation" && (
            <div className="doc-pkgs">
              {topics
                .filter((t) => t.group === "Packages")
                .map((t) => (
                  <Link
                    prefetch={false}
                    href={url(t.slug, edition)}
                    key={t.slug}
                  >
                    @traceora/{t.slug}
                    <ArrowRight size={14} />
                  </Link>
                ))}
            </div>
          )}
          <footer>
            <nav aria-label="More guides">
              {topics[index - 1] && (
                <Link
                  prefetch={false}
                  href={url(topics[index - 1].slug, edition)}
                >
                  <small>Previous</small>
                  <ArrowLeft size={15} />
                  {topics[index - 1].title}
                </Link>
              )}
              {topics[index + 1] && (
                <Link
                  prefetch={false}
                  className="docs-next"
                  href={url(topics[index + 1].slug, edition)}
                >
                  <small>Next</small>
                  {topics[index + 1].title}
                  <ArrowRight size={15} />
                </Link>
              )}
            </nav>
            <a href={repo + "/issues/new"}>
              Report a docs issue <ArrowUpRight size={14} />
            </a>
          </footer>
        </main>
        <aside className="docs-side">
          <Toc
            key={slug + edition}
            sections={topic.sections.map(({ id, title }) => ({ id, title }))}
          />
          <div className="resources">
            {isPreview ? (
              <a href={repo + "/tree/main/docs"}>
                <BookOpen size={15} />
                Workspace guides
              </a>
            ) : (
              <>
                {" "}
                <a href={"https://www.npmjs.com/package/@traceora/" + npm}>
                  <Box size={15} />
                  View on npm
                  <ArrowUpRight size={13} />
                </a>
                <a href={repo + "/tree/main/packages/" + npm}>
                  <CircuitBoard size={15} />
                  Package source
                  <ArrowUpRight size={13} />
                </a>
              </>
            )}
            <Link prefetch={false} href={url("releases", edition)}>
              <History size={15} />
              Version guide
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}

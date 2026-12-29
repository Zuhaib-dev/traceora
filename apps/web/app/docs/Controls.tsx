"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Check,
  ChevronDown,
  Copy as CopyIcon,
  List,
  Menu as MenuIcon,
  Moon,
  Search as SearchIcon,
  Sun,
  X,
} from "lucide-react";

import type { Edition } from "./releases";
export function Versions({
  current,
  edition,
  previousLink,
  previousVersion,
  sharedAnchors,
  stableLink,
  archiveLink,
  releaseVersion,
  archiveVersion,
}: {
  current: string;
  edition: Edition;
  previousLink: string;
  previousVersion: string;
  sharedAnchors: string[];
  stableLink: string;
  archiveLink: string;
  releaseVersion: string;
  archiveVersion: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [anchor, setAnchor] = useState("");
  useEffect(() => {
    const sync = () =>
      setAnchor(
        document.getElementById(window.location.hash.slice(1))
          ? window.location.hash
          : "",
      );
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    const close = (event: Event) => {
      if (ref.current && !ref.current.contains(event.target as Node))
        ref.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
    };
  }, []);
  return (
    <details
      className="doc-versions"
      ref={ref}
      onKeyDown={(event) => {
        if (event.key === "Escape" && ref.current) {
          ref.current.open = false;
          ref.current.querySelector("summary")?.focus();
        }
      }}
    >
      <summary aria-label={"Select version, v" + current}>
        v{current}
        {edition !== "stable" ? " archived" : ""}
        <ChevronDown size={13} />
      </summary>
      <div
        onClick={() => {
          if (ref.current) ref.current.open = false;
        }}
      >
        <Link
          prefetch={false}
          href={
            stableLink + (sharedAnchors.includes(anchor.slice(1)) ? anchor : "")
          }
          aria-current={edition === "stable" ? "page" : undefined}
        >
          v{releaseVersion} · current{" "}
          {edition === "stable" && <Check size={15} />}
        </Link>
        <Link
          prefetch={false}
          href={
            previousLink +
            (sharedAnchors.includes(anchor.slice(1)) ? anchor : "")
          }
          aria-current={edition === "previous" ? "page" : undefined}
        >
          v{previousVersion} · previous{" "}
          {edition === "previous" && <Check size={15} />}
        </Link>
        <Link
          prefetch={false}
          href={
            archiveLink +
            (sharedAnchors.includes(anchor.slice(1)) ? anchor : "")
          }
          aria-current={edition === "archived" ? "page" : undefined}
        >
          v{archiveVersion} · archived{" "}
          {edition === "archived" && <Check size={15} />}
        </Link>
      </div>
    </details>
  );
}

export function Menu({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [mounted, setMounted] = useState(false);
  return (
    <>
      <button
        className="doc-menu"
        aria-label="Open navigation"
        onClick={() => {
          setMounted(true);
          ref.current?.showModal();
        }}
      >
        <MenuIcon size={20} />
      </button>
      <dialog
        className="docs-dialog drawer"
        aria-label="Browse guides"
        ref={ref}
        onClick={(e) => {
          if (e.target === ref.current || (e.target as Element).closest("a"))
            ref.current?.close();
        }}
      >
        <div>
          <button
            aria-label="Close navigation"
            onClick={() => ref.current?.close()}
          >
            <X size={19} />
          </button>
          {mounted && children}
        </div>
      </dialog>
    </>
  );
}

export function Theme() {
  const [light, setLight] = useState(false);
  useEffect(() => {
    try {
      setLight(localStorage.getItem("traceora-docs-theme") === "light");
    } catch {
      /* Storage may be unavailable in private browsing. */
    }
  }, []);
  useEffect(() => {
    const root = document.querySelector(".docs");
    root?.classList.toggle("docs-light", light);
  }, [light]);
  return (
    <button
      aria-label={light ? "Use dark theme" : "Use light theme"}
      onClick={() => {
        setLight(!light);
        try {
          localStorage.setItem("traceora-docs-theme", light ? "dark" : "light");
        } catch {
          /* Storage may be unavailable in private browsing. */
        }
      }}
    >
      {light ? <Moon size={18} /> : <Sun size={18} />}
    </button>
  );
}

type Result = { href: string; title: string; text: string };
export function Search({ edition }: { edition: Edition }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<Result[]>();
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState(0);
  const [shortcutLabel, setShortcutLabel] = useState("Ctrl K");
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setShortcutLabel("⌘ K");
  }, []);
  const terms = query.trim().toLowerCase().split(/\s+/);
  const matches = (index ?? []).filter((item) =>
    !query.trim()
      ? !item.href.includes("#")
      : terms.every((term) =>
          (item.title + " " + item.text).toLowerCase().includes(term),
        ),
  );
  const rank = (item: Result) =>
    terms.filter((t) => item.title.toLowerCase().includes(t)).length;
  const results = matches.sort((a, b) => rank(b) - rank(a));
  function open() {
    if (document.querySelector("dialog[open]")) return;
    setQuery("");
    setSelected(0);
    dialog.current?.showModal();
    input.current?.focus();
    if (index) return;
    setFailed(false);
    fetch("/search/" + edition)
      .then((res) => {
        if (!res.ok) throw Error();
        return res.json();
      })
      .then(setIndex)
      .catch(() => setFailed(true));
  }
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [index, edition]);
  useEffect(() => {
    dialog.current
      ?.querySelector("[data-selected=true]")
      ?.scrollIntoView({ block: "nearest" });
  }, [selected, query]);
  return (
    <>
      <button
        className="docs-search"
        onClick={open}
        aria-label="Search documentation"
      >
        <SearchIcon size={16} />
        <span>Search documentation</span>
        <kbd>{shortcutLabel}</kbd>
      </button>
      <dialog
        ref={dialog}
        className="docs-dialog search-dialog"
        aria-label="Search documentation"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div>
          <div className="search-field">
            <SearchIcon size={18} />
            <input
              ref={input}
              aria-label="Search guides"
              role="combobox"
              aria-expanded={true}
              aria-controls="results"
              aria-activedescendant={
                results.length ? "result-" + selected : undefined
              }
              placeholder={
                edition === "previous"
                  ? "Search v0.5.2 guides"
                  : "Search guides and APIs"
              }
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSelected(0);
              }}
              onKeyDown={(e) => {
                if (!results.length) return;
                if (e.key === "Enter")
                  dialog.current
                    ?.querySelector<HTMLAnchorElement>("[data-selected=true]")
                    ?.click();
                if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                  e.preventDefault();
                  setSelected(
                    (selected +
                      (e.key === "ArrowUp" ? -1 : 1) +
                      results.length) %
                      results.length,
                  );
                }
              }}
            />
            <button
              onClick={() => dialog.current?.close()}
              aria-label="Close search"
            >
              <X size={18} />
            </button>
          </div>
          <div id="results" role="listbox" aria-label="Search results">
            {!results.length && (
              <p role="status">
                {failed
                  ? "Search unavailable. Close and reopen to retry."
                  : index
                    ? "No results. Try a package name or an API."
                    : "Loading guides…"}
              </p>
            )}
            {results.map((r, i) => (
              <Link
                prefetch={false}
                key={r.href}
                href={r.href}
                role="option"
                id={"result-" + i}
                data-selected={i === selected}
                aria-selected={i === selected}
                onClick={() => dialog.current?.close()}
              >
                {r.title}
              </Link>
            ))}
          </div>
          <small>↑ ↓ Navigate · ↵ Open · Esc Close</small>
        </div>
      </dialog>
    </>
  );
}

export function Copy({ value }: { value: string }) {
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(""), 2000);
    return () => clearTimeout(timer);
  }, [status]);
  return (
    <button
      aria-label="Copy code"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setStatus("Copied");
        } catch {
          setStatus("Select code to copy");
        }
      }}
    >
      <span aria-live="polite">{status}</span>
      {status === "Copied" ? <Check size={16} /> : <CopyIcon size={15} />}
    </button>
  );
}

const commands = {
  npm: "npm install",
  pnpm: "pnpm add",
  yarn: "yarn add",
  bun: "bun add",
};
type Manager = keyof typeof commands;
export function Install({
  packages,
  dev,
}: {
  packages: string;
  dev?: boolean;
}) {
  const [manager, setManager] = useState<Manager>("npm");
  useEffect(() => {
    try {
      const saved = localStorage.getItem("traceora-manager");
      if (saved && Object.hasOwn(commands, saved)) setManager(saved as Manager);
    } catch {
      /* Storage may be unavailable in private browsing. */
    }
  }, []);
  const value = commands[manager] + (dev ? " -D " : " ") + packages;
  return (
    <div className="snippet install">
      <div>
        {(Object.keys(commands) as Manager[]).map((name) => (
          <button
            key={name}
            aria-pressed={manager === name}
            onClick={() => {
              setManager(name);
              try {
                localStorage.setItem("traceora-manager", name);
              } catch {
                /* Storage may be unavailable in private browsing. */
              }
            }}
          >
            {name}
          </button>
        ))}
        <Copy value={value} />
      </div>
      <pre tabIndex={0} aria-label="Install command">
        <span aria-hidden="true">$ </span>
        <code>{value}</code>
      </pre>
    </div>
  );
}

export function Toc({
  sections,
}: {
  sections: { id: string; title: string }[];
}) {
  const [active, setActive] = useState(sections[0].id);
  useEffect(() => {
    const elements = sections.map((s) => document.getElementById(s.id));
    const update = () => {
      const atEnd =
        scrollY > 0 &&
        Math.ceil(scrollY + innerHeight) >=
          document.documentElement.scrollHeight - 1;
      const current = atEnd
        ? elements.at(-1)
        : elements
            .filter((el) => el && el.getBoundingClientRect().top < 130)
            .at(-1);
      setActive(current?.id ?? sections[0].id);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [sections]);
  return (
    <nav aria-label="On this page">
      <h2>
        <List size={16} />
        On this page
      </h2>
      {sections.map((s) => (
        <a
          key={s.id}
          href={"#" + s.id}
          aria-current={s.id === active ? "location" : undefined}
        >
          {s.title}
        </a>
      ))}
    </nav>
  );
}

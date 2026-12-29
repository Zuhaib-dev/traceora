import { VirtualRows } from "./VirtualRows";
import { ResizeHandle } from "./ResizeHandle";
import {
  advance,
  bounds,
  preferences,
  defaults,
  type Preferences,
  type Snapshot,
} from "./workspace";
import { ConnectionBar } from "./ConnectionBar";
import React, { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Activity,
  ArrowDownToLine,
  Box,
  Check,
  CircleAlert,
  Database,
  FileUp,
  Globe,
  GripVertical,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Search,
  Settings2,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  TraceEvent,
  createDiagnosticReport,
  parseDiagnosticReport,
  MAX_REPORT_BYTES,
  analyzeInsights,
  type InsightRule,
  requestMocks,
} from "@traceora/core";
import { Session, readSession, writeSession } from "./session";
import {
  markdownReport,
  inView,
  type Group,
  Filter,
  filters,
  timeline,
  time,
  searchGroups,
} from "./timeline";
import { Inspector } from "./Inspector";
import { styles } from "./styles";

const icons = {
  All: Activity,
  Errors: CircleAlert,
  Network: Globe,
  State: Layers,
  React: Box,
  Perf: Zap,
};
type Point = { x: number; y: number };
type Layout = Preferences & {
  open: boolean;
  expanded: boolean;
  filter: Filter;
  panel?: Point;
  launcher?: Point;
};
function restore(key: string): Layout {
  const fallback: Layout = {
    ...defaults,
    open: false,
    expanded: false,
    filter: "All",
  };
  try {
    const raw = JSON.parse(readSession(key) ?? "null");
    const point = (v?: Point) =>
      v && Number.isFinite(v.x) && Number.isFinite(v.y) ? v : undefined;
    if (raw)
      return {
        ...preferences(raw),
        open: raw.open === true,
        expanded: raw.expanded === true,
        filter: filters.find((f) => f === raw.filter) ?? "All",
        panel: point(raw.panel),
        launcher: point(raw.launcher),
      };
  } catch {
    /* Ignore stale settings. */
  }
  return fallback;
}

type PanelProps = { session: Session; insights?: Session["insights"] };
export function DevtoolsHost({ session, insights }: PanelProps) {
  const [shadow, setShadow] = useState<ShadowRoot>();
  useEffect(() => {
    const host = document.createElement("div");
    host.setAttribute("data-traceora", "");
    document.body.appendChild(host);
    setShadow(host.attachShadow({ mode: "open" }));
    return () => host.remove();
  }, []);
  return shadow
    ? createPortal(
        <>
          <style>{styles}</style>
          <Panel session={session} insights={insights} />
        </>,
        shadow,
      )
    : null;
}

function Panel({ session, insights = session.insights }: PanelProps) {
  const { emitter } = session;
  const storage = session.key + ":layout";
  const [layout, setLayout] = useState(() => restore(storage));
  const { open, expanded, filter } = layout;
  const [remember, setRemember] = useState(session.remember);
  useEffect(() => {
    pin(undefined);
    setRemember(session.remember);
    setLive({ events: [] });
    setReport(undefined);
    setPaused(false);
    setDraft(undefined);
  }, [session]);
  const [view, setView] = useState("");
  const [query, setQuery] = useState("");
  const [live, setLive] = useState<Snapshot>({ events: [] });
  const [paused, setPaused] = useState(false);
  const [report, setReport] = useState<TraceEvent[]>();
  const [pinned, pin] = useState<Group>();
  const [format, setFormat] = useState<"JSON" | "Markdown">("JSON");
  const reviewedJSON = useRef<string>();
  const [draft, setDraft] = useState<string>();
  const [message, notify] = useState("");
  const [selection, select] = useState<string>();
  const [inspect, setInspect] = useState(false);
  const [settings, setSettings] = useState(false);
  const [stopped, setStopped] = useState(false);
  const shell = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!stopped) return;
    const before = emitter.enabled;
    emitter.enabled = false;
    return () => {
      emitter.enabled = before;
    };
  }, [emitter, stopped]);
  useEffect(() => {
    setStopped(false);
  }, [session]);
  useEffect(() => {
    if (!settings) return;
    const dismiss = (e: PointerEvent) => {
      if (
        !e
          .composedPath()
          .some(
            (el) =>
              el === settingsButton.current ||
              (el instanceof Element && el.matches(".settings")),
          )
      )
        setSettings(false);
    };
    document.addEventListener("pointerdown", dismiss, true);
    return () => document.removeEventListener("pointerdown", dismiss, true);
  }, [settings]);

  const [screen, setScreen] = useState({
    width: innerWidth,
    height: innerHeight,
  });
  const exportButton = useRef<HTMLButtonElement>(null);
  const reviewPanel = useRef<HTMLElement>(null);
  const reviewing = draft !== undefined;
  React.useLayoutEffect(() => {
    if (!reviewing) {
      reviewedJSON.current = undefined;
      return;
    }
    const button = exportButton.current;
    reviewPanel.current?.querySelector("select")?.focus();
    return () => button?.focus();
  }, [reviewing]);
  const upload = useRef<HTMLInputElement>(null);
  const drag = useRef<{ start: Point; origin: Point; moved: boolean }>();
  const events = report ?? live.events;
  const patch = (change: Partial<Layout>) =>
    setLayout((prev) => ({ ...prev, ...change }));
  useEffect(() => {
    writeSession(storage, JSON.stringify(layout));
  }, [layout, storage]);
  useEffect(() => {
    const resize = () => setScreen({ width: innerWidth, height: innerHeight });
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => notify(""), 4000);
    return () => clearTimeout(id);
  }, [message]);
  useEffect(() => {
    const watching = open && !paused && !report;
    let frame = 0;
    const refresh = () => {
      setLive((old) => advance(emitter, old));
      frame = 0;
    };
    if (watching) refresh();
    const stop = emitter.subscribeChanges((change) => {
      if (change.type === "clear") {
        pin(undefined);
        setLive({ events: [] });
        if (!report) {
          setDraft(undefined);
          select(undefined);
          setInspect(false);
        }
      }
      if (!watching) return;
      if (!frame) frame = requestAnimationFrame(refresh);
    });
    return () => {
      stop();
      cancelAnimationFrame(frame);
    };
  }, [open, paused, report, emitter]);
  const [muted, setMuted] = useState<InsightRule[]>([]);
  const [findingLimit, setFindingLimit] = useState(10);
  const findings = useMemo(
    () =>
      filter === "Perf"
        ? analyzeInsights(events, insights, {
            projectId: "local",
            sessionId: report ? "report" : "live",
            generation: report ? 0 : (live.cursor?.generation ?? 0),
          }).filter((f) => !muted.includes(f.ruleId))
        : [],
    [events, filter, insights, muted, report, live.cursor],
  );
  const groups = useMemo(
    () => timeline(events, new Set(findings.flatMap((f) => f.evidenceIds))),
    [events, findings],
  );
  const term = query.trim().toLowerCase();
  const match = searchGroups(term);
  const matchingEvidence = new Set(
    !term || !findings.length
      ? []
      : groups.filter((g) => match(g)).flatMap((g) => g.items.map((e) => e.id)),
  );
  const visibleFindings = findings.filter(
    (f) =>
      [f.title, f.ruleId, f.detail, f.remediation, f.severity, f.confidence]
        .join(" ")
        .toLowerCase()
        .includes(term) || f.evidenceIds.some((id) => matchingEvidence.has(id)),
  );
  const visibleIds = new Set(visibleFindings.flatMap((f) => f.evidenceIds));
  const matches = groups.filter(
    (g) =>
      (filter === "All" || g.categories.has(filter)) &&
      (!view || g.items.some((e) => inView(e, view))) &&
      (match(g) || g.items.some((e) => visibleIds.has(e.id))),
  );
  const current =
    matches.find((g) => g.items.some((e) => e.id === selection)) ?? matches[0];
  const focusEvent =
    current?.items.find((e) => e.id === selection) ??
    (view ? current?.items.find((e) => inView(e, view)) : undefined) ??
    current?.main;
  const big = open && expanded;
  const floating = layout.dock === "float";
  const bottom = layout.dock === "bottom";
  const { width, height, x, y } = open
    ? bounds(layout, screen)
    : bounds(
        {
          ...defaults,
          width: 46,
          height: 46,
          panel: layout.launcher,
          expanded: false,
        },
        screen,
      );
  const splitMin = Math.max(30, Math.ceil(22000 / width));
  const splitMax = Math.min(65, 100 - Math.ceil(29000 / width));
  const split = Math.min(splitMax, Math.max(splitMin, layout.split));
  React.useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [filter, query, report, view]);
  function back() {
    setInspect(false);
    requestAnimationFrame(() => {
      const el = list.current;
      if (!el) return;
      const index = matches.findIndex((g) => g === current);
      const rows = el.querySelector<HTMLElement>(".virtual");
      if (rows && index >= 0 && !el.querySelector(".row[aria-pressed=true]"))
        el.scrollTop = rows.offsetTop + index * 58;
      requestAnimationFrame(() =>
        el
          .querySelector<HTMLButtonElement>(".row[aria-pressed=true]")
          ?.focus({ preventScroll: true }),
      );
    });
  }
  function close() {
    setSettings(false);
    patch({ open: false });
    requestAnimationFrame(() =>
      shell.current?.querySelector<HTMLButtonElement>(".launcher")?.focus(),
    );
  }
  const pointer = {
    onPointerDown: (event: React.PointerEvent) => {
      if (big || (open && !floating) || event.button !== 0) return;
      drag.current = {
        start: { x: event.clientX, y: event.clientY },
        origin: { x, y },
        moved: false,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: React.PointerEvent) => {
      const d = drag.current;
      if (!d || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
      const dx = event.clientX - d.start.x,
        dy = event.clientY - d.start.y;
      if (Math.abs(dx) + Math.abs(dy) < 4 && !d.moved) return;
      d.moved = true;
      patch({
        [open ? "panel" : "launcher"]: {
          x: d.origin.x + dx,
          y: d.origin.y + dy,
        },
      });
    },
  };
  function reset() {
    setView("");
    setQuery("");
    select(undefined);
    setInspect(false);
    setFindingLimit(10);
    patch({ filter: "All" });
  }
  function review() {
    setFormat("JSON");
    const data = createDiagnosticReport(events, { maxEvents: 5000 });
    const pretty = JSON.stringify(data, null, 2);
    setDraft(
      new TextEncoder().encode(pretty).length > MAX_REPORT_BYTES
        ? JSON.stringify(data)
        : pretty,
    );
  }
  function download() {
    try {
      if (!draft || new TextEncoder().encode(draft).length > MAX_REPORT_BYTES)
        throw new Error("Check report size");
      const parsed =
        format === "JSON" ? parseDiagnosticReport(draft) : undefined;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([parsed ? JSON.stringify(parsed) : draft], {
          type: parsed ? "application/json" : "text/markdown",
        }),
      );
      a.download = "traceora-" + Date.now() + (parsed ? ".json" : ".md");
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      setDraft(undefined);
      notify(
        parsed ? "Saved " + parsed.eventCount + " events" : "Saved Markdown",
      );
    } catch (err) {
      notify((err as Error).message);
    }
  }
  async function load(file?: File) {
    if (!file) return;
    try {
      if (file.size > MAX_REPORT_BYTES) throw new Error("Report exceeds 2 MiB");
      setReport(parseDiagnosticReport(await file.text()).events);
      reset();
      setPaused(false);
    } catch (err) {
      notify((err as Error).message);
    }
  }
  function go(id: string) {
    select(id);
    if (!inspect && width < 620)
      requestAnimationFrame(() =>
        shell.current?.querySelector<HTMLButtonElement>(".back")?.focus(),
      );
    setInspect(true);
  }
  return (
    <div
      ref={shell}
      className="shell"
      data-theme={layout.theme}
      data-dock={layout.dock}
      data-fixed={big || !floating}
      style={{ left: big ? 8 : x, top: big ? 8 : y, width, height }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (!open) return;
        if (e.key === "Escape") {
          e.preventDefault();
          if (draft !== undefined) setDraft(undefined);
          else if (settings) {
            setSettings(false);
            settingsButton.current?.focus();
          } else if (inspect && width < 620) back();
          else if (e.target === search.current && query) setQuery("");
          else close();
        } else if (draft === undefined && !settings) {
          if (
            e.target === search.current &&
            (e.key === "ArrowDown" || e.key === "Enter")
          ) {
            e.preventDefault();
            if (inspect && width < 620) {
              back();
              return;
            }
            list.current
              ?.querySelector<HTMLButtonElement>('.row[tabindex="0"]')
              ?.focus();
          } else if (
            (e.key === "/" &&
              !(e.target as Element).matches("input,textarea,select")) ||
            ((e.ctrlKey || e.metaKey) && e.key === "k")
          ) {
            e.preventDefault();
            search.current?.select();
          }
        }
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {!open ? (
        <button
          className="launcher"
          title="Open Traceora DevTools"
          aria-label="Open Traceora DevTools"
          {...pointer}
          onClick={(e) => {
            if (!drag.current?.moved || e.detail === 0) {
              patch({ open: true });
              requestAnimationFrame(() =>
                shell.current
                  ?.querySelector<HTMLElement>(".panel")
                  ?.focus({ preventScroll: true }),
              );
            }
          }}
        >
          <Activity />
        </button>
      ) : (
        <section tabIndex={-1} className="panel" aria-label="Traceora DevTools">
          <header className="line">
            <div className="brand" {...pointer}>
              <GripVertical />
              <Activity />
              <b>Traceora</b>
            </div>
            <span
              className="status"
              data-idle={!!report || paused || stopped}
              title={paused ? "Display paused. Capture continues." : undefined}
            >
              {report
                ? "Report"
                : stopped
                  ? "Stopped"
                  : paused
                    ? "Paused"
                    : "Live"}
            </span>
            <div className="grow" />
            {report ? (
              <button
                onClick={() => {
                  setReport(undefined);
                  reset();
                }}
              >
                Go live
              </button>
            ) : (
              <>
                <button
                  title={paused ? "Resume timeline" : "Pause timeline"}
                  disabled={stopped}
                  onClick={() => setPaused(!paused)}
                >
                  {paused ? <Play /> : <Pause />}
                </button>
                <button
                  title="Clear history"
                  onClick={() => {
                    pin(undefined);
                    emitter.clear();
                    setLive({ events: [] });
                    setQuery("");
                    select(undefined);
                    setInspect(false);
                    notify("History cleared");
                  }}
                >
                  <Trash2 />
                </button>
              </>
            )}
            <button title="Open report" onClick={() => upload.current?.click()}>
              <FileUp />
            </button>
            <input
              type="file"
              hidden
              ref={upload}
              accept=".json"
              onChange={(e) => {
                void load(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button
              ref={exportButton}
              title="Review and export"
              disabled={!events.length}
              onClick={review}
            >
              <ArrowDownToLine />
            </button>
            <button
              ref={settingsButton}
              title="Panel settings"
              aria-expanded={settings}
              onClick={() => setSettings(!settings)}
            >
              <Settings2 />
            </button>
            {settings && (
              <section
                className="settings"
                aria-label="Panel settings"
                onBlur={(e) => {
                  if (
                    e.relatedTarget &&
                    !e.currentTarget.contains(e.relatedTarget as Node) &&
                    e.relatedTarget !== settingsButton.current
                  )
                    setSettings(false);
                }}
              >
                <strong>Workspace</strong>
                <label>
                  Dock position
                  <select
                    value={layout.dock}
                    onChange={(e) =>
                      patch({
                        dock: e.target.value as Preferences["dock"],
                        expanded: false,
                      })
                    }
                  >
                    <option value="float">Floating</option>
                    <option value="left">Left</option>
                    <option value="right">Right</option>
                    <option value="bottom">Bottom</option>
                  </select>
                </label>
                <label>
                  Color theme
                  <select
                    value={layout.theme}
                    onChange={(e) =>
                      patch({ theme: e.target.value as Preferences["theme"] })
                    }
                  >
                    <option value="dark">Dark</option>
                    <option value="light">Light</option>
                    <option value="system">System</option>
                  </select>
                </label>
                <button
                  onClick={() =>
                    patch({
                      ...defaults,
                      theme: layout.theme,
                      panel: undefined,
                      expanded: false,
                    })
                  }
                >
                  Reset layout
                </button>
                {!report && (
                  <>
                    <button
                      onClick={() => {
                        setPaused(false);
                        setStopped(!stopped);
                      }}
                    >
                      {stopped ? "Start capture" : "Stop capture"}
                    </button>
                    <small>
                      Pause freezes the view. Stopping capture skips new events
                      and bypasses network mocks.
                    </small>
                  </>
                )}
                <small>
                  Press / to search. Try <code>method:POST status:4xx</code> or
                  filter by type, trace or id.
                </small>
                <small>
                  Use ↑ ↓ to move, Enter to inspect and Esc to return.
                </small>
              </section>
            )}
            <button
              className="expand"
              title={expanded ? "Restore panel" : "Expand panel"}
              onClick={() => patch({ expanded: !expanded })}
            >
              {expanded ? <Minimize2 /> : <Maximize2 />}
            </button>
            <button title="Close Traceora" onClick={close}>
              <X />
            </button>
          </header>
          {!report && session.connection && (
            <ConnectionBar connection={session.connection} />
          )}
          <div className="filters">
            <nav>
              {filters.map((f) => (
                <button
                  key={f}
                  aria-pressed={filter === f}
                  onClick={() => {
                    setView("");
                    patch({ filter: f });
                    setInspect(false);
                    setFindingLimit(10);
                  }}
                >
                  {f}
                </button>
              ))}
            </nav>
            <select
              aria-label="Inspector view"
              value={view}
              onChange={(e) => {
                setView(e.target.value);
                patch({ filter: "All" });
                select(undefined);
                setInspect(false);
              }}
            >
              <option value="">All types</option>
              <option value="cache">Query cache</option>
              <option value="stores">Store changes</option>
              <option value="DATABASE_QUERY">Database</option>
              <option value="CONSOLE_">Console</option>
              <option value="WEB_VITALS">Web vitals</option>
              <option value="COMPONENT_RENDER">Renders</option>
            </select>
            <label className="search">
              <Search />
              <input
                ref={search}
                type="search"
                aria-label="Search events"
                placeholder="Search events or status:4xx"
                value={query}
                onChange={(e) => {
                  setFindingLimit(10);
                  setQuery(e.target.value);
                  setInspect(false);
                }}
              />
            </label>
          </div>
          <div
            className="body"
            style={{ "--split": split + "%" } as React.CSSProperties}
            data-detail={inspect && !!current}
          >
            <div ref={list} className="list">
              {filter === "Perf" && (
                <div className="insight-count">
                  {visibleFindings.length}{" "}
                  {visibleFindings.length === 1 ? "finding" : "findings"}
                  {!!muted.length && (
                    <button onClick={() => setMuted([])}>
                      Restore {muted.length} muted
                    </button>
                  )}
                </div>
              )}
              {visibleFindings.slice(0, findingLimit).map((f) => (
                <div
                  className="insight"
                  key={
                    f.ruleId +
                    ":" +
                    f.evidenceIds[0] +
                    ":" +
                    f.evidenceIds.at(-1)
                  }
                >
                  <button
                    className="finding"
                    data-level={f.severity}
                    onClick={() => {
                      go(f.evidenceIds[0]);
                    }}
                  >
                    <b>{f.title}</b>
                    <small>
                      {f.severity} · {f.confidence} · {f.evidenceIds.length}{" "}
                      {f.evidenceIds.length === 1 ? "event" : "events"}
                    </small>
                    <span>{f.detail}</span>
                    <span>{f.remediation}</span>
                  </button>
                  <div className="evidence">
                    {f.evidenceIds.length > 1 && (
                      <select
                        aria-label={"Evidence for " + f.title}
                        value={
                          selection && f.evidenceIds.includes(selection)
                            ? selection
                            : ""
                        }
                        onChange={(e) => go(e.target.value)}
                      >
                        <option value="" disabled>
                          Inspect evidence
                        </option>
                        {f.evidenceIds.map((id, i) => (
                          <option key={id} value={id}>
                            {i + 1} · {id.slice(0, 12)}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      title={"Mute " + f.title + " until reload"}
                      onClick={() => setMuted((old) => [...old, f.ruleId])}
                    >
                      Mute rule
                    </button>
                  </div>
                </div>
              ))}
              {visibleFindings.length > findingLimit && (
                <button
                  className="more"
                  onClick={() => setFindingLimit((n) => n + 10)}
                >
                  Show more findings
                </button>
              )}
              <VirtualRows
                items={matches}
                active={current}
                height={58}
                name="Event groups"
              >
                {(g) => {
                  const Icon =
                    g.main.type === "DATABASE_QUERY" ? Database : icons[g.kind];
                  return (
                    <button
                      key={g.id}
                      className="row"
                      data-kind={g.kind}
                      aria-pressed={current === g}
                      onClick={() =>
                        go(
                          (view
                            ? g.items.find((e) => inView(e, view))
                            : undefined
                          )?.id ?? g.main.id,
                        )
                      }
                      title={g.title}
                    >
                      <Icon />
                      <span>
                        <strong>{g.title}</strong>
                        <small>
                          {g.items.length > 1
                            ? g.items.length + " events"
                            : g.root.type
                                .replaceAll("_", " ")
                                .toLowerCase()}{" "}
                          {g.status && (
                            <span className="http">HTTP {g.status}</span>
                          )}
                        </small>
                      </span>
                      <span>
                        <code>{g.elapsed ? time(g.elapsed) : ""}</code>
                        <small>
                          {new Date(g.stamp).toLocaleTimeString("en-GB")}
                        </small>
                      </span>
                    </button>
                  );
                }}
              </VirtualRows>
              {!current && (
                <div className="empty">
                  <Search />
                  {filter === "Perf" && !term && events.length
                    ? "No findings or performance signals"
                    : events.length
                      ? "No matching events"
                      : report
                        ? "This report has no events"
                        : stopped
                          ? "Capture stopped"
                          : paused
                            ? "Display paused"
                            : "Waiting for events"}
                  {!!events.length && (
                    <button onClick={reset}>Reset filters</button>
                  )}
                </div>
              )}
            </div>
            {width >= 620 && (
              <ResizeHandle
                label="Event list width"
                axis="x"
                percent
                value={split}
                min={splitMin}
                max={splitMax}
                change={(split) => patch({ split })}
              />
            )}
            {current ? (
              <Inspector
                key={current.id}
                group={current}
                pinned={pinned}
                pin={pin}
                selected={focusEvent?.id}
                select={go}
                back={back}
                notify={notify}
                offline={!!report || stopped}
              />
            ) : (
              <div className="empty">
                <Activity />
                Select an event to see its details
              </div>
            )}
          </div>
          <footer className="line">
            <span>
              {matches.length} {matches.length === 1 ? "group" : "groups"} ·{" "}
              {events.length} {events.length === 1 ? "event" : "events"}
            </span>
            <div className="grow" />
            {!report && Object.keys(requestMocks()).length > 0 && (
              <button
                title="Clear mocks"
                onClick={() => {
                  for (const k of Object.keys(requestMocks()))
                    delete requestMocks()[k];
                  notify("Mocks cleared");
                }}
              >
                Clear mocks
              </button>
            )}
            {!report && session.permitted && (
              <label title="Keep recent event summaries across reloads in this tab">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => {
                    session.setRemember(e.target.checked);
                    setRemember(e.target.checked);
                  }}
                />
                Preserve log
              </label>
            )}
          </footer>
          {!big && !bottom && screen.width > 336 && (
            <ResizeHandle
              axis="x"
              label="Panel width"
              min={320}
              max={screen.width - 16}
              value={width}
              direction={layout.dock === "left" ? 1 : -1}
              change={(n) =>
                patch(
                  floating
                    ? { width: n, panel: { x: x + width - n, y } }
                    : { side: n },
                )
              }
            />
          )}
          {!big && (floating || bottom) && screen.height > 296 && (
            <ResizeHandle
              axis="y"
              label="Panel height"
              min={280}
              max={screen.height - 16}
              value={height}
              direction={-1}
              change={(n) =>
                patch(
                  bottom
                    ? { bottom: n }
                    : { height: n, panel: { x, y: y + height - n } },
                )
              }
            />
          )}
          {draft !== undefined && (
            <section
              className="review"
              role="dialog"
              aria-label="Review report"
              ref={reviewPanel}
              onKeyDown={(e) => {
                if (e.key !== "Tab") return;
                const first = e.currentTarget.querySelector("select");
                const last =
                  e.currentTarget.querySelector<HTMLButtonElement>(".primary");
                if (e.shiftKey && e.target === first) {
                  e.preventDefault();
                  last?.focus();
                } else if (!e.shiftKey && e.target === last) {
                  e.preventDefault();
                  first?.focus();
                }
              }}
            >
              <strong>Review report</strong>
              <span>Check for private data before sharing.</span>
              <select
                aria-label="Report format"
                value={format}
                onChange={(e) => {
                  if (e.target.value === "JSON") {
                    setDraft(reviewedJSON.current);
                    setFormat("JSON");
                    return;
                  }
                  try {
                    reviewedJSON.current = draft;
                    setDraft(
                      markdownReport(parseDiagnosticReport(draft).events),
                    );
                    setFormat("Markdown");
                  } catch {
                    notify("Check the JSON before converting");
                  }
                }}
              >
                <option>JSON</option>
                <option>Markdown</option>
              </select>
              <textarea
                aria-label={"Report " + format}
                value={draft}
                spellCheck={false}
                onChange={(e) => setDraft(e.target.value)}
              />
              <div className="tools">
                <button onClick={() => setDraft(undefined)}>Cancel</button>
                <button className="primary" onClick={download}>
                  <Check />
                  Download {format}
                </button>
              </div>
            </section>
          )}
          {message && (
            <button role="status" className="notice" onClick={() => notify("")}>
              {message}
              <X />
            </button>
          )}
        </section>
      )}
    </div>
  );
}

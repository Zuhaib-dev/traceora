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
import { Filter, filters, timeline, time } from "./timeline";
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
type Layout = {
  open: boolean;
  expanded: boolean;
  filter: Filter;
  panel?: Point;
  launcher?: Point;
};
function restore(key: string): Layout {
  const defaults: Layout = { open: false, expanded: false, filter: "All" };
  try {
    const raw = JSON.parse(readSession(key) ?? "null");
    const point = (v?: Point) =>
      v && Number.isFinite(v.x) && Number.isFinite(v.y) ? v : undefined;
    if (raw)
      return {
        open: raw.open === true,
        expanded: raw.expanded === true,
        filter: filters.find((f) => f === raw.filter) ?? "All",
        panel: point(raw.panel),
        launcher: point(raw.launcher),
      };
  } catch {
    /* Ignore stale settings. */
  }
  return defaults;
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
    setRemember(session.remember);
    setLive([]);
    setReport(undefined);
    setPaused(false);
    setDraft(undefined);
  }, [session]);
  const [query, setQuery] = useState("");
  const [live, setLive] = useState<TraceEvent[]>([]);
  const [paused, setPaused] = useState(false);
  const [report, setReport] = useState<TraceEvent[]>();
  const [draft, setDraft] = useState<string>();
  const [message, notify] = useState("");
  const [selection, select] = useState<string>();
  const [inspect, setInspect] = useState(false);
  const [limit, setLimit] = useState(100);
  const [screen, setScreen] = useState({
    width: innerWidth,
    height: innerHeight,
  });
  const upload = useRef<HTMLInputElement>(null);
  const drag = useRef<{ start: Point; origin: Point; moved: boolean }>();
  const events = report ?? live;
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
    if (!open || paused || report) return;
    let frame = 0;
    const refresh = () => {
      setLive(emitter.getAll());
      frame = 0;
    };
    refresh();
    const stop = emitter.subscribe(() => {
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
            generation: report ? 0 : emitter.revision.generation,
          }).filter((f) => !muted.includes(f.ruleId))
        : [],
    [events, filter, insights, muted, report, emitter],
  );
  const groups = useMemo(
    () => timeline(events, new Set(findings.flatMap((f) => f.evidenceIds))),
    [events, findings],
  );
  const term = query.trim().toLowerCase();
  const matchingEvidence = new Set(
    !term || !findings.length
      ? []
      : groups
          .filter((g) => g.search.includes(term))
          .flatMap((g) => g.items.map((e) => e.id)),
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
      (g.search.includes(term) || g.items.some((e) => visibleIds.has(e.id))),
  );
  const current =
    matches.find((g) => g.items.some((e) => e.id === selection)) ?? matches[0];
  const position = open ? layout.panel : layout.launcher;
  const big = open && expanded;
  const width = open
    ? Math.min(screen.width - 16, big ? screen.width - 16 : 810)
    : 46;
  const height = open
    ? Math.min(screen.height - 16, big ? screen.height - 16 : 524)
    : 46;
  const x = Math.max(
    8,
    Math.min(
      position?.x ?? screen.width - width - 18,
      screen.width - width - 8,
    ),
  );
  const y = Math.max(
    8,
    Math.min(
      position?.y ?? screen.height - height - 18,
      screen.height - height - 8,
    ),
  );
  const pointer = {
    onPointerDown: (event: React.PointerEvent) => {
      if (big || event.button !== 0) return;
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
    setQuery("");
    select(undefined);
    setInspect(false);
    setLimit(100);
    patch({ filter: "All" });
  }
  function review() {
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
      const parsed = parseDiagnosticReport(draft);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(parsed)], { type: "application/json" }),
      );
      a.download = "traceora-" + Date.now() + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      setDraft(undefined);
      notify("Saved " + parsed.eventCount + " events");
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
    setInspect(true);
  }
  return (
    <div
      className="shell"
      style={{ left: big ? 8 : x, top: big ? 8 : y, width, height }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          if (draft !== undefined) setDraft(undefined);
          else if (inspect && width < 620) setInspect(false);
          else patch({ open: false });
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
            if (!drag.current?.moved || e.detail === 0) patch({ open: true });
          }}
        >
          <Activity />
        </button>
      ) : (
        <section className="panel" aria-label="Traceora DevTools">
          <header className="line">
            <div className="brand" {...pointer}>
              <GripVertical />
              <Activity />
              <b>Traceora</b>
            </div>
            <span className="status" data-idle={!!report || paused}>
              {report ? "Report" : paused ? "Paused" : "Live"}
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
                  onClick={() => setPaused(!paused)}
                >
                  {paused ? <Play /> : <Pause />}
                </button>
                <button
                  title="Clear history"
                  onClick={() => {
                    emitter.clear();
                    setLive([]);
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
              title="Review and export"
              disabled={!events.length}
              onClick={review}
            >
              <ArrowDownToLine />
            </button>
            <button
              className="expand"
              title={expanded ? "Restore panel" : "Expand panel"}
              onClick={() => patch({ expanded: !expanded })}
            >
              {expanded ? <Minimize2 /> : <Maximize2 />}
            </button>
            <button
              title="Close Traceora"
              onClick={() => patch({ open: false })}
            >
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
                    patch({ filter: f });
                    setInspect(false);
                    setLimit(100);
                    setFindingLimit(10);
                  }}
                >
                  {f}
                </button>
              ))}
            </nav>
            <label className="search">
              <Search />
              <input
                type="search"
                aria-label="Search events"
                placeholder="Search events"
                value={query}
                onChange={(e) => {
                  setFindingLimit(10);
                  setQuery(e.target.value);
                  setInspect(false);
                  setLimit(100);
                }}
              />
            </label>
          </div>
          <div className="body" data-detail={inspect && !!current}>
            <div className="list">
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
              {matches.slice(0, limit).map((g) => {
                const Icon =
                  g.main.type === "DATABASE_QUERY" ? Database : icons[g.kind];
                return (
                  <button
                    key={g.id}
                    className="row"
                    data-kind={g.kind}
                    aria-pressed={current === g}
                    onClick={() => go(g.main.id)}
                    title={g.title}
                  >
                    <Icon />
                    <span>
                      <strong>{g.title}</strong>
                      <small>
                        {g.items.length > 1
                          ? g.items.length + " events"
                          : g.root.type.replaceAll("_", " ").toLowerCase()}{" "}
                        {g.status ? " / HTTP " + g.status : ""}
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
              })}
              {matches.length > limit && (
                <button className="more" onClick={() => setLimit(limit + 100)}>
                  Show more
                </button>
              )}
              {!current && (
                <div className="empty">
                  <Search />
                  {filter === "Perf" && !term && events.length
                    ? "No findings or performance signals"
                    : events.length
                      ? "No matching events"
                      : "Waiting for events"}
                  {!!events.length && (
                    <button onClick={reset}>Reset filters</button>
                  )}
                </div>
              )}
            </div>
            {current ? (
              <Inspector
                key={current.id}
                group={current}
                selected={selection}
                select={go}
                back={() => setInspect(false)}
                notify={notify}
                offline={!!report}
              />
            ) : (
              <div className="empty">
                <Activity />
                No event selected
              </div>
            )}
          </div>
          <footer className="line">
            <span>
              {matches.length} groups · {events.length} events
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
          {draft !== undefined && (
            <section className="review" aria-label="Review report">
              <strong>Review report</strong>
              <span>Check for private data before sharing.</span>
              <textarea
                aria-label="Report JSON"
                value={draft}
                spellCheck={false}
                onChange={(e) => setDraft(e.target.value)}
              />
              <div className="tools">
                <button onClick={() => setDraft(undefined)}>Cancel</button>
                <button className="primary" onClick={download}>
                  <Check />
                  Download JSON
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

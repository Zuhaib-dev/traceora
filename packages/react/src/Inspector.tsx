import { Details, Comparison } from "./Details";
import { VirtualRows } from "./VirtualRows";
import React, { useState } from "react";
import {
  CodeXml,
  Copy,
  RotateCcw,
  FlaskConical,
  ArrowLeft,
  Check,
  ExternalLink,
} from "lucide-react";
import { isLiveRequest, requestMocks, TraceEvent } from "@traceora/core";
import { readSession, writeSession } from "./session";
import { category, duration, Group, label, time } from "./timeline";

type Notify = (message: string) => void;
function RequestActions({
  event,
  notify,
}: {
  event: TraceEvent;
  notify: Notify;
}) {
  const m = event.metadata;
  const url = String(m?.url);
  const method = String(m?.method).toUpperCase();
  const key = method + " " + url;
  const mocks = requestMocks();
  const mock = mocks[key];
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState(mock?.status ?? 500);
  const [body, setBody] = useState(
    JSON.stringify(mock?.body ?? { error: "Simulated failure" }, null, 2),
  );
  const [delay, setDelay] = useState(mock?.delayMs ?? 0);
  const [simulate, setSimulate] = useState(mock?.offline ?? false);
  const [busy, setBusy] = useState(false);
  const replay = m?.replayConfig as
    { body?: string; contentType?: string; incomplete?: boolean } | undefined;
  async function repeat() {
    if (
      !replay ||
      replay.incomplete ||
      !url.startsWith(location.origin + "/") ||
      !window.confirm(
        "Send " + key + " again? This may change application data.",
      )
    )
      return;
    setBusy(true);
    try {
      const res = await fetch(url, {
        method,
        mode: "same-origin",
        redirect: "error",
        body: replay.body,
        headers: replay.contentType
          ? { "content-type": replay.contentType }
          : {},
      });
      notify("Replay returned HTTP " + res.status);
    } catch {
      notify("Replay failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="tools">
        <button onClick={() => setEditing(!editing)}>
          <FlaskConical />
          {mock ? "Edit mock" : "Mock"}
        </button>
        {mock && (
          <button
            onClick={() => {
              delete mocks[key];
              setEditing(false);
              notify("Mock removed");
            }}
          >
            Remove mock
          </button>
        )}
        {replay &&
          !replay.incomplete &&
          url.startsWith(location.origin + "/") && (
            <button disabled={busy} onClick={repeat}>
              <RotateCcw />
              {busy ? "Sending" : "Replay"}
            </button>
          )}
      </div>
      {editing && (
        <form
          className="mock"
          onSubmit={(e) => {
            e.preventDefault();
            try {
              mocks[key] = {
                status,
                body: simulate ? null : JSON.parse(body),
                delayMs: delay,
                offline: simulate,
              };
              setEditing(false);
              notify("Mock active for " + key);
            } catch {
              notify("Invalid JSON in mock response");
            }
          }}
        >
          <label>
            Preset{" "}
            <select
              aria-label="Mock preset"
              defaultValue={simulate ? "offline" : "custom"}
              onChange={(e) => {
                const v = e.target.value;
                setSimulate(v === "offline");
                if (v === "custom" || v === "offline") return;
                setStatus(Number(v));
                setBody(
                  v === "200"
                    ? '{"ok":true}'
                    : v === "429"
                      ? '{"error":"Rate limited"}'
                      : '{"error":"Unavailable"}',
                );
              }}
            >
              <option value="custom">Custom</option>
              <option value="200">Success</option>
              <option value="429">Rate limit</option>
              <option value="503">Unavailable</option>
              <option value="offline">Offline</option>
            </select>
          </label>
          <label>
            Delay (ms){" "}
            <input
              type="number"
              min={0}
              max={30000}
              value={delay}
              onChange={(e) => setDelay(Number(e.target.value))}
            />
          </label>
          <small>
            Applies to fetch requests for this method and path, including all
            query variants.
          </small>
          <label>
            HTTP status{" "}
            <input
              type="number"
              value={status || ""}
              min={200}
              max={599}
              required
              onChange={(e) => setStatus(Number(e.target.value))}
            />
          </label>
          <textarea
            disabled={simulate}
            maxLength={8192}
            aria-label="Mock response JSON"
            spellCheck={false}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <div className="tools">
            <button className="primary">
              <Check />
              Apply mock
            </button>
            <button type="button" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </>
  );
}

function SourceAction({
  event,
  notify,
}: {
  event: TraceEvent;
  notify: Notify;
}) {
  const [editor, setEditor] = useState(
    () => readSession("traceora:1:editor") ?? "",
  );
  const frames = event.metadata?.frames;
  const frame = Array.isArray(frames)
    ? frames.find(
        (f) =>
          typeof f?.fileName === "string" &&
          !/node_modules|react-dom/.test(f.fileName),
      )
    : null;
  if (!frame) return null;
  const path = frame.fileName
    .replace(/^https?:\/\/[^/]+\/?/, "")
    .split(/[?#]/)[0];
  const source =
    path +
    ":" +
    (Number(frame.lineNumber) || 1) +
    ":" +
    (Number(frame.columnNumber) || 1);
  return (
    <div className="tools">
      <select
        aria-label="Preferred editor"
        value={editor}
        onChange={(e) => {
          setEditor(e.target.value);
          writeSession("traceora:1:editor", e.target.value);
        }}
      >
        <option value="">Auto detect</option>
        <option value="cursor">Cursor</option>
        <option value="antigravity-ide">Antigravity IDE</option>
        <option value="code">VS Code</option>
        <option value="code-insiders">VS Code Insiders</option>
        <option value="windsurf">Windsurf</option>
        <option value="codium">VSCodium</option>
        <option value="zed">Zed</option>
        <option value="webstorm">WebStorm</option>
        <option value="idea">IntelliJ IDEA</option>
        <option value="subl">Sublime Text</option>
      </select>
      <button
        className="source"
        title={source}
        onClick={async () => {
          try {
            const response = await fetch(
              "/__open-in-editor?file=" +
                encodeURIComponent(source) +
                (editor ? "&editor=" + encodeURIComponent(editor) : ""),
            );
            const data = await response.json();
            notify(
              response.ok && data.opened
                ? "Editor requested"
                : data.error || "Editor unavailable",
            );
          } catch {
            notify("Editor unavailable. Check the Traceora Vite plugin.");
          }
        }}
      >
        <CodeXml />
        Open in editor <ExternalLink />
      </button>
    </div>
  );
}

function StateChanges({ metadata }: { metadata: TraceEvent["metadata"] }) {
  const before = metadata?.prevState,
    after = metadata?.nextState;
  if (
    !before ||
    !after ||
    typeof before !== "object" ||
    typeof after !== "object"
  )
    return null;
  const keys = Array.from(
    new Set([...Object.keys(before), ...Object.keys(after)]),
  );
  return (
    <>
      {keys.map((k) => {
        const old = JSON.stringify((before as Record<string, unknown>)[k]);
        const next = JSON.stringify((after as Record<string, unknown>)[k]);
        return old === next ? null : (
          <div className="change" key={k}>
            <b>{k}</b>
            <del>{old ?? "undefined"}</del>
            <ins>{next ?? "undefined"}</ins>
          </div>
        );
      })}
    </>
  );
}

export function Inspector({
  group,
  pinned,
  pin,
  selected,
  select,
  back,
  offline,
  notify,
}: {
  group: Group;
  pinned?: Group;
  pin: (g?: Group) => void;
  selected?: string;
  select: (id: string) => void;
  back: () => void;
  offline: boolean;
  notify: Notify;
}) {
  const event = group.items.find((e) => e.id === selected) ?? group.main;
  const start = Math.min(...group.items.map((e) => e.timestamp - duration(e)));
  const span = Math.max(1, ...group.items.map((e) => e.timestamp - start));
  const details = JSON.stringify(event.metadata ?? {}, null, 2);
  return (
    <section className="inspector" tabIndex={-1} aria-label="Event details">
      <div className="line heading">
        <button className="back" title="Back to events" onClick={back}>
          <ArrowLeft />
        </button>
        <strong title={group.title}>{group.title}</strong>
        {!pinned && (
          <button title="Pin group for comparison" onClick={() => pin(group)}>
            Pin
          </button>
        )}
        <button
          title="Copy event JSON"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(
                JSON.stringify(event, null, 2),
              );
              notify("Event copied");
            } catch {
              notify("Clipboard unavailable");
            }
          }}
        >
          <Copy />
        </button>
      </div>
      {pinned && (
        <Comparison base={pinned} current={group} clear={() => pin()} />
      )}
      {group.items.length > 1 && (
        <>
          <div className="caption">
            Trace waterfall · {group.items.length} <span>{time(span)}</span>
          </div>
          <div className="waterfall">
            <VirtualRows
              name="Trace events"
              revealActive
              items={group.items}
              active={event}
              height={32}
            >
              {(e) => {
                const ms = duration(e);
                const offset = e.timestamp - ms - start;
                return (
                  <button
                    key={e.id}
                    title={label(e)}
                    data-kind={category(e)}
                    aria-pressed={event.id === e.id}
                    onClick={() => select(e.id)}
                  >
                    <span>
                      {e.type === "NETWORK_RESPONSE"
                        ? "HTTP " + String(e.metadata?.status)
                        : label(e)}
                    </span>
                    <span className="track">
                      <i
                        style={{
                          left: Math.min(97, (100 * offset) / span) + "%",
                          width: Math.max(2, (100 * ms) / span) + "%",
                        }}
                      />
                    </span>
                    <small>{ms ? time(ms) : "+" + time(offset)}</small>
                  </button>
                );
              }}
            </VirtualRows>
          </div>
        </>
      )}
      <div className="caption" data-kind={category(event)}>
        <b>{event.type.replaceAll("_", " ")}</b>
        <span>
          {new Date(event.timestamp).toLocaleTimeString("en-GB")}.
          {String(event.timestamp % 1000).padStart(3, "0")}
        </span>
      </div>
      {event.traceId && <div className="trace">Trace · {event.traceId}</div>}
      <Details event={event} group={group} />
      {!offline &&
        isLiveRequest(event) &&
        event.type === "NETWORK_REQUEST" &&
        event.source === "window.fetch" &&
        !event.metadata?.server && (
          <RequestActions key={event.id} event={event} notify={notify} />
        )}
      {!offline && <SourceAction event={event} notify={notify} />}
      {event.type === "STATE_CHANGE" && (
        <StateChanges metadata={event.metadata} />
      )}
      <pre>{details === "{}" ? label(event) : details}</pre>
    </section>
  );
}

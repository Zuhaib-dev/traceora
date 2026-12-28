import React, { useEffect, useState } from "react";
import { responsePreview, type TraceEvent } from "@traceora/core";
import { duration, label, time, type Group } from "./timeline";

function Preview({ response }: { response: TraceEvent }) {
  const [text, set] = useState<string>();
  useEffect(() => {
    let active = true;
    set(undefined);
    responsePreview(response)?.then((value) => {
      if (active) set(value);
    });
    return () => {
      active = false;
    };
  }, [response]);
  return text ? (
    <details>
      <summary>Response preview</summary>
      <code className="payload">{text}</code>
    </details>
  ) : null;
}
export function Details({ event, group }: { event: TraceEvent; group: Group }) {
  const m = event.metadata ?? {};
  const rows: [string, string][] = [];
  function add(key: string, value: unknown) {
    if (typeof value === "string" || typeof value === "number")
      rows.push([key, String(value)]);
  }
  let response: TraceEvent | undefined;
  let request: TraceEvent | undefined;
  if (event.type.startsWith("NETWORK_")) {
    request =
      event.type === "NETWORK_REQUEST"
        ? event
        : group.items.find(
            (e) => e.type === "NETWORK_REQUEST" && e.id === event.parentId,
          );
    response =
      event.type !== "NETWORK_REQUEST"
        ? event
        : group.items.find(
            (e) =>
              e.parentId === event.id &&
              (e.type === "NETWORK_RESPONSE" || e.type === "NETWORK_ERROR"),
          );
    const result = response?.metadata;
    add("Request", label(request ?? event));
    add(
      "Result",
      !response
        ? "No response recorded"
        : result?.aborted
          ? "Cancelled"
          : result?.offline
            ? "Offline simulation"
            : response.type === "NETWORK_ERROR"
              ? "Network failure"
              : "HTTP " + (result?.status ?? "unknown"),
    );
    if (response) {
      add(
        "Transport",
        result?.mocked ? "Mocked" : (response.source ?? "Unknown"),
      );
      add("Duration", time(duration(response)));
      if (typeof result?.sizeBytes === "number")
        add("Size", result.sizeBytes + " B");
    }
    if (request?.metadata?.hasQuery) add("Query", "Omitted for privacy");
  } else if (event.type.startsWith("COMPONENT_")) {
    add("Component", event.source);
    add("Phase", m.phase ?? event.type.slice(10).toLowerCase());
    if (event.type !== "COMPONENT_UNMOUNT")
      add(
        m.elapsedUntilCommit ? "Until commit" : "Render time",
        time(duration(event)),
      );
    add("Update", m.renderCount);
    if (event.type === "COMPONENT_RENDER")
      add(
        "Props",
        Array.isArray(m.changedProps)
          ? m.changedProps.filter((x) => typeof x === "string").join(", ") ||
              "No shallow changes"
          : "Not observed",
      );
  } else if (event.type === "STATE_CHANGE") {
    add("Adapter", m.adapter ?? event.source);
    add("Entry", m.cacheKind);
    add("Cache ID", m.cacheId);
    add("Change", m.stage ?? m.action);
    add("Status", m.status);
    add("Fetch", m.fetchStatus);
    add("Attempt", m.attempt);
    if (typeof m.invalidated === "boolean")
      add("Invalidated", m.invalidated ? "Yes" : "No");
    add("Parent", event.parentId);
  } else if (event.type === "DATABASE_QUERY") {
    add("Database", event.source);
    add("Model", m.model);
    add("Operation", m.operation);
    add("Rows", m.rowCount);
    add("Duration", time(duration(event)));
    add("Parent", event.parentId);
  } else if (event.type.startsWith("CONSOLE_") || event.type === "ERROR") {
    add("Origin", event.source);
    add("Message", m.message ?? m.error);
  } else if (
    event.type === "WEB_VITALS" ||
    event.type === "PERFORMANCE_WARNING"
  ) {
    add("Signal", m.name ?? m.issue);
    add("Value", m.value);
    add("Rating", m.rating);
    add("Duration", m.durationMs);
    add("Detail", m.message);
  }
  const replay = request?.metadata?.replayConfig as
    { body?: unknown } | undefined;
  return (
    <>
      {!!rows.length && (
        <dl className="facts">
          {rows.map(([key, value]) => (
            <React.Fragment key={key}>
              <dt>{key}</dt>
              <dd>{value}</dd>
            </React.Fragment>
          ))}
        </dl>
      )}
      {typeof replay?.body === "string" && (
        <details>
          <summary>Request preview</summary>
          <code className="payload">{replay.body}</code>
        </details>
      )}
      {response && <Preview key={response.id} response={response} />}
    </>
  );
}
export function Comparison({
  base,
  current,
  clear,
}: {
  base: Group;
  current: Group;
  clear: () => void;
}) {
  const delta = current.elapsed - base.elapsed;
  return (
    <section className="comparison" aria-label="Pinned comparison">
      <div className="caption">
        Pinned group<button onClick={clear}>Unpin</button>
      </div>
      <strong>{base.title}</strong>
      <div>
        {base.status ? "HTTP " + base.status + " · " : ""}
        {time(base.elapsed)} · {base.items.length} events
      </div>
      {base !== current && (
        <div>
          Current {current.status ? "HTTP " + current.status + " · " : ""}
          {time(current.elapsed)} ({delta > 0 ? "+" : ""}
          {time(delta)}) · {current.items.length} events
        </div>
      )}
    </section>
  );
}

import React, { useState, useSyncExternalStore } from "react";
import type { Session } from "./session";

export function ConnectionBar({
  connection,
}: {
  connection: NonNullable<Session["connection"]>;
}) {
  const { state, dropped, paired, readers } = useSyncExternalStore(
    connection.subscribe,
    connection.snapshot,
  );
  const [showAI, setShowAI] = useState(false);
  const [code, setCode] = useState("");
  const [pairing, setPairing] = useState(false);
  return (
    <div className="connection">
      <span aria-live="polite" data-paired={paired}>
        Local · {state}
        {readers > 0 && " · MCP grants " + readers}
        {dropped > 0 && " · " + dropped + " missed"}
      </span>
      <button aria-expanded={showAI} onClick={() => setShowAI(!showAI)}>
        AI connections
      </button>
      {paired ? (
        <>
          <button
            title="Stop sending new events"
            onClick={connection.disconnect}
          >
            Disconnect
          </button>
          <button
            title="Erase the collector session and revoke all writers"
            onClick={() => void connection.revoke()}
          >
            Revoke
          </button>
        </>
      ) : pairing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void connection.pair(code);
            setCode("");
            setPairing(false);
          }}
        >
          <input
            autoComplete="off"
            type="password"
            placeholder="Collector code"
            aria-label="Collector code"
            value={code}
            maxLength={24}
            onChange={(e) => setCode(e.target.value)}
          />
          <button disabled={code.length !== 24}>Pair</button>
          <button
            type="button"
            onClick={() => {
              setCode("");
              setPairing(false);
            }}
          >
            Cancel
          </button>
        </form>
      ) : (
        <button
          disabled={state === "Pairing" || state === "Retrying"}
          onClick={() => setPairing(true)}
        >
          Connect collector
        </button>
      )}
      {showAI && (
        <section className="ai-access" aria-label="AI connections">
          <strong>
            {readers
              ? readers + " read-only grant" + (readers === 1 ? "" : "s")
              : paired
                ? "Ready for approval"
                : "Pair this tab first"}
          </strong>
          <p>
            {!paired ? (
              <>
                Run <code>traceora collector</code> in your project and connect
                with the pairing code.
              </>
            ) : readers ? (
              <>
                Grants last up to 30 minutes. Enter <code>revoke-mcp</code> in
                the collector to stop all readers.
              </>
            ) : (
              <>
                Run <code>traceora mcp setup</code> in your project. Restart
                your assistant and ask for <code>traceora_status</code>. Enter{" "}
                <code>approve CODE</code> in the collector.
              </>
            )}
          </p>
          <small>
            Grants show permissions, not active clients. Cloud assistants may
            send summaries to their provider.
          </small>
        </section>
      )}
    </div>
  );
}

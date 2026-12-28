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
  const [code, setCode] = useState("");
  const [pairing, setPairing] = useState(false);
  return (
    <div className="connection">
      <span aria-live="polite" data-paired={paired}>
        Local · {state}
        {readers > 0 && " · MCP grants " + readers}
        {dropped > 0 && " · " + dropped + " missed"}
      </span>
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
    </div>
  );
}

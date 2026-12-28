import { useState } from "react";
import { useTrace } from "@traceora/react";
import { traceoraZustand } from "@traceora/core";
import { create } from "zustand";
import "./App.css";

interface Store {
  quantity: number;
  add: () => void;
}
const useCart = create<Store>()(
  traceoraZustand(
    undefined,
    "Cart",
  )((set: (value: (s: Store) => Partial<Store>) => void) => ({
    quantity: 1,
    add: () => set((s) => ({ quantity: s.quantity + 1 })),
  })),
);

function App() {
  const startTrace = useTrace();
  const [crash, setCrash] = useState(false);
  const [status, setStatus] = useState("Ready");
  const [count, setCount] = useState(0);
  const { quantity, add } = useCart();
  if (crash) throw new Error("Checkout summary could not render");
  async function run(name: string, path: string, data?: object) {
    const trace = startTrace(name);
    setStatus("Pending");
    try {
      const res = await trace.fetch(
        path,
        data
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(data),
            }
          : undefined,
      );
      const next = "HTTP " + res.status;
      trace.emit({
        type: "STATE_CHANGE",
        source: "Request status",
        metadata: {
          prevState: { status: "Pending" },
          nextState: { status: next },
        },
      });
      setStatus(next);
    } catch {
      setStatus("Offline");
    }
  }
  return (
    <main>
      <span>Traceora / Playground</span>
      <h1>Checkout</h1>
      <section>
        <h2>Order summary</h2>
        <output>{status}</output>
        <p>Quantity &nbsp; {quantity}</p>
        <button onClick={add}>Add item</button>
        <button onClick={() => run("Load users", "/api/users")}>
          Load users
        </button>
        <button
          className="pay"
          onClick={() =>
            run("Checkout", "/api/checkout", { amount: quantity * 30 })
          }
        >
          Checkout
        </button>
        <button
          type="button"
          onClick={async () => {
            setStatus("Pending");
            try {
              const response = await fetch("/api/checkout", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ amount: quantity * 30 }),
              });
              setStatus("HTTP " + response.status);
            } catch {
              setStatus("Offline");
            }
          }}
        >
          <span>Auto checkout</span>
        </button>
      </section>
      <section>
        <h2>Diagnostics</h2>
        <button
          onClick={() =>
            run("GetBears", "/graphql", {
              query: "query GetBears { bears { id } }",
              operationName: "GetBears",
            })
          }
        >
          GraphQL API
        </button>
        <button
          onClick={() => {
            let n = 0;
            const timer = setInterval(() => {
              setCount((c) => c + 1);
              if (++n === 10) clearInterval(timer);
            }, 40);
          }}
        >
          Render burst ({count})
        </button>
        <button onClick={() => console.warn("Cart inventory changed")}>
          Console warn
        </button>
        <button onClick={() => console.error("Cart sync failed")}>
          Console error
        </button>
        <button
          onClick={() => {
            throw new Error("Unexpected checkout failure");
          }}
        >
          Throw error
        </button>
        <button onClick={() => setCrash(true)}>Crash React</button>
      </section>
      <a href={location.pathname === "/" ? "/orders" : "/"}>
        {location.pathname === "/" ? "Order history" : "Back to checkout"}
      </a>
    </main>
  );
}
export default App;

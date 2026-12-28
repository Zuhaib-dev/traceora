import { resolve } from "node:path";
import express from "express";
import cors from "cors";
import {
  traceora,
  emitTraceEvent,
  createNodeProducer,
} from "@traceora/express";

const app = express();

// 1. Enable CORS and expose the custom header so the frontend can read it!
app.use(
  cors({
    exposedHeaders: ["X-Traceora-Events", "X-Traceora-RequestId"],
  }),
);

app.use(express.json());

// 2. Add the Traceora middleware to intercept incoming requests
const connected =
  process.env.TRACEORA_CONNECTED === "1" &&
  process.env.NODE_ENV !== "production";
app.use(
  traceora({
    enabled: process.env.NODE_ENV !== "production",
    producer: connected
      ? createNodeProducer(
          process.env.TRACEORA_PROJECT ?? resolve(process.cwd(), "../.."),
        )
      : undefined,
  }),
);

app.get("/api/users", async (req, res) => {
  // Simulate a database query delay
  await new Promise((r) => setTimeout(r, 200));

  // 3. Emit a backend event! (e.g. a mocked SQL query)
  emitTraceEvent({
    type: "DATABASE_QUERY",
    duration: 145,
    source: "MySQL",
    metadata: {
      query: "SELECT * FROM users WHERE active = 1",
      durationMs: 145,
      rowsReturned: 3,
    },
  });

  // 4. Return response. Traceora will automatically inject the events into headers!
  res.json([
    { id: 1, name: "Alice" },
    { id: 2, name: "Bob" },
    { id: 3, name: "Charlie" },
  ]);
});

app.post("/api/checkout", async (req, res) => {
  emitTraceEvent({
    type: "NETWORK_REQUEST",
    source: "Stripe API",
    metadata: {
      endpoint: "POST /v1/charges",
      amount: req.body.amount || 0,
    },
  });

  await new Promise((r) => setTimeout(r, 300));

  emitTraceEvent({
    type: "ERROR",
    source: "Payment Processor",
    metadata: {
      error: "Insufficient funds in test account",
    },
  });

  res.status(400).json({ error: "Payment failed" });
  if (connected) {
    // Local fixture. Record a real query after headers have already left.
    const sqlite = "node:sqlite";
    const { DatabaseSync } = await import(sqlite);
    const db = new DatabaseSync(":memory:");
    try {
      const start = performance.now();
      db.prepare("SELECT 1 AS failed_checkout").get();
      emitTraceEvent({
        type: "DATABASE_QUERY",
        source: "SQLite",
        duration: performance.now() - start,
      });
    } finally {
      db.close();
    }
  }
});

app.post("/graphql", (_req, res) => {
  emitTraceEvent({ type: "DATABASE_QUERY", source: "GetBears", duration: 5 });
  res.json({ data: { bears: [] } });
});

const port = Number(process.env.TRACEORA_API_PORT ?? 4000);
app.listen(port, "127.0.0.1", () => {
  console.log("🚀 Express Playground running on http://localhost:" + port);
});

// Test-only preloader. Allow collector IPC, reject all TCP traffic and fetch.
const net = require("node:net");
const connect = net.Socket.prototype.connect;
function denied() {
  console.error("Unexpected network attempt in offline MCP test");
  process.exit(1);
}
net.Socket.prototype.connect = function (...args) {
  const options = Array.isArray(args[0]) ? args[0][0] : args[0];
  if (!options?.path) denied();
  return connect.apply(this, args);
};
globalThis.fetch = denied;

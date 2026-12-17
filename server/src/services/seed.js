import Endpoint from "../models/Endpoint.js";
import PingLog from "../models/PingLog.js";
import Incident from "../models/Incident.js";
const samples = [
  ["Auth & Identity Microservice", "https://httpbin.org/status/200", "UP", 84],
  ["Client Web Portal", "https://example.com", "UP", 126],
  ["Payment Webhook Gateway", "https://httpbin.org/status/200", "UP", 198],
  ["Analytics Reporting API", "https://httpbin.org/delay/1", "DEGRADED", 640],
  ["Public Documentation CDN", "https://example.org", "UP", 72]
];
export async function seedDemoData() {
  if (await Endpoint.countDocuments()) return;
  for (const [name, url, status, latency] of samples) {
    const endpoint = await Endpoint.create({ name, url, status, lastLatencyMs: latency, rootCause: status === "DEGRADED" ? "Elevated response latency observed in recent checks." : "Service responded successfully.", lastChecked: new Date() });
    const logs = Array.from({ length: 20 }, (_, i) => ({ endpointId: endpoint._id, statusCode: 200, latencyMs: Math.max(30, latency + Math.round((Math.random() - 0.5) * 50)), isUp: status === "UP" || i > 2, keywordMatched: true, diagnosis: "Historical demo health check", checkedAt: new Date(Date.now() - (19 - i) * 3600000) }));
    await PingLog.insertMany(logs);
  }
  const all = await Endpoint.find();
  await Incident.create([
    { endpointId: all[3]._id, endpointName: all[3].name, rootCause: "Elevated response latency observed.", status: "OPEN", startedAt: new Date(Date.now() - 45 * 60000) },
    { endpointId: all[2]._id, endpointName: all[2].name, rootCause: "Upstream returned HTTP 502 during a previous deployment.", status: "RESOLVED", startedAt: new Date(Date.now() - 86400000), resolvedAt: new Date(Date.now() - 23 * 3600000) }
  ]);
  console.log("Seeded five demo monitors and sample telemetry.");
}

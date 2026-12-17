import Endpoint from "../models/Endpoint.js";
import PingLog from "../models/PingLog.js";
import Incident from "../models/Incident.js";
import { probeEndpoint } from "../services/monitorEngine.js";
export async function listEndpoints(_req, res) {
  const endpoints = await Endpoint.find().sort({ createdAt: -1 }).lean();
  const activeIncidents = await Incident.countDocuments({ status: "OPEN" });
  const logs = await PingLog.find({ checkedAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } }).lean();
  const avgLatency = logs.length ? Math.round(logs.reduce((s, x) => s + x.latencyMs, 0) / logs.length) : 0;
  res.json({ endpoints, metrics: { activeIncidents, avgLatency, operational: endpoints.filter(e => e.status === "UP").length, total: endpoints.length } });
}
export async function createEndpoint(req, res) {
  const { name, url, expectedKeyword = "", alertEmail = "", interval = "1m" } = req.body;
  try { new URL(url); } catch { return res.status(400).json({ message: "Enter a valid http or https URL." }); }
  if (!name?.trim()) return res.status(400).json({ message: "Monitor name is required." });
  const endpoint = await Endpoint.create({ name, url, expectedKeyword, alertEmail, interval, status: "PENDING" });
  res.status(201).json(endpoint);
}
export async function deleteEndpoint(req, res) {
  const endpoint = await Endpoint.findByIdAndDelete(req.params.id);
  if (!endpoint) return res.status(404).json({ message: "Monitor not found." });
  await Promise.all([PingLog.deleteMany({ endpointId: endpoint._id }), Incident.deleteMany({ endpointId: endpoint._id })]);
  res.json({ message: "Monitor deleted." });
}
export async function pingEndpoint(req, res) {
  const endpoint = await Endpoint.findById(req.params.id);
  if (!endpoint) return res.status(404).json({ message: "Monitor not found." });
  res.json(await probeEndpoint(endpoint));
}
export async function telemetry(req, res) {
  const endpoint = await Endpoint.findById(req.params.id).lean();
  if (!endpoint) return res.status(404).json({ message: "Monitor not found." });
  const [logs, incidents] = await Promise.all([
    PingLog.find({ endpointId: endpoint._id }).sort({ checkedAt: -1 }).limit(20).lean(),
    Incident.find({ endpointId: endpoint._id }).sort({ startedAt: -1 }).limit(20).lean()
  ]);
  res.json({ endpoint, logs: logs.reverse(), incidents });
}
export async function publicStatus(_req, res) {
  const endpoints = await Endpoint.find().select("name url status uptimePercentage lastChecked").lean();
  const incidents = await Incident.find().sort({ startedAt: -1 }).limit(20).lean();
  const since = new Date(Date.now() - 30 * 86400000);
  const logs = await PingLog.find({ checkedAt: { $gte: since } }).sort({ checkedAt: 1 }).lean();
  const uptimeHistory = Object.fromEntries(endpoints.map(endpoint => {
    const daily = Array.from({ length: 30 }, (_, index) => {
      const start = new Date(Date.now() - (29 - index) * 86400000);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start.getTime() + 86400000);
      const dayLogs = logs.filter(log => String(log.endpointId) === String(endpoint._id) && log.checkedAt >= start && log.checkedAt < end);
      return dayLogs.length ? Math.round(dayLogs.filter(log => log.isUp).length / dayLogs.length * 100) : null;
    });
    return [String(endpoint._id), daily];
  }));
  const down = endpoints.filter(e => e.status === "DOWN").length;
  res.json({ overall: down ? "DISRUPTION" : endpoints.some(e => e.status !== "UP") ? "DEGRADED" : "OPERATIONAL", endpoints, incidents, uptimeHistory });
}

import cron from "node-cron";
import axios from "axios";
import tls from "node:tls";
import { URL } from "node:url";
import Endpoint from "../models/Endpoint.js";
import PingLog from "../models/PingLog.js";
import Incident from "../models/Incident.js";
import nodemailer from "nodemailer";

async function sslExpiry(url) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:") return null;
  return new Promise(resolve => {
    const socket = tls.connect({ host: parsed.hostname, port: Number(parsed.port || 443), servername: parsed.hostname, rejectUnauthorized: false, timeout: 4000 }, () => {
      const cert = socket.getPeerCertificate();
      socket.end();
      const expiry = cert?.valid_to ? Date.parse(cert.valid_to) : NaN;
      resolve(Number.isFinite(expiry) ? Math.ceil((expiry - Date.now()) / 86400000) : null);
    });
    socket.on("error", () => resolve(null));
    socket.on("timeout", () => { socket.destroy(); resolve(null); });
  });
}
function diagnose(error, statusCode, keywordMatched, sslDays) {
  const code = error?.code;
  if (code === "ENOTFOUND") return "DNS lookup failed: the hostname could not be resolved.";
  if (code === "ECONNREFUSED") return "Connection refused: the destination server rejected the connection.";
  if (code === "ETIMEDOUT" || code === "ECONNABORTED") return "Request timed out after 5 seconds.";
  if (statusCode >= 500) return `The service returned HTTP ${statusCode}, indicating a server-side error.`;
  if (statusCode >= 400) return `The service returned HTTP ${statusCode}.`;
  if (!keywordMatched) return "Expected response keyword was not found.";
  if (sslDays !== null && sslDays < 0) return "TLS certificate has expired.";
  if (sslDays !== null && sslDays < 15) return `TLS certificate expires in ${sslDays} day(s).`;
  return "Service responded successfully.";
}
async function sendAlert(endpoint, diagnosis) {
  if (!endpoint.alertEmail || !process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) return;
  const transporter = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), secure: Number(process.env.SMTP_PORT) === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
  await transporter.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to: endpoint.alertEmail, subject: `[API Pulse] ${endpoint.name} is DOWN`, text: `${endpoint.name} (${endpoint.url}) failed its health check.\n\nDiagnosis: ${diagnosis}` });
}
export async function probeEndpoint(endpoint, options = {}) {
  const started = Date.now();
  let response, error = null, sslDays = null, keywordMatched = true;
  try {
    response = await axios.get(endpoint.url, { timeout: 5000, validateStatus: () => true, responseType: "text", maxRedirects: 5 });
    if (endpoint.expectedKeyword) keywordMatched = String(response.data ?? "").includes(endpoint.expectedKeyword);
  } catch (err) { error = err; }
  if (endpoint.url.startsWith("https://")) sslDays = await sslExpiry(endpoint.url);
  const latencyMs = Date.now() - started;
  const statusCode = response?.status ?? null;
  const httpOk = !!response && statusCode >= 200 && statusCode < 400;
  const sslOk = sslDays === null || sslDays >= 0;
  const successful = httpOk && keywordMatched && sslOk;
  const diagnosis = diagnose(error, statusCode, keywordMatched, sslDays);
  const wasDown = endpoint.status === "DOWN";
  if (successful) endpoint.consecutiveFailures = 0;
  else endpoint.consecutiveFailures = (endpoint.consecutiveFailures || 0) + 1;
  let status = successful ? (sslDays !== null && sslDays < 15 ? "DEGRADED" : "UP") : endpoint.consecutiveFailures >= 2 ? "DOWN" : "DEGRADED";
  endpoint.status = status;
  endpoint.lastLatencyMs = latencyMs;
  endpoint.sslDaysRemaining = sslDays;
  endpoint.rootCause = diagnosis;
  endpoint.lastChecked = new Date();
  const historyCount = await PingLog.countDocuments({ endpointId: endpoint._id });
  const recentLogs = await PingLog.find({ endpointId: endpoint._id }).sort({ checkedAt: -1 }).limit(99).lean();
  const upCount = recentLogs.filter(x => x.isUp).length + (successful ? 1 : 0);
  endpoint.uptimePercentage = Math.round((upCount / (recentLogs.length + 1)) * 10000) / 100;
  await endpoint.save();
  await PingLog.create({ endpointId: endpoint._id, statusCode, latencyMs, isUp: successful, keywordMatched, diagnosis, checkedAt: new Date() });
  if (status === "DOWN") {
    const open = await Incident.findOne({ endpointId: endpoint._id, status: "OPEN" });
    if (!open) {
      await Incident.create({ endpointId: endpoint._id, endpointName: endpoint.name, rootCause: diagnosis });
      if (!options.silent) await sendAlert(endpoint, diagnosis).catch(err => console.error("Alert email failed:", err.message));
    } else if (open.rootCause !== diagnosis) { open.rootCause = diagnosis; await open.save(); }
  } else if (successful) {
    await Incident.updateMany({ endpointId: endpoint._id, status: "OPEN" }, { $set: { status: "RESOLVED", resolvedAt: new Date() } });
  }
  if (!successful && endpoint.consecutiveFailures === 1 && !options.confirmation) {
    setTimeout(async () => {
      try { const fresh = await Endpoint.findById(endpoint._id); if (fresh && fresh.consecutiveFailures === 1) await probeEndpoint(fresh, { confirmation: true }); } catch (e) { console.error("Confirmation probe failed:", e.message); }
    }, 10000);
  }
  return { status, statusCode, latencyMs, sslDaysRemaining: sslDays, diagnosis, wasDown, successful };
}
export function startMonitor() {
  cron.schedule("* * * * *", async () => {
    const endpoints = await Endpoint.find();
    for (const endpoint of endpoints) {
      try { await probeEndpoint(endpoint); } catch (error) { console.error(`Probe failed for ${endpoint.name}:`, error.message); }
    }
  });
  console.log("Monitor scheduler started (every minute).");
}

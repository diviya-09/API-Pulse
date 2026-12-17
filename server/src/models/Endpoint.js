import mongoose from "mongoose";
const endpointSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  url: { type: String, required: true, trim: true },
  interval: { type: String, default: "1m" },
  expectedKeyword: { type: String, default: "" },
  alertEmail: { type: String, default: "" },
  status: { type: String, enum: ["UP", "DEGRADED", "DOWN", "PENDING"], default: "PENDING" },
  consecutiveFailures: { type: Number, default: 0 },
  lastLatencyMs: { type: Number, default: 0 },
  sslDaysRemaining: { type: Number, default: null },
  rootCause: { type: String, default: "Awaiting first health check" },
  uptimePercentage: { type: Number, default: 100 },
  lastChecked: { type: Date, default: null }
}, { timestamps: true });
export default mongoose.model("Endpoint", endpointSchema);

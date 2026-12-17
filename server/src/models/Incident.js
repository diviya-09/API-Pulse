import mongoose from "mongoose";
const incidentSchema = new mongoose.Schema({
  endpointId: { type: mongoose.Schema.Types.ObjectId, ref: "Endpoint", index: true },
  endpointName: String,
  rootCause: String,
  status: { type: String, enum: ["OPEN", "RESOLVED"], default: "OPEN" },
  startedAt: { type: Date, default: Date.now },
  resolvedAt: { type: Date, default: null }
});
export default mongoose.model("Incident", incidentSchema);

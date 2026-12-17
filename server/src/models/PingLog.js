import mongoose from "mongoose";
const pingLogSchema = new mongoose.Schema({
  endpointId: { type: mongoose.Schema.Types.ObjectId, ref: "Endpoint", index: true },
  statusCode: { type: Number, default: null },
  latencyMs: { type: Number, default: 0 },
  isUp: { type: Boolean, default: false },
  keywordMatched: { type: Boolean, default: true },
  diagnosis: { type: String, default: "" },
  checkedAt: { type: Date, default: Date.now, index: true }
});
export default mongoose.model("PingLog", pingLogSchema);

import dotenv from "dotenv";
dotenv.config();
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import authRoutes from "./routes/auth.js";
import endpointRoutes from "./routes/endpoints.js";
import { publicStatus } from "./controllers/endpointController.js";
import { startMonitor } from "./services/monitorEngine.js";
import { seedDemoData } from "./services/seed.js";

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL || true }));
app.use(express.json({ limit: "1mb" }));
app.get("/api/health", (_req, res) => res.json({ ok: true, service: "API Pulse" }));
app.use("/api/auth", authRoutes);
app.use("/api/endpoints", endpointRoutes);
app.get("/api/public/status", publicStatus);
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ message: err.message || "Unexpected server error" });
});
const port = process.env.PORT || 5000;
try {
  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/apipulse");
  await seedDemoData();
  startMonitor();
  app.listen(port, () => console.log(`API Pulse API listening on :${port}`));
} catch (error) {
  console.error("Could not start API Pulse:", error.message);
  process.exit(1);
}

const express = require("express");
const fs = require("fs");
const path = require("path");
const cors = require("cors");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, ".env") });

const db = require("./config/db");
const authRoutes = require("./routes/auth");
const issueRoutes = require("./routes/issues");
const bertRoute = require("./routes/bert");
const emailRoute = require("./routes/email");

const app = express();

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, "uploads");
fs.mkdirSync(uploadsDir, { recursive: true });

// CORS — allow localhost dev and configured production origins
const allowedOrigins = (
  process.env.CORS_ORIGIN || "http://localhost:3000,http://127.0.0.1:3000"
)
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

app.use(express.json());
app.use("/uploads", express.static(uploadsDir));

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/issues", issueRoutes);
app.use("/api", bertRoute);
app.use("/api", emailRoute.router);

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    message: "SCIS API running",
    version: "2.0",
    database: db.isDbReady() ? "connected" : `unavailable (${db.getLastError() || "initializing"})`,
    bert: process.env.BERT_SERVICE_URL || "http://localhost:5001",
  });
});

// Serve built React frontend in production (or when build folder exists)
const frontendBuildDir = path.join(__dirname, "..", "frontend", "build");
const hasFrontendBuild = fs.existsSync(path.join(frontendBuildDir, "index.html"));

if (hasFrontendBuild) {
  app.use(express.static(frontendBuildDir));
  app.get(/^\/(?!api|uploads).*/, (req, res) => {
    res.sendFile(path.join(frontendBuildDir, "index.html"));
  });
} else {
  app.get("/", (req, res) => {
    res.json({
      status: "ok",
      message: "SCIS API running",
      version: "2.0",
      database: db.isDbReady() ? "connected" : "pending",
      bert: `${process.env.BERT_SERVICE_URL || "http://localhost:5001"} (run: python bert_service.py)`,
    });
  });
}

// 404 handler for unknown API routes
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` });
});

// Error handler
app.use((err, req, res, next) => {
  console.error("[Server Error]", err.message);
  res.status(500).json({ error: err.message });
});

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  await db.initDb();
  app.listen(PORT, () => {
    console.log(`\n✅ SCIS Server running on port ${PORT}`);
    console.log(`   Health: http://localhost:${PORT}/api/health`);
    console.log(`   Auth:   http://localhost:${PORT}/api/auth`);
    console.log(`   Issues: http://localhost:${PORT}/api/issues`);
    console.log(`   BERT:   http://localhost:${PORT}/api/bert-priority`);
  });
}

startServer();

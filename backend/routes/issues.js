const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const router = express.Router();
const db = require("../config/db");
const verifyToken = require("../middleware/authMiddleware");
const { sendConfirmationEmail } = require("./email");

const UPLOAD_DIR = path.join(__dirname, "..", "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
});

function normalizeIssue(row) {
  if (!row) return null;
  return {
    ...row,
    _id: String(row.id),
    id: row.id,
    lat: row.lat !== null && row.lat !== undefined ? Number(row.lat) : null,
    lng: row.lng !== null && row.lng !== undefined ? Number(row.lng) : null,
    severity: Number(row.severity || 2),
    bert_score: Number(row.bert_score ?? 50),
    bert_confidence: Number(row.bert_confidence ?? 0.5),
    bert_label: row.bert_label || "Medium",
    bert_method: row.bert_method || "BERT",
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
    imageUrl: row.image ? `/uploads/${row.image}` : null,
  };
}

async function handleCreateIssue(req, res) {
  const {
    title,
    description,
    category,
    location,
    lat,
    lng,
    severity,
    reporter,
    phone,
    email,
    bert_score,
    bert_label,
    bert_confidence,
    bert_method,
    department,
    refNo,
  } = req.body;

  if (!title || !description || !category) {
    return res.status(400).json({ error: "title, description, and category are required" });
  }

  const image = req.file ? req.file.filename : null;
  const parsedLat = lat !== undefined && lat !== "" && !Number.isNaN(Number(lat)) ? Number(lat) : null;
  const parsedLng = lng !== undefined && lng !== "" && !Number.isNaN(Number(lng)) ? Number(lng) : null;
  const locationText =
    location && String(location).trim()
      ? String(location).trim()
      : parsedLat !== null && parsedLng !== null
      ? `${parsedLat.toFixed(5)}, ${parsedLng.toFixed(5)}`
      : "Ghaziabad";

  const sql = `INSERT INTO issues
    (user_id, refNo, title, description, category, location, lat, lng, severity, reporter, phone, email, image, status, bert_score, bert_label, bert_confidence, bert_method, department)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

  const values = [
    typeof req.user?.id === "number" ? req.user.id : null,
    refNo || null,
    title.trim(),
    description.trim(),
    category,
    locationText,
    parsedLat,
    parsedLng,
    Number(severity) || 2,
    reporter || req.user?.name || "Anonymous",
    phone || req.user?.phone || "",
    email || req.user?.email || "",
    image,
    "Pending",
    Number(bert_score) || 50,
    bert_label || "Medium",
    Number(bert_confidence) || 0.5,
    bert_method || "BERT",
    department || "Municipal Corporation",
  ];

  try {
    const result = await db.promiseQuery(sql, values);
    const rows = await db.promiseQuery("SELECT * FROM issues WHERE id = ?", [result.insertId]);
    const issue = normalizeIssue(rows[0]);
    return res.status(201).json({ message: "Issue reported", id: result.insertId, issue });
  } catch (err) {
    console.error("SQL Error:", err.message);
    return res.status(500).json({ error: err.message });
  }
}

router.post("/report", verifyToken, upload.single("image"), handleCreateIssue);
router.post("/", verifyToken, upload.single("image"), handleCreateIssue);

async function handleGetIssues(req, res) {
  try {
    const rows = await db.promiseQuery("SELECT * FROM issues ORDER BY id DESC");
    return res.json(rows.map(normalizeIssue));
  } catch (err) {
    console.error("Database Error:", err.message);
    return res.status(500).json({
      message: "Failed to fetch issues",
      error: err.message,
    });
  }
}

router.get("/all", verifyToken, handleGetIssues);
router.get("/", verifyToken, handleGetIssues);

router.put("/:id", verifyToken, async (req, res) => {
  if (!req.user?.isAuthority && req.user?.role !== "authority") {
    return res.status(403).json({ message: "Only authorities can update issue status" });
  }

  const { status, notes, assignedTo } = req.body;
  if (!status) {
    return res.status(400).json({ message: "status is required" });
  }

  try {
    const result = await db.promiseQuery(
      "UPDATE issues SET status = ?, notes = ?, assignedTo = ? WHERE id = ?",
      [status, notes || "", assignedTo || "", req.params.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Issue not found" });
    }
    const rows = await db.promiseQuery("SELECT * FROM issues WHERE id = ?", [req.params.id]);
    return res.json({ message: "Issue updated", issue: normalizeIssue(rows[0]) });
  } catch (err) {
    console.error("Update Error:", err.message);
    return res.status(500).json({ message: "Failed to update issue", error: err.message });
  }
});

router.delete("/:id", verifyToken, async (req, res) => {
  try {
    const rows = await db.promiseQuery("SELECT * FROM issues WHERE id = ?", [req.params.id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: "Issue not found" });
    }

    const issue = rows[0];
    const isAuthority = Boolean(req.user?.isAuthority || req.user?.role === "authority");
    const isOwner =
      (issue.user_id && req.user?.id && issue.user_id === req.user.id) ||
      (issue.email && req.user?.email && issue.email.toLowerCase() === req.user.email.toLowerCase()) ||
      (issue.reporter && req.user?.name && issue.reporter.toLowerCase() === req.user.name.toLowerCase());

    if (!isAuthority && !isOwner) {
      return res.status(403).json({ message: "You can only delete issues you reported" });
    }

    await db.promiseQuery("DELETE FROM issues WHERE id = ?", [req.params.id]);
    return res.json({ message: "Issue deleted" });
  } catch (err) {
    console.error("Delete Error:", err.message);
    return res.status(500).json({ message: "Failed to delete issue", error: err.message });
  }
});

router.post("/send-email", verifyToken, async (req, res) => {
  const recipient = req.body.to || req.body.userEmail;
  const { refNo, title, department, deptEmail } = req.body;

  try {
    if (!recipient) {
      return res.status(400).json({ success: false, error: "Recipient email is missing" });
    }
    const result = await sendConfirmationEmail(recipient, refNo, title, department, deptEmail);
    return res.status(200).json(result);
  } catch (error) {
    console.error("Email route error:", error.message);
    return res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;

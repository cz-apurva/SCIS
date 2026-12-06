const express = require("express");
const router = express.Router();
const db = require("../config/db");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const verifyToken = require("../middleware/authMiddleware");

const AUTHORITY_ACCOUNTS = [
  { id: "SCIS-GOI-001", username: "collector.gzb", password: process.env.AUTH_COLLECTOR_PASS || "Admin@2026", name: "Sh. Rajiv Sharma", dept: "District Collector Office, Ghaziabad", role: "District Collector", access: "full", ministry: "Nagar Nigam Ghaziabad" },
  { id: "SCIS-PWD-002", username: "pwd.engineer", password: process.env.AUTH_PWD_PASS || "PWD@2026", name: "Er. Suresh Kumar", dept: "Public Works Department", role: "Chief Engineer", access: "roads", ministry: "Public Works" },
  { id: "SCIS-SAN-003", username: "sanitation.hd", password: process.env.AUTH_SAN_PASS || "SAN@2026", name: "Sh. Dinesh Yadav", dept: "Sanitation Department", role: "Director, Sanitation", access: "garbage", ministry: "Sanitation" },
  { id: "SCIS-WAT-004", username: "water.auth", password: process.env.AUTH_WAT_PASS || "WAT@2026", name: "Er. Priya Nair", dept: "Water Authority", role: "Chief Engineer (Water)", access: "water", ministry: "Jal Nigam" },
  { id: "SCIS-ELB-005", username: "elect.board", password: process.env.AUTH_ELB_PASS || "ELB@2026", name: "Er. Amit Jain", dept: "Electricity Board", role: "Chief Electrical Engineer", access: "lights", ministry: "Electricity Board" },
];

router.post("/register", async (req, res) => {
  const { name, email, phone, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ message: "All required fields must be filled" });
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const existing = await db.promiseQuery("SELECT id FROM users WHERE email = ?", [normalizedEmail]);
    if (existing.length > 0) {
      return res.status(400).json({ message: "Email already registered" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await db.promiseQuery(
      "INSERT INTO users (name, email, phone, password, role) VALUES (?, ?, ?, ?, ?)",
      [name.trim(), normalizedEmail, (phone || "").trim(), hashedPassword, "citizen"]
    );

    const userPayload = {
      id: result.insertId,
      name: name.trim(),
      email: normalizedEmail,
      phone: (phone || "").trim(),
      role: "citizen",
    };

    const token = jwt.sign(userPayload, verifyToken.getJwtSecret(), { expiresIn: "24h" });

    return res.status(201).json({
      message: "User registered successfully",
      userId: result.insertId,
      token,
      user: userPayload,
    });
  } catch (err) {
    console.error("Registration error:", err.message);
    return res.status(500).json({ message: "Registration failed", error: err.message });
  }
});

router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required" });
  }

  try {
    const result = await db.promiseQuery("SELECT * FROM users WHERE email = ?", [
      email.trim().toLowerCase(),
    ]);
    if (result.length === 0) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const user = result[0];
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const userPayload = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone || "",
      role: user.role || "citizen",
    };

    const token = jwt.sign(userPayload, verifyToken.getJwtSecret(), { expiresIn: "24h" });
    return res.json({ token, user: userPayload });
  } catch (err) {
    console.error("Login error:", err.message);
    return res.status(500).json({ message: "Server error", error: err.message });
  }
});

router.post("/authority-login", (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ message: "Employee ID and password are required" });
  }

  const acc = AUTHORITY_ACCOUNTS.find(
    (a) => a.username.toLowerCase() === username.trim().toLowerCase() && a.password === password.trim()
  );

  if (!acc) {
    return res.status(401).json({ message: "Invalid authority credentials" });
  }

  const { password: _, ...safeAcc } = acc;
  const authorityPayload = {
    ...safeAcc,
    isAuthority: true,
    loginTime: new Date().toISOString(),
  };

  try {
    const token = jwt.sign(
      { id: acc.id, username: acc.username, name: acc.name, role: "authority", access: acc.access, isAuthority: true },
      verifyToken.getJwtSecret(),
      { expiresIn: "12h" }
    );
    return res.json({ token, authority: authorityPayload });
  } catch (err) {
    return res.status(500).json({ message: "Token generation failed", error: err.message });
  }
});

module.exports = router;

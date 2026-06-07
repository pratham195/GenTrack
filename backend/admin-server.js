const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

dotenv.config();

const app = express();

app.use(cors({
  origin: "http://localhost:3001", // admin frontend on separate port
  credentials: true,
}));
app.use(express.json());

// ── Connect to same MongoDB ──
mongoose.connect("mongodb://127.0.0.1:27017/gentrack")
  .then(() => console.log("✅ Admin server: MongoDB Connected"))
  .catch(() => process.exit(1));

// ── Reuse User model ──
const User = require("./src/models/user");

// ── Static admin credentials (no DB — hardcoded for security) ──
const ADMIN = {
  username: "gentrack_admin",
  password: "Admin@Gentrack2025", // change this to whatever you want
};

const JWT_SECRET = process.env.JWT_SECRET || "ADMIN_SECRET_KEY";

// ── Middleware: verify admin token ──
function verifyAdmin(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  try {
    const decoded = jwt.verify(auth.split(" ")[1], JWT_SECRET);
    if (decoded.role !== "admin") return res.status(403).json({ message: "Forbidden" });
    next();
  } catch {
    return res.status(401).json({ message: "Invalid token" });
  }
}

// ── ADMIN LOGIN ──
app.post("/admin/login", async (req, res) => {
  const { username, password } = req.body;
  if (username !== ADMIN.username || password !== ADMIN.password) {
    return res.status(401).json({ message: "Invalid admin credentials" });
  }
  const token = jwt.sign({ role: "admin" }, JWT_SECRET, { expiresIn: "8h" });
  res.json({ token, message: "Admin login successful" });
});

// ── GET all users ──
app.get("/admin/users", verifyAdmin, async (req, res) => {
  try {
    const { search, role } = req.query;
    const filter = {};
    if (role) filter.role = role;
    if (search) {
      filter.$or = [
        { fullName: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { badgeId: { $regex: search, $options: "i" } },
      ];
    }
    const users = await User.find(filter).select("-password").sort({ createdAt: -1 });
    res.json(users);
  } catch {
    res.status(500).json({ message: "Server error" });
  }
});

const { execSync } = require("child_process");
const fs = require("fs");
const { enrollOfficer, CERTS_DIR } = require("./src/services/caService");

// ── GRANT CA certificate ──
app.patch("/admin/users/:id/grant-ca", verifyAdmin, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found" });
    if (user.role !== "government") {
      return res.status(400).json({ message: "CA certificates only for government officers" });
    }

    // Enroll with Fabric CA — generates real certificate
    const { certPath } = enrollOfficer(user._id.toString(), user.email);

    // Save cert path and mark enrolled in MongoDB
    user.caEnrolled = true;
    user.caEnrolledAt = new Date();
    user.caCertPath = certPath;
    await user.save();

    res.json({
      message: `CA certificate issued for ${user.fullName}`,
      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        caEnrolled: user.caEnrolled,
        caEnrolledAt: user.caEnrolledAt,
      },
    });
  } catch (err) {
    console.error("Grant CA error:", err.message);
    res.status(500).json({ message: err.message });
  }
});

// ── DOWNLOAD cert for a user (admin fetches it to send to officer) ──
app.get("/admin/users/:id/cert", verifyAdmin, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user || !user.caCertPath) {
      return res.status(404).json({ message: "Certificate not found" });
    }
    if (!fs.existsSync(user.caCertPath)) {
      return res.status(404).json({ message: "Certificate file missing on server" });
    }
    res.download(user.caCertPath, `${user.fullName.replace(/\s+/g, "_")}_ca_cert.pem`);
  } catch {
    res.status(500).json({ message: "Server error" });
  }
});
app.patch("/admin/users/:id/revoke-ca", verifyAdmin, async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { caEnrolled: false, caEnrolledAt: null },
      { new: true }
    ).select("-password");
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json({ message: `CA certificate revoked for ${user.fullName}`, user });
  } catch {
    res.status(500).json({ message: "Server error" });
  }
});

// ── DELETE user ──
app.delete("/admin/users/:id", verifyAdmin, async (req, res) => {
  try {
    await User.findByIdAndDelete(req.params.id);
    res.json({ message: "User deleted" });
  } catch {
    res.status(500).json({ message: "Server error" });
  }
});

app.listen(5001, () => {
  console.log("🔐 Admin server running on port 5001");
});
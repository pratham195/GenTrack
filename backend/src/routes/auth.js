const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const User = require("../models/user");
const { verifyCert } = require("../services/caService");

const router = express.Router();

// Multer — store uploaded cert in temp folder
const upload = multer({ dest: "/tmp/gentrack-certs/" });

// ── REGISTER ──
router.post("/register", async (req, res) => {
  try {
    const { fullName, badgeId, email, employeeId, department, designation, phone, role, password } = req.body;

    if (!fullName || !email || !password) {
      return res.status(400).json({ message: "Required fields missing" });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(400).json({ message: "Email already registered" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = new User({
      fullName,
      email,
      password: hashedPassword,
      // Gov officer fields
      badgeId,
      employeeId,
      department,
      designation,
      // Patient/distributor fields
      phone,
      // Role defaults to "government" if not provided
      role: role || "government",
    });

    await newUser.save();

    const isGovOfficer = !role || role === "government";

    res.status(201).json({
      message: isGovOfficer
        ? "Enrollment request submitted. The admin will review your credentials and issue a Fabric CA certificate."
        : "Account created successfully. You can now log in.",
    });
  } catch (err) {
    console.error("Register error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// ── LOGIN ──
// Gov officers must upload their CA cert as multipart/form-data
// Patients/distributors send regular JSON
router.post("/login", upload.single("cert"), async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) return res.status(400).json({ message: "Invalid credentials" });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ message: "Invalid credentials" });

    // ── CA check for government officers ──
    if (user.role === "government") {
      if (!user.caEnrolled) {
        return res.status(403).json({
          message: "CA certificate not yet issued. Please wait for admin approval.",
        });
      }
      if (!req.file) {
        return res.status(400).json({
          message: "CA certificate required. Please upload your .pem certificate file.",
        });
      }
      // Verify the uploaded cert is signed by ca_org1
      const isValid = verifyCert(req.file.path, user._id.toString());
      // Clean up temp file
      fs.unlink(req.file.path, () => {});
      if (!isValid) {
        return res.status(401).json({
          message: "Invalid CA certificate. Certificate not issued by Gentrack CA.",
        });
      }
    }

    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET || "SECRET_KEY",
      { expiresIn: "1d" }
    );

    res.json({
      message: "Login successful",
      token,
      user: {
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        caEnrolled: user.caEnrolled,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
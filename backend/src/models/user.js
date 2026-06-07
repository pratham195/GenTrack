const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true },
    badgeId:  { type: String, required: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    employeeId:  { type: String },
    department:  { type: String },
    designation: { type: String },
    phone:       { type: String },
    password: { type: String, required: true },
    role: {
      type: String,
      enum: ["government", "admin", "patient", "distributor"],
      default: "government",
    },
    // CA certificate status — admin sets this after verifying credentials
    caEnrolled: { type: Boolean, default: false },
    caEnrolledAt: { type: Date },
    caCertPath: { type: String }, // path to enrolled cert on server
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);
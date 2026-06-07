import { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./GovAuth.css";

const DEPARTMENTS = [
  "Drug Control Department",
  "Health & Family Welfare",
  "Food Safety Authority",
  "Central Drugs Standard Control",
  "State Pharmaceutical Board",
];

export default function GovAuth() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);

  // Login form state
  const [loginData, setLoginData] = useState({ email: "", password: "" });
  const [certFile, setCertFile] = useState<File | null>(null);

  // Register form state
  const [regData, setRegData] = useState({
    fullName: "",
    badgeId: "",
    email: "",
    employeeId: "",
    department: "",
    designation: "",
    password: "",
    confirmPassword: "",
  });

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);
    try {
      const formData = new FormData();
      formData.append("email", loginData.email);
      formData.append("password", loginData.password);
      if (certFile) formData.append("cert", certFile);

      const res = await fetch("http://localhost:5000/api/auth/login", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Login failed");
      localStorage.setItem("token", data.token);
      setMessage({ type: "success", text: "Login successful. Redirecting..." });
      setTimeout(() => navigate("/government/dashboard"), 1200);
    } catch (err) {
      setMessage({ type: "error", text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage(null);
    if (regData.password !== regData.confirmPassword) {
      setMessage({ type: "error", text: "Passwords do not match." });
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("http://localhost:5000/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: regData.fullName,
          badgeId: regData.badgeId,
          email: regData.email,
          employeeId: regData.employeeId,
          department: regData.department,
          designation: regData.designation,
          password: regData.password,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Registration failed");
      setMessage({
        type: "success",
        text: "Enrollment request submitted. Admin will issue your CA certificate after verification.",
      });
    } catch (err) {
      setMessage({ type: "error", text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ga-root">
      <div className="ga-grid" aria-hidden="true" />

      <div className="ga-container">
        {/* Back */}
        <button className="ga-back" onClick={() => navigate("/")}>
          ← PORTAL SELECT
        </button>

        {/* Header */}
        <div className="ga-header">
          <div className="ga-logo">
            <span className="ga-hex">⬡</span>
            <div>
              <div className="ga-brand">GENTRACK</div>
              <div className="ga-role">GOVERNMENT OFFICER PORTAL</div>
            </div>
          </div>
          <div className="ga-ca-badge">
            <span className="ga-dot" /> FABRIC CA REQUIRED
          </div>
        </div>

        {/* Tabs */}
        <div className="ga-tabs">
          <button
            className={`ga-tab ${tab === "login" ? "ga-tab--active" : ""}`}
            onClick={() => { setTab("login"); setMessage(null); }}
          >
            LOGIN
          </button>
          <button
            className={`ga-tab ${tab === "register" ? "ga-tab--active" : ""}`}
            onClick={() => { setTab("register"); setMessage(null); }}
          >
            REQUEST ENROLLMENT
          </button>
        </div>

        {/* Message */}
        {message && (
          <div className={`ga-message ga-message--${message.type}`}>
            {message.text}
          </div>
        )}

        {/* ── LOGIN FORM ── */}
        {tab === "login" && (
          <form className="ga-form" onSubmit={handleLogin}>
            <div className="ga-field">
              <label className="ga-label">OFFICIAL EMAIL *</label>
              <input
                className="ga-input"
                type="email"
                placeholder="officer@gentrack.gov"
                required
                value={loginData.email}
                onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
              />
            </div>
            <div className="ga-field">
              <label className="ga-label">PASSWORD *</label>
              <input
                className="ga-input"
                type="password"
                placeholder="Min. 8 characters"
                required
                value={loginData.password}
                onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
              />
            </div>
            <div className="ga-field">
              <label className="ga-label">CA CERTIFICATE * (.pem file)</label>
              <input
                className="ga-input"
                type="file"
                accept=".pem"
                required
                onChange={(e) => setCertFile(e.target.files?.[0] || null)}
                style={{ padding: "0.5rem 0.85rem", cursor: "pointer" }}
              />
            </div>
            <p className="ga-ca-note">
              ⚠ You must have a valid Fabric CA certificate to access blockchain data.
              Contact your admin if you haven't received one.
            </p>
            <button className="ga-submit" type="submit" disabled={loading}>
              {loading ? "AUTHENTICATING..." : "LOGIN"}
            </button>
          </form>
        )}

        {/* ── REGISTER FORM ── */}
        {tab === "register" && (
          <form className="ga-form" onSubmit={handleRegister}>
            <div className="ga-form-title">CA Enrollment Request</div>
            <p className="ga-form-sub">
              Submit your government credentials. The admin will issue your Fabric CA
              certificate after verification.
            </p>

            <div className="ga-row">
              <div className="ga-field">
                <label className="ga-label">FULL NAME *</label>
                <input
                  className="ga-input"
                  required
                  value={regData.fullName}
                  onChange={(e) => setRegData({ ...regData, fullName: e.target.value })}
                />
              </div>
              <div className="ga-field">
                <label className="ga-label">BADGE ID *</label>
                <input
                  className="ga-input"
                  placeholder="GJ-MS-0042"
                  required
                  value={regData.badgeId}
                  onChange={(e) => setRegData({ ...regData, badgeId: e.target.value })}
                />
              </div>
            </div>

            <div className="ga-row">
              <div className="ga-field">
                <label className="ga-label">OFFICIAL EMAIL *</label>
                <input
                  className="ga-input"
                  type="email"
                  placeholder="officer@gentrack.gov"
                  required
                  value={regData.email}
                  onChange={(e) => setRegData({ ...regData, email: e.target.value })}
                />
              </div>
              <div className="ga-field">
                <label className="ga-label">EMPLOYEE ID *</label>
                <input
                  className="ga-input"
                  placeholder="EMP-2025-001"
                  required
                  value={regData.employeeId}
                  onChange={(e) => setRegData({ ...regData, employeeId: e.target.value })}
                />
              </div>
            </div>

            <div className="ga-row">
              <div className="ga-field">
                <label className="ga-label">DEPARTMENT *</label>
                <select
                  className="ga-input ga-select"
                  required
                  value={regData.department}
                  onChange={(e) => setRegData({ ...regData, department: e.target.value })}
                >
                  <option value="">— Select —</option>
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div className="ga-field">
                <label className="ga-label">DESIGNATION *</label>
                <input
                  className="ga-input"
                  placeholder="e.g. Drug Inspector"
                  required
                  value={regData.designation}
                  onChange={(e) => setRegData({ ...regData, designation: e.target.value })}
                />
              </div>
            </div>

            <div className="ga-row">
              <div className="ga-field">
                <label className="ga-label">PASSWORD *</label>
                <input
                  className="ga-input"
                  type="password"
                  placeholder="Min. 8 characters"
                  minLength={8}
                  required
                  value={regData.password}
                  onChange={(e) => setRegData({ ...regData, password: e.target.value })}
                />
              </div>
              <div className="ga-field">
                <label className="ga-label">CONFIRM PASSWORD *</label>
                <input
                  className="ga-input"
                  type="password"
                  placeholder="Repeat password"
                  required
                  value={regData.confirmPassword}
                  onChange={(e) => setRegData({ ...regData, confirmPassword: e.target.value })}
                />
              </div>
            </div>

            <button className="ga-submit" type="submit" disabled={loading}>
              {loading ? "SUBMITTING..." : "SUBMIT ENROLLMENT REQUEST"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
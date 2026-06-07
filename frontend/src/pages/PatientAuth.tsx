import { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./PatientAuth.css";

const ROLES = ["Patient", "Distributor"];

export default function PatientAuth() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [loginData, setLoginData] = useState({ email: "", password: "" });
  const [regData, setRegData] = useState({
    fullName: "",
    email: "",
    role: "",
    phone: "",
    password: "",
    confirmPassword: "",
  });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);
    try {
      const res = await fetch("http://localhost:5000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginData),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Login failed");
      localStorage.setItem("token", data.token);
      setMessage({ type: "success", text: "Login successful. Redirecting..." });
      setTimeout(() => navigate("/patient/dashboard"), 1200);
    } catch (err: any) {
      setMessage({ type: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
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
          email: regData.email,
          role: regData.role.toLowerCase(),
          phone: regData.phone,
          password: regData.password,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Registration failed");
      setMessage({ type: "success", text: "Account created! You can now log in." });
      setTimeout(() => setTab("login"), 1500);
    } catch (err: any) {
      setMessage({ type: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="pa-root">
      <div className="pa-grid" aria-hidden="true" />

      <div className="pa-container">
        {/* Back */}
        <button className="pa-back" onClick={() => navigate("/")}>
          ← PORTAL SELECT
        </button>

        {/* Header */}
        <div className="pa-header">
          <div className="pa-logo">
            <span className="pa-pill">💊</span>
            <div>
              <div className="pa-brand">GENTRACK</div>
              <div className="pa-role">PATIENT / DISTRIBUTOR PORTAL</div>
            </div>
          </div>
          <div className="pa-public-badge">
            <span className="pa-dot" /> PUBLIC
          </div>
        </div>

        {/* Tabs */}
        <div className="pa-tabs">
          <button
            className={`pa-tab ${tab === "login" ? "pa-tab--active" : ""}`}
            onClick={() => { setTab("login"); setMessage(null); }}
          >
            LOGIN
          </button>
          <button
            className={`pa-tab ${tab === "register" ? "pa-tab--active" : ""}`}
            onClick={() => { setTab("register"); setMessage(null); }}
          >
            REGISTER
          </button>
        </div>

        {/* Message */}
        {message && (
          <div className={`pa-message pa-message--${message.type}`}>
            {message.text}
          </div>
        )}

        {/* ── LOGIN ── */}
        {tab === "login" && (
          <form className="pa-form" onSubmit={handleLogin}>
            <h2 className="pa-form-title">Welcome Back</h2>
            <p className="pa-form-sub">
              Log in to verify medicine batch validity and check expiry status.
              Supply chain details are not accessible from this portal.
            </p>

            <div className="pa-field">
              <label className="pa-label">EMAIL ADDRESS</label>
              <input
                className="pa-input"
                type="email"
                placeholder="your@email.com"
                required
                value={loginData.email}
                onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
              />
            </div>

            <div className="pa-field">
              <label className="pa-label">PASSWORD</label>
              <input
                className="pa-input"
                type="password"
                placeholder="••••••••"
                required
                value={loginData.password}
                onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
              />
            </div>

            <button className="pa-submit" type="submit" disabled={loading}>
              {loading ? "LOGGING IN..." : "LOGIN"}
            </button>

            <p className="pa-switch">
              New here?{" "}
              <button type="button" className="pa-switch-link" onClick={() => setTab("register")}>
                Create Account →
              </button>
            </p>
          </form>
        )}

        {/* ── REGISTER ── */}
        {tab === "register" && (
          <form className="pa-form" onSubmit={handleRegister}>
            <h2 className="pa-form-title">Create Account</h2>
            <p className="pa-form-sub">
              Register as a patient or distributor to verify medicine batch
              authenticity on the Gentrack blockchain.
            </p>

            <div className="pa-field">
              <label className="pa-label">FULL NAME *</label>
              <input
                className="pa-input"
                placeholder="Your full name"
                required
                value={regData.fullName}
                onChange={(e) => setRegData({ ...regData, fullName: e.target.value })}
              />
            </div>

            <div className="pa-field">
              <label className="pa-label">EMAIL ADDRESS *</label>
              <input
                className="pa-input"
                type="email"
                placeholder="your@email.com"
                required
                value={regData.email}
                onChange={(e) => setRegData({ ...regData, email: e.target.value })}
              />
            </div>

            <div className="pa-field">
              <label className="pa-label">ROLE *</label>
              <select
                className="pa-input pa-select"
                required
                value={regData.role}
                onChange={(e) => setRegData({ ...regData, role: e.target.value })}
              >
                <option value="">— I am a... —</option>
                {ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            <div className="pa-field">
              <label className="pa-label">PHONE (OPTIONAL)</label>
              <input
                className="pa-input"
                type="tel"
                placeholder="+91 00000 00000"
                value={regData.phone}
                onChange={(e) => setRegData({ ...regData, phone: e.target.value })}
              />
            </div>

            <div className="pa-field">
              <label className="pa-label">PASSWORD *</label>
              <input
                className="pa-input"
                type="password"
                placeholder="Min. 8 characters"
                minLength={8}
                required
                value={regData.password}
                onChange={(e) => setRegData({ ...regData, password: e.target.value })}
              />
            </div>

            <div className="pa-field">
              <label className="pa-label">CONFIRM PASSWORD *</label>
              <input
                className="pa-input"
                type="password"
                placeholder="Repeat password"
                required
                value={regData.confirmPassword}
                onChange={(e) => setRegData({ ...regData, confirmPassword: e.target.value })}
              />
            </div>

            <button className="pa-submit" type="submit" disabled={loading}>
              {loading ? "CREATING ACCOUNT..." : "CREATE ACCOUNT"}
            </button>

            <p className="pa-switch">
              Already have an account?{" "}
              <button type="button" className="pa-switch-link" onClick={() => setTab("login")}>
                Log in →
              </button>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
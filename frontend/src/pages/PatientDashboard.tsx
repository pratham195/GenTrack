import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "./PatientDashboard.css";

const API = "http://localhost:5000/api";

interface VerifyResult {
  batchId: string; medicineName: string; manufacturer: string;
  expiryDate: string; status: string; isVerified: boolean;
  isFlagged: boolean; isExpired: boolean; isAuthentic: boolean;
}

export default function PatientDashboard() {
  const navigate = useNavigate();
  const [batchId, setBatchId] = useState("");
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{type:string;text:string}|null>(null);
  const [tab, setTab] = useState<"verify"|"report">("verify");

  const [reportData, setReportData] = useState({
    batchId: "", anomalyType: "FAKE_MEDICINE", description: "", severity: "HIGH",
  });
  const [reportLoading, setReportLoading] = useState(false);
  const [reportMessage, setReportMessage] = useState<{type:string;text:string}|null>(null);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) { navigate("/patient/auth"); return; }
    try { JSON.parse(atob(token.split(".")[1])); }
    catch { navigate("/patient/auth"); }
  }, []);

  const authHeaders = () => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  });

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setResult(null); setMessage(null);
    try {
      const res = await fetch(`${API}/batch/${batchId.trim()}/verify`, { headers: authHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Batch not found");
      setResult(data);
    } catch (err: any) { setMessage({ type:"error", text:err.message }); }
    finally { setLoading(false); }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportLoading(true); setReportMessage(null);
    try {
      const res = await fetch(`${API}/batch/report`, {
        method:"POST", headers:authHeaders(),
        body:JSON.stringify(reportData),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Report failed");
      setReportMessage({ type:"success", text:"✅ Report submitted on blockchain. Government officers have been notified." });
      setReportData({ batchId:"", anomalyType:"FAKE_MEDICINE", description:"", severity:"HIGH" });
    } catch (err: any) { setReportMessage({ type:"error", text:err.message }); }
    finally { setReportLoading(false); }
  };

  const logout = () => { localStorage.removeItem("token"); navigate("/"); };

  const getResultStatus = () => {
    if (!result) return null;
    if (result.isExpired) return { label:"EXPIRED", cls:"expired", icon:"⚠" };
    if (result.isFlagged) return { label:"FLAGGED", cls:"flagged", icon:"🚩" };
    if (result.isAuthentic) return { label:"VERIFIED", cls:"authentic", icon:"✓" };
    return { label:"UNVERIFIED", cls:"unverified", icon:"?" };
  };

  const status = getResultStatus();

  return (
    <div className="pd-root">
      <div className="pd-bg" />

      <header className="pd-header">
        <div className="pd-header-left">
          <span className="pd-pill-icon">💊</span>
          <div><div className="pd-brand">GENTRACK</div><div className="pd-role">Patient / Distributor Portal</div></div>
        </div>
        <div className="pd-header-right">
          <div className="pd-public-badge"><span className="pd-dot" /> PUBLIC</div>
          <button className="pd-logout" onClick={logout}>Logout</button>
        </div>
      </header>

      <div className="pd-container">
        <div className="pd-hero">
          <h1 className="pd-hero-title">Verify Your Medicine</h1>
          <p className="pd-hero-sub">Enter the batch ID on your medicine packaging to verify its authenticity and supply chain integrity.</p>
        </div>

        <div className="pd-tabs">
          <button className={`pd-tab ${tab==="verify"?"active":""}`} onClick={() => setTab("verify")}>🔍 Verify Medicine</button>
          <button className={`pd-tab ${tab==="report"?"active":""}`} onClick={() => setTab("report")}>🚩 Report Fake Medicine</button>
        </div>

        {tab === "verify" && (
          <div className="pd-verify-section">
            <form className="pd-search-form" onSubmit={handleVerify}>
              <div className="pd-search-wrap">
                <input className="pd-search-input" placeholder="Enter Batch ID — e.g. BATCH-MFG-001"
                  value={batchId} onChange={e => setBatchId(e.target.value)} required />
                <button className="pd-search-btn" type="submit" disabled={loading}>{loading ? "Checking..." : "Verify"}</button>
              </div>
            </form>

            {message && <div className={`pd-message pd-message--${message.type}`}>{message.text}</div>}

            {result && status && (
              <div className={`pd-result pd-result--${status.cls}`}>
                <div className={`pd-status-banner pd-banner--${status.cls}`}>
                  <span className="pd-status-icon">{status.icon}</span>
                  <div>
                    <div className="pd-status-label">{status.label}</div>
                    <div className="pd-status-sub">
                      {result.isAuthentic && "This medicine has been verified and is safe to use."}
                      {result.isExpired && "This medicine has expired. Do not use."}
                      {result.isFlagged && !result.isExpired && "This batch has been flagged for investigation."}
                      {!result.isAuthentic && !result.isExpired && !result.isFlagged && "This batch has not been lab verified yet."}
                    </div>
                  </div>
                </div>
                <div className="pd-details">
                  <div className="pd-detail-row">
                    <div className="pd-detail-item"><span className="pd-detail-label">BATCH ID</span><strong className="pd-detail-value">{result.batchId}</strong></div>
                    <div className="pd-detail-item"><span className="pd-detail-label">MEDICINE</span><strong className="pd-detail-value">{result.medicineName}</strong></div>
                  </div>
                  <div className="pd-detail-row">
                    <div className="pd-detail-item"><span className="pd-detail-label">MANUFACTURER</span><strong className="pd-detail-value">{result.manufacturer}</strong></div>
                    <div className="pd-detail-item">
                      <span className="pd-detail-label">EXPIRY DATE</span>
                      <strong className={`pd-detail-value ${result.isExpired?"expired-text":""}`}>{result.expiryDate}{result.isExpired && " ⚠ EXPIRED"}</strong>
                    </div>
                  </div>
                  <div className="pd-detail-row">
                    <div className="pd-detail-item"><span className="pd-detail-label">SUPPLY CHAIN STATUS</span><strong className="pd-detail-value">{result.status.replace(/_/g," ")}</strong></div>
                    <div className="pd-detail-item"><span className="pd-detail-label">LAB VERIFIED</span><strong className={`pd-detail-value ${result.isVerified?"verified-text":""}`}>{result.isVerified ? "✓ Yes" : "✗ No"}</strong></div>
                  </div>
                </div>
                {(result.isFlagged || !result.isAuthentic) && (
                  <button className="pd-report-prompt" onClick={() => { setReportData({...reportData, batchId:result.batchId}); setTab("report"); }}>
                    🚩 Report this medicine as suspicious
                  </button>
                )}
              </div>
            )}

            {!result && !loading && (
              <div className="pd-info-cards">
                <div className="pd-info-card"><div className="pd-info-icon">🔐</div><div className="pd-info-title">Blockchain Verified</div><div className="pd-info-text">Every medicine batch is recorded on an immutable blockchain ledger</div></div>
                <div className="pd-info-card"><div className="pd-info-icon">🧪</div><div className="pd-info-title">Lab Tested</div><div className="pd-info-text">All approved medicines have passed government lab quality checks</div></div>
                <div className="pd-info-card"><div className="pd-info-icon">📦</div><div className="pd-info-title">Supply Chain Tracked</div><div className="pd-info-text">Track your medicine from manufacturer to pharmacy in real time</div></div>
              </div>
            )}
          </div>
        )}

        {tab === "report" && (
          <div className="pd-report-section">
            <div className="pd-report-header">
              <h2>Report Suspicious Medicine</h2>
              <p>Your report will be recorded on the blockchain and escalated to government officers. Your name and contact details will be visible to officers for follow-up.</p>
            </div>

            {reportMessage && <div className={`pd-message pd-message--${reportMessage.type}`}>{reportMessage.text}</div>}

            <form className="pd-report-form" onSubmit={handleReport}>
              <div className="pd-field">
                <label>Batch ID *</label>
                <input className="pd-input" placeholder="e.g. BATCH-MFG-001" required
                  value={reportData.batchId} onChange={e => setReportData({...reportData, batchId:e.target.value})} />
              </div>
              <div className="pd-form-row">
                <div className="pd-field">
                  <label>Report Type *</label>
                  <select className="pd-input" value={reportData.anomalyType} onChange={e => setReportData({...reportData, anomalyType:e.target.value})}>
                    <option value="FAKE_MEDICINE">Fake Medicine</option>
                    <option value="TAMPERED_PACKAGING">Tampered Packaging</option>
                    <option value="WRONG_MEDICINE">Wrong Medicine in Package</option>
                    <option value="EXPIRED_MEDICINE">Expired Medicine Being Sold</option>
                    <option value="DUPLICATE_BATCH">Duplicate Batch ID</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div className="pd-field">
                  <label>Severity</label>
                  <select className="pd-input" value={reportData.severity} onChange={e => setReportData({...reportData, severity:e.target.value})}>
                    <option value="HIGH">High — Immediate danger</option>
                    <option value="MEDIUM">Medium — Suspicious</option>
                    <option value="LOW">Low — Minor concern</option>
                  </select>
                </div>
              </div>
              <div className="pd-field">
                <label>Description *</label>
                <textarea className="pd-input pd-textarea" placeholder="Describe what you observed..." required rows={4}
                  value={reportData.description} onChange={e => setReportData({...reportData, description:e.target.value})} />
              </div>
              <div className="pd-notice">
                ℹ Your name, email and role will be recorded on the blockchain along with this report for government traceability.
              </div>
              <button className="pd-submit-btn" type="submit" disabled={reportLoading}>
                {reportLoading ? "Submitting to Blockchain..." : "🚩 Submit Report"}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
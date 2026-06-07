import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "./GovDashboard.css";

const API = "http://localhost:5000/api";

interface ChainStep {
  step: string; handler: string; handlerId: string; location: string;
  timestamp: string; notes: string; txId: string;
  submittedBy?: string; submittedById?: string;
}

interface Anomaly {
  type: string; description: string; detectedAt: string; detectedBy: string; severity: string;
}

interface PatientReport {
  reportId: string; batchId: string; patientName: string; patientEmail: string;
  patientRole: string; anomalyType: string; description: string; severity: string;
  reportedAt: string; status: string; reviewedBy?: string; reviewedAt?: string; reviewNotes?: string;
}

interface Batch {
  batchId: string; medicineName: string; manufacturer: string;
  manufactureDate: string; expiryDate: string; quantity: number; unitPrice: number;
  status: string; currentLocation: string; currentHandler: string;
  supplyChain: ChainStep[]; anomalies: Anomaly[]; patientReports?: PatientReport[];
  isVerified: boolean; isFlagged: boolean; flagReason?: string;
  createdAt: string; updatedAt: string;
}

// ── Supply chain ends at pharmacy now ──
const STATUS_ORDER = ["MANUFACTURED","LAB_TESTING","LAB_APPROVED","IN_WAREHOUSE","REGIONAL_DEPOT"];
const STATUS_LABELS: Record<string, string> = {
  MANUFACTURED: "Manufactured",
  LAB_TESTING: "Lab Testing",
  LAB_APPROVED: "Lab Approved",
  LAB_REJECTED: "Lab Rejected",
  IN_WAREHOUSE: "In Warehouse",
  REGIONAL_DEPOT: "Regional Depot",
};

const REPORT_STATUS_LABELS: Record<string, string> = {
  PENDING: "🕐 Pending", UNDER_REVIEW: "🔍 Under Review",
  RESOLVED: "✅ Resolved", DISMISSED: "❌ Dismissed", FLAG_BATCH: "🚩 Flagged Batch",
};

export default function GovDashboard() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"search"|"create"|"transfer"|"monitor"|"reports">("search");
  const [searchId, setSearchId] = useState("");
  const [batch, setBatch] = useState<Batch | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{type:string;text:string}|null>(null);

  const [allBatches, setAllBatches] = useState<Batch[]>([]);
  const [monitorLoading, setMonitorLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const [flaggedFilter, setFlaggedFilter] = useState(false);
  const [monitorSearch, setMonitorSearch] = useState("");
  const [selectedBatch, setSelectedBatch] = useState<Batch|null>(null);

  const [flagModal, setFlagModal] = useState<{batchId:string;isFlagged:boolean}|null>(null);
  const [flagReason, setFlagReason] = useState("");
  const [flagLoading, setFlagLoading] = useState(false);

  const [reports, setReports] = useState<PatientReport[]>([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [selectedReport, setSelectedReport] = useState<PatientReport|null>(null);
  const [reviewData, setReviewData] = useState({ status: "UNDER_REVIEW", reviewNotes: "" });
  const [reviewLoading, setReviewLoading] = useState(false);

  const [transferData, setTransferData] = useState({
    batchId:"", action:"", handlerName:"", handlerId:"", location:"", notes:"", approved:true,
  });

  const [createData, setCreateData] = useState({
    batchId:"", medicineName:"", manufacturer:"", manufacturerId:"",
    manufactureDate:"", expiryDate:"", quantity:"", unitPrice:"",
    compositionNotes:"", storageCondition:"", location:"",
  });

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) { navigate("/government/auth"); return; }
    try { JSON.parse(atob(token.split(".")[1])); } catch { navigate("/government/auth"); }
  }, []);

  const authHeaders = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` });

  const fetchAllBatches = async () => {
    setMonitorLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (flaggedFilter) params.set("flagged", "true");
      const res = await fetch(`${API}/batch?${params}`, { headers: authHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setAllBatches(data || []);
    } catch (err: any) { setMessage({ type:"error", text:err.message }); }
    finally { setMonitorLoading(false); }
  };

  const fetchReports = async () => {
    setReportsLoading(true);
    try {
      const res = await fetch(`${API}/batch/reports`, { headers: authHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setReports(data || []);
    } catch (err: any) { setMessage({ type:"error", text:err.message }); }
    finally { setReportsLoading(false); }
  };

  useEffect(() => { if (tab === "monitor") fetchAllBatches(); }, [tab, statusFilter, flaggedFilter]);
  useEffect(() => { if (tab === "reports") fetchReports(); }, [tab]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setBatch(null); setMessage(null);
    try {
      const res = await fetch(`${API}/batch/${searchId.trim()}`, { headers: authHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Batch not found");
      setBatch(data);
    } catch (err: any) { setMessage({ type:"error", text:err.message }); }
    finally { setLoading(false); }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setMessage(null);
    try {
      const res = await fetch(`${API}/batch/create`, {
        method:"POST", headers:authHeaders(),
        body:JSON.stringify({ ...createData, quantity:parseInt(createData.quantity), unitPrice:parseFloat(createData.unitPrice) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setMessage({ type:"success", text:`✅ Batch ${data.batchId} created on blockchain!` });
      setCreateData({ batchId:"", medicineName:"", manufacturer:"", manufacturerId:"", manufactureDate:"", expiryDate:"", quantity:"", unitPrice:"", compositionNotes:"", storageCondition:"", location:"" });
    } catch (err: any) { setMessage({ type:"error", text:err.message }); }
    finally { setLoading(false); }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setMessage(null);
    try {
      const res = await fetch(`${API}/batch/transfer`, {
        method:"POST", headers:authHeaders(), body:JSON.stringify(transferData),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setMessage({ type:"success", text:`✅ Transfer recorded on blockchain!` });
      setTransferData({ batchId:"", action:"", handlerName:"", handlerId:"", location:"", notes:"", approved:true });
    } catch (err: any) { setMessage({ type:"error", text:err.message }); }
    finally { setLoading(false); }
  };

  const handleFlag = async () => {
    if (!flagModal) return;
    setFlagLoading(true);
    try {
      const endpoint = flagModal.isFlagged ? "unflag" : "flag";
      const body: any = { batchId: flagModal.batchId };
      if (!flagModal.isFlagged) body.reason = flagReason;
      const res = await fetch(`${API}/batch/${endpoint}`, { method:"POST", headers:authHeaders(), body:JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setFlagModal(null); setFlagReason("");
      fetchAllBatches();
      setMessage({ type:"success", text:`✅ Batch ${flagModal.isFlagged ? "unflagged" : "flagged"} on blockchain!` });
    } catch (err: any) { setMessage({ type:"error", text:err.message }); }
    finally { setFlagLoading(false); }
  };

  const handleReviewReport = async () => {
    if (!selectedReport) return;
    setReviewLoading(true);
    try {
      const res = await fetch(`${API}/batch/report-action`, {
        method:"POST", headers:authHeaders(),
        body:JSON.stringify({ reportId:selectedReport.reportId, ...reviewData }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setSelectedReport(null); setReviewData({ status:"UNDER_REVIEW", reviewNotes:"" });
      fetchReports();
      setMessage({ type:"success", text:"✅ Report updated!" });
    } catch (err: any) { setMessage({ type:"error", text:err.message }); }
    finally { setReviewLoading(false); }
  };

  const getStatusIndex = (status: string) => STATUS_ORDER.indexOf(status);
  const logout = () => { localStorage.removeItem("token"); navigate("/"); };

  const filteredBatches = allBatches.filter(b => {
    if (!monitorSearch) return true;
    const q = monitorSearch.toLowerCase();
    return b.batchId.toLowerCase().includes(q) || b.medicineName.toLowerCase().includes(q) || b.manufacturer.toLowerCase().includes(q);
  });

  const stats = {
    total: allBatches.length,
    flagged: allBatches.filter(b => b.isFlagged).length,
    atPharmacy: allBatches.filter(b => b.status === "REGIONAL_DEPOT").length,
    inProgress: allBatches.filter(b => b.status !== "REGIONAL_DEPOT" && b.status !== "LAB_REJECTED").length,
  };

  const pendingReports = reports.filter(r => r.status === "PENDING").length;

  const renderTimeline = (supplyChain: ChainStep[]) => (
    <div className="gd-timeline">
      {supplyChain.map((step, i) => (
        <div key={i} className="gd-timeline-item">
          <div className="gd-timeline-dot" />
          <div className="gd-timeline-content">
            <div className="gd-timeline-header">
              <span className="gd-timeline-step">{STATUS_LABELS[step.step] || step.step}</span>
              <span className="gd-timeline-time">{new Date(step.timestamp).toLocaleString()}</span>
            </div>
            <div className="gd-timeline-handler">👤 {step.handler} — 📍 {step.location}</div>
            {step.submittedBy && <div className="gd-timeline-notes">🏛 Recorded by: {step.submittedBy}{step.submittedById ? ` (${step.submittedById})` : ""}</div>}
            {step.notes && <div className="gd-timeline-notes">{step.notes}</div>}
            <div className="gd-timeline-tx">TX: {step.txId}</div>
          </div>
        </div>
      ))}
    </div>
  );

  const renderBatchDetail = (b: Batch, showFlagBtn = false) => (
    <div className="gd-monitor-detail">
      <div className="gd-monitor-detail-header">
        <div>
          <div className="gd-batch-id">{b.batchId}</div>
          <div className="gd-batch-medicine">{b.medicineName}</div>
        </div>
        <div style={{ display:"flex", gap:"0.5rem", alignItems:"center", flexWrap:"wrap" }}>
          <span className={`gd-status-badge gd-status--${b.status}`}>{STATUS_LABELS[b.status] || b.status}</span>
          {b.isVerified && <span className="gd-badge gd-badge--verified">✓ Verified</span>}
          {b.isFlagged && <span className="gd-badge gd-badge--flagged">⚠ Flagged</span>}
          {showFlagBtn && (
            <button className={`gd-flag-btn ${b.isFlagged ? "gd-flag-btn--unflag" : "gd-flag-btn--flag"}`}
              onClick={(e) => { e.stopPropagation(); setFlagModal({ batchId:b.batchId, isFlagged:b.isFlagged }); }}>
              {b.isFlagged ? "🔓 Unflag" : "🚩 Flag"}
            </button>
          )}
          <button className="gd-close-btn" onClick={() => setSelectedBatch(null)}>✕</button>
        </div>
      </div>

      {b.isFlagged && b.flagReason && <div className="gd-flag-reason">⚠ Flag Reason: {b.flagReason}</div>}

      <div className="gd-info-grid" style={{ marginBottom:"1.5rem" }}>
        <div className="gd-info-item"><span>Manufacturer</span><strong>{b.manufacturer}</strong></div>
        <div className="gd-info-item"><span>Expiry Date</span><strong>{b.expiryDate}</strong></div>
        <div className="gd-info-item"><span>Quantity</span><strong>{b.quantity}</strong></div>
        <div className="gd-info-item"><span>Current Handler</span><strong>{b.currentHandler}</strong></div>
        <div className="gd-info-item"><span>Current Location</span><strong>{b.currentLocation}</strong></div>
        <div className="gd-info-item"><span>Created At</span><strong>{new Date(b.createdAt).toLocaleDateString()}</strong></div>
      </div>

      <div className="gd-section">
        <div className="gd-section-title">SUPPLY CHAIN PROGRESS</div>
        <div className="gd-progress-track">
          {STATUS_ORDER.map((s, i) => {
            const currentIdx = getStatusIndex(b.status);
            const isDone = i <= currentIdx; const isCurrent = i === currentIdx;
            return (
              <div key={s} className={`gd-progress-step ${isDone?"done":""} ${isCurrent?"current":""}`}>
                <div className="gd-progress-dot" />
                <div className="gd-progress-label">{STATUS_LABELS[s]}</div>
                {i < STATUS_ORDER.length-1 && <div className={`gd-progress-line ${isDone && i<currentIdx?"done":""}`} />}
              </div>
            );
          })}
        </div>
      </div>

      <div className="gd-section">
        <div className="gd-section-title">BLOCKCHAIN TRANSACTION HISTORY</div>
        {renderTimeline(b.supplyChain)}
      </div>

      {b.anomalies.length > 0 && (
        <div className="gd-section">
          <div className="gd-section-title">⚠ ANOMALIES</div>
          {b.anomalies.map((a, i) => (
            <div key={i} className={`gd-anomaly gd-anomaly--${a.severity.toLowerCase()}`}>
              <div className="gd-anomaly-type">{a.type}</div>
              <div className="gd-anomaly-desc">{a.description}</div>
              <div className="gd-anomaly-meta">by {a.detectedBy} · {new Date(a.detectedAt).toLocaleString()}</div>
            </div>
          ))}
        </div>
      )}

      {b.patientReports && b.patientReports.length > 0 && (
        <div className="gd-section">
          <div className="gd-section-title">🚩 PATIENT REPORTS ({b.patientReports.length})</div>
          {b.patientReports.map((r, i) => (
            <div key={i} className={`gd-patient-report gd-report-${r.status.toLowerCase()}`}>
              <div className="gd-report-header">
                <span className="gd-report-type">{r.anomalyType.replace(/_/g," ")}</span>
                <span className={`gd-report-status gd-rs-${r.status.toLowerCase()}`}>{REPORT_STATUS_LABELS[r.status] || r.status}</span>
              </div>
              <div className="gd-report-patient">👤 {r.patientName} ({r.patientRole}) · {r.patientEmail}</div>
              <div className="gd-report-desc">{r.description}</div>
              <div className="gd-report-meta">{new Date(r.reportedAt).toLocaleString()} · Severity: {r.severity}</div>
              {r.reviewedBy && <div className="gd-report-review">Reviewed by {r.reviewedBy}: {r.reviewNotes}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="gd-root">
      <div className="gd-grid" />
      <header className="gd-header">
        <div className="gd-header-left">
          <span className="gd-hex">⬡</span>
          <div><div className="gd-brand">GENTRACK</div><div className="gd-role">Government Officer Portal</div></div>
        </div>
        <div className="gd-header-right">
          <div className="gd-ca-badge"><span className="gd-dot" /> CA VERIFIED</div>
          <button className="gd-logout" onClick={logout}>Logout</button>
        </div>
      </header>

      <div className="gd-container">
        <div className="gd-tabs">
          <button className={`gd-tab ${tab==="search"?"active":""}`} onClick={() => { setTab("search"); setMessage(null); }}>🔍 Search Batch</button>
          <button className={`gd-tab ${tab==="create"?"active":""}`} onClick={() => { setTab("create"); setMessage(null); }}>➕ Create Batch</button>
          <button className={`gd-tab ${tab==="transfer"?"active":""}`} onClick={() => { setTab("transfer"); setMessage(null); }}>🔄 Submit Transfer</button>
          <button className={`gd-tab ${tab==="monitor"?"active":""}`} onClick={() => { setTab("monitor"); setMessage(null); setSelectedBatch(null); }}>📊 Monitor</button>
          <button className={`gd-tab ${tab==="reports"?"active":""}`} onClick={() => { setTab("reports"); setMessage(null); }}>
            🚩 Reports {pendingReports > 0 && <span className="gd-badge-count">{pendingReports}</span>}
          </button>
        </div>

        {message && <div className={`gd-message gd-message--${message.type}`}>{message.text}</div>}

        {/* FLAG MODAL */}
        {flagModal && (
          <div className="gd-modal-overlay" onClick={() => setFlagModal(null)}>
            <div className="gd-modal" onClick={e => e.stopPropagation()}>
              <h3 className="gd-modal-title">{flagModal.isFlagged ? "🔓 Unflag Batch" : "🚩 Flag Batch"}</h3>
              <p className="gd-modal-sub">Batch: <strong>{flagModal.batchId}</strong></p>
              {!flagModal.isFlagged && (
                <div className="gd-field" style={{ marginBottom:"1rem" }}>
                  <label>Reason for flagging *</label>
                  <textarea className="gd-input gd-textarea-sm" rows={3} placeholder="e.g. Suspected counterfeit packaging..."
                    value={flagReason} onChange={e => setFlagReason(e.target.value)} />
                </div>
              )}
              {flagModal.isFlagged && <p className="gd-modal-sub" style={{ marginBottom:"1rem" }}>This will remove the flag and record it on blockchain.</p>}
              <div className="gd-modal-actions">
                <button className="gd-btn" onClick={() => setFlagModal(null)}>Cancel</button>
                <button className={`gd-btn ${flagModal.isFlagged ? "" : "gd-btn--danger"}`}
                  disabled={flagLoading || (!flagModal.isFlagged && !flagReason.trim())} onClick={handleFlag}>
                  {flagLoading ? "Processing..." : flagModal.isFlagged ? "Unflag Batch" : "🚩 Flag Batch"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* REVIEW MODAL */}
        {selectedReport && (
          <div className="gd-modal-overlay" onClick={() => setSelectedReport(null)}>
            <div className="gd-modal gd-modal--wide" onClick={e => e.stopPropagation()}>
              <h3 className="gd-modal-title">Review Patient Report</h3>
              <div className="gd-report-modal-info">
                <div><strong>Batch:</strong> {selectedReport.batchId}</div>
                <div><strong>Patient:</strong> {selectedReport.patientName} ({selectedReport.patientRole})</div>
                <div><strong>Email:</strong> {selectedReport.patientEmail}</div>
                <div><strong>Type:</strong> {selectedReport.anomalyType.replace(/_/g," ")}</div>
                <div><strong>Severity:</strong> {selectedReport.severity}</div>
                <div><strong>Reported:</strong> {new Date(selectedReport.reportedAt).toLocaleString()}</div>
                <div className="gd-report-modal-desc"><strong>Description:</strong> {selectedReport.description}</div>
              </div>
              <div className="gd-field" style={{ marginBottom:"1rem" }}>
                <label>Action *</label>
                <select className="gd-input" value={reviewData.status} onChange={e => setReviewData({ ...reviewData, status:e.target.value })}>
                  <option value="UNDER_REVIEW">🔍 Mark Under Review</option>
                  <option value="FLAG_BATCH">🚩 Flag Batch</option>
                  <option value="RESOLVED">✅ Mark Resolved</option>
                  <option value="DISMISSED">❌ Dismiss Report</option>
                </select>
              </div>
              <div className="gd-field" style={{ marginBottom:"1rem" }}>
                <label>Review Notes</label>
                <textarea className="gd-input gd-textarea-sm" rows={3} placeholder="Add review notes..."
                  value={reviewData.reviewNotes} onChange={e => setReviewData({ ...reviewData, reviewNotes:e.target.value })} />
              </div>
              <div className="gd-modal-actions">
                <button className="gd-btn" onClick={() => setSelectedReport(null)}>Cancel</button>
                <button className="gd-btn gd-btn--primary" disabled={reviewLoading} onClick={handleReviewReport}>
                  {reviewLoading ? "Processing..." : "Submit Review"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SEARCH */}
        {tab === "search" && (
          <div className="gd-panel">
            <h2 className="gd-panel-title">Search Medicine Batch</h2>
            <form className="gd-search-form" onSubmit={handleSearch}>
              <input className="gd-input" placeholder="Enter Batch ID" value={searchId} onChange={e => setSearchId(e.target.value)} required />
              <button className="gd-btn" type="submit" disabled={loading}>{loading ? "Searching..." : "Search"}</button>
            </form>
            {batch && (
              <div className="gd-batch-result">
                <div className="gd-batch-header">
                  <div><div className="gd-batch-id">{batch.batchId}</div><div className="gd-batch-medicine">{batch.medicineName}</div></div>
                  <div className="gd-badges">
                    <span className={`gd-status-badge gd-status--${batch.status}`}>{STATUS_LABELS[batch.status] || batch.status}</span>
                    {batch.isVerified && <span className="gd-badge gd-badge--verified">✓ Verified</span>}
                    {batch.isFlagged && <span className="gd-badge gd-badge--flagged">⚠ Flagged</span>}
                  </div>
                </div>
                <div className="gd-info-grid">
                  <div className="gd-info-item"><span>Manufacturer</span><strong>{batch.manufacturer}</strong></div>
                  <div className="gd-info-item"><span>Manufacture Date</span><strong>{batch.manufactureDate}</strong></div>
                  <div className="gd-info-item"><span>Expiry Date</span><strong>{batch.expiryDate}</strong></div>
                  <div className="gd-info-item"><span>Quantity</span><strong>{batch.quantity}</strong></div>
                  <div className="gd-info-item"><span>Current Handler</span><strong>{batch.currentHandler}</strong></div>
                  <div className="gd-info-item"><span>Current Location</span><strong>{batch.currentLocation}</strong></div>
                </div>
                <div className="gd-section">
                  <div className="gd-section-title">SUPPLY CHAIN PROGRESS</div>
                  <div className="gd-progress-track">
                    {STATUS_ORDER.map((s, i) => {
                      const ci = getStatusIndex(batch.status); const isDone = i<=ci; const isCurrent = i===ci;
                      return (
                        <div key={s} className={`gd-progress-step ${isDone?"done":""} ${isCurrent?"current":""}`}>
                          <div className="gd-progress-dot" />
                          <div className="gd-progress-label">{STATUS_LABELS[s]}</div>
                          {i < STATUS_ORDER.length-1 && <div className={`gd-progress-line ${isDone && i<ci?"done":""}`} />}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="gd-section">
                  <div className="gd-section-title">BLOCKCHAIN TRANSACTION HISTORY</div>
                  {renderTimeline(batch.supplyChain)}
                </div>
                {batch.anomalies.length > 0 && (
                  <div className="gd-section">
                    <div className="gd-section-title">⚠ ANOMALIES</div>
                    {batch.anomalies.map((a, i) => (
                      <div key={i} className={`gd-anomaly gd-anomaly--${a.severity.toLowerCase()}`}>
                        <div className="gd-anomaly-type">{a.type}</div>
                        <div className="gd-anomaly-desc">{a.description}</div>
                        <div className="gd-anomaly-meta">by {a.detectedBy} · {new Date(a.detectedAt).toLocaleString()}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* CREATE */}
        {tab === "create" && (
          <div className="gd-panel">
            <h2 className="gd-panel-title">Create Medicine Batch on Blockchain</h2>
            <form className="gd-form" onSubmit={handleCreateBatch}>
              <div className="gd-form-row">
                <div className="gd-field"><label>Batch ID *</label><input className="gd-input" placeholder="BATCH-MFG-001" required value={createData.batchId} onChange={e => setCreateData({...createData, batchId:e.target.value})} /></div>
                <div className="gd-field"><label>Medicine Name *</label><input className="gd-input" placeholder="Paracetamol 500mg" required value={createData.medicineName} onChange={e => setCreateData({...createData, medicineName:e.target.value})} /></div>
              </div>
              <div className="gd-form-row">
                <div className="gd-field"><label>Manufacturer *</label><input className="gd-input" placeholder="Sun Pharma" required value={createData.manufacturer} onChange={e => setCreateData({...createData, manufacturer:e.target.value})} /></div>
                <div className="gd-field"><label>Manufacturer ID *</label><input className="gd-input" placeholder="MFG-001" required value={createData.manufacturerId} onChange={e => setCreateData({...createData, manufacturerId:e.target.value})} /></div>
              </div>
              <div className="gd-form-row">
                <div className="gd-field"><label>Manufacture Date *</label><input className="gd-input" type="date" required value={createData.manufactureDate} onChange={e => setCreateData({...createData, manufactureDate:e.target.value})} /></div>
                <div className="gd-field"><label>Expiry Date *</label><input className="gd-input" type="date" required value={createData.expiryDate} onChange={e => setCreateData({...createData, expiryDate:e.target.value})} /></div>
              </div>
              <div className="gd-form-row">
                <div className="gd-field"><label>Quantity *</label><input className="gd-input" type="number" placeholder="10000" required value={createData.quantity} onChange={e => setCreateData({...createData, quantity:e.target.value})} /></div>
                <div className="gd-field"><label>Unit Price (₹) *</label><input className="gd-input" type="number" step="0.01" placeholder="12.50" required value={createData.unitPrice} onChange={e => setCreateData({...createData, unitPrice:e.target.value})} /></div>
              </div>
              <div className="gd-field"><label>Composition Notes</label><input className="gd-input" placeholder="Active ingredient..." value={createData.compositionNotes} onChange={e => setCreateData({...createData, compositionNotes:e.target.value})} /></div>
              <div className="gd-form-row">
                <div className="gd-field"><label>Storage Condition</label><input className="gd-input" placeholder="Store below 25°C" value={createData.storageCondition} onChange={e => setCreateData({...createData, storageCondition:e.target.value})} /></div>
                <div className="gd-field"><label>Manufacturing Location *</label><input className="gd-input" placeholder="Ahmedabad, Gujarat" required value={createData.location} onChange={e => setCreateData({...createData, location:e.target.value})} /></div>
              </div>
              <button className="gd-btn gd-btn--full" type="submit" disabled={loading}>{loading ? "Recording on Blockchain..." : "⬡ Create Batch on Blockchain"}</button>
            </form>
          </div>
        )}

        {/* TRANSFER */}
        {tab === "transfer" && (
          <div className="gd-panel">
            <h2 className="gd-panel-title">Submit Supply Chain Transfer</h2>
            <form className="gd-form" onSubmit={handleTransfer}>
              <div className="gd-form-row">
                <div className="gd-field"><label>Batch ID *</label><input className="gd-input" placeholder="BATCH-MFG-001" required value={transferData.batchId} onChange={e => setTransferData({...transferData, batchId:e.target.value})} /></div>
                <div className="gd-field"><label>Transfer Action *</label>
                  <select className="gd-input" required value={transferData.action} onChange={e => setTransferData({...transferData, action:e.target.value})}>
                    <option value="">— Select Action —</option>
                    <option value="SendToLab">Send to Lab Testing</option>
                    <option value="LabResult">Lab Result (Approve/Reject)</option>
                    <option value="SendToWarehouse">Send to Warehouse</option>
                    <option value="SendToRegionalDepot">Send to Regional Depot</option>
                  </select>
                </div>
              </div>
              {transferData.action === "LabResult" && (
                <div className="gd-field"><label>Lab Decision</label>
                  <select className="gd-input" value={transferData.approved?"true":"false"} onChange={e => setTransferData({...transferData, approved:e.target.value==="true"})}>
                    <option value="true">✅ Approved</option>
                    <option value="false">❌ Rejected</option>
                  </select>
                </div>
              )}
              <div className="gd-form-row">
                <div className="gd-field"><label>Handler Name *</label><input className="gd-input" placeholder="e.g. Central Lab Mumbai" required value={transferData.handlerName} onChange={e => setTransferData({...transferData, handlerName:e.target.value})} /></div>
                <div className="gd-field"><label>Handler ID *</label><input className="gd-input" placeholder="e.g. LAB-001" required value={transferData.handlerId} onChange={e => setTransferData({...transferData, handlerId:e.target.value})} /></div>
              </div>
              <div className="gd-field"><label>Location *</label><input className="gd-input" placeholder="e.g. Mumbai, Maharashtra" required value={transferData.location} onChange={e => setTransferData({...transferData, location:e.target.value})} /></div>
              <div className="gd-field"><label>Notes</label><input className="gd-input" placeholder="Additional notes..." value={transferData.notes} onChange={e => setTransferData({...transferData, notes:e.target.value})} /></div>
              <button className="gd-btn gd-btn--full" type="submit" disabled={loading}>{loading ? "Submitting to Blockchain..." : "⬡ Submit Transfer"}</button>
            </form>
          </div>
        )}

        {/* MONITOR */}
        {tab === "monitor" && (
          <div>
            <div className="gd-stats-row">
              <div className="gd-stat-card"><div className="gd-stat-num">{stats.total}</div><div className="gd-stat-label">Total Batches</div></div>
              <div className="gd-stat-card"><div className="gd-stat-num" style={{color:"#2563eb"}}>{stats.inProgress}</div><div className="gd-stat-label">In Progress</div></div>
              <div className="gd-stat-card"><div className="gd-stat-num" style={{color:"#16a34a"}}>{stats.atPharmacy}</div><div className="gd-stat-label">At Regional Depot</div></div>
              <div className="gd-stat-card"><div className="gd-stat-num" style={{color:"#c53030"}}>{stats.flagged}</div><div className="gd-stat-label">Flagged</div></div>
            </div>
            <div className="gd-monitor-filters">
              <input className="gd-input gd-monitor-search" placeholder="🔍 Search by batch ID, medicine or manufacturer..." value={monitorSearch} onChange={e => setMonitorSearch(e.target.value)} />
              <select className="gd-input gd-monitor-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                <option value="">All Statuses</option>
                <option value="MANUFACTURED">Manufactured</option>
                <option value="LAB_TESTING">Lab Testing</option>
                <option value="LAB_APPROVED">Lab Approved</option>
                <option value="LAB_REJECTED">Lab Rejected</option>
                <option value="IN_WAREHOUSE">In Warehouse</option>
                <option value="REGIONAL_DEPOT">Regional Depot</option>
              </select>
              <button className={`gd-btn gd-filter-flag-btn ${flaggedFilter?"active":""}`} onClick={() => setFlaggedFilter(!flaggedFilter)}>
                ⚠ {flaggedFilter ? "Flagged Only" : "Show All"}
              </button>
              <button className="gd-btn" onClick={fetchAllBatches} disabled={monitorLoading}>{monitorLoading ? "Loading..." : "↻ Refresh"}</button>
            </div>

            {selectedBatch && (
              <div className="gd-panel" style={{marginBottom:"1.5rem"}}>
                {renderBatchDetail(selectedBatch, true)}
              </div>
            )}

            {monitorLoading ? (
              <div className="gd-monitor-empty">Loading batches from blockchain...</div>
            ) : filteredBatches.length === 0 ? (
              <div className="gd-monitor-empty">No batches found.</div>
            ) : (
              <div className="gd-batch-list">
                {filteredBatches.map(b => (
                  <div key={b.batchId} className={`gd-batch-row ${selectedBatch?.batchId===b.batchId?"selected":""}`}
                    onClick={() => setSelectedBatch(selectedBatch?.batchId===b.batchId ? null : b)}>
                    <div className="gd-batch-row-left">
                      <div className="gd-batch-row-id">{b.batchId}</div>
                      <div className="gd-batch-row-name">{b.medicineName}</div>
                      <div className="gd-batch-row-mfg">{b.manufacturer}</div>
                    </div>
                    <div className="gd-batch-row-mid">
                      <div className="gd-batch-row-location">📍 {b.currentLocation}</div>
                      <div className="gd-batch-row-date">Expiry: {b.expiryDate}</div>
                    </div>
                    <div className="gd-batch-row-right">
                      <span className={`gd-status-badge gd-status--${b.status}`}>{STATUS_LABELS[b.status] || b.status}</span>
                      <div className="gd-batch-row-badges">
                        {b.isVerified && <span className="gd-badge gd-badge--verified">✓</span>}
                        {b.isFlagged && <span className="gd-badge gd-badge--flagged">⚠</span>}
                        {b.anomalies?.length > 0 && <span className="gd-badge gd-badge--anomaly">{b.anomalies.length} issues</span>}
                      </div>
                    </div>
                    <div className="gd-batch-row-flag" onClick={e => { e.stopPropagation(); setFlagModal({ batchId:b.batchId, isFlagged:b.isFlagged }); }}>
                      {b.isFlagged ? "🔓" : "🚩"}
                    </div>
                    <div className="gd-batch-row-arrow">{selectedBatch?.batchId===b.batchId ? "▲" : "▼"}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* REPORTS */}
        {tab === "reports" && (
          <div>
            <div className="gd-panel-title" style={{marginBottom:"1rem"}}>🚩 Patient Reports</div>
            <button className="gd-btn" style={{marginBottom:"1.5rem"}} onClick={fetchReports} disabled={reportsLoading}>
              {reportsLoading ? "Loading..." : "↻ Refresh"}
            </button>
            {reportsLoading ? (
              <div className="gd-monitor-empty">Loading reports...</div>
            ) : reports.length === 0 ? (
              <div className="gd-monitor-empty">No patient reports found.</div>
            ) : (
              <div className="gd-reports-list">
                {reports.map((r, i) => (
                  <div key={i} className={`gd-report-card gd-report-card--${r.status.toLowerCase()}`}>
                    <div className="gd-report-card-header">
                      <div>
                        <div className="gd-report-card-batch">{r.batchId}</div>
                        <div className="gd-report-card-type">{r.anomalyType.replace(/_/g," ")}</div>
                      </div>
                      <div style={{display:"flex", gap:"0.5rem", alignItems:"center"}}>
                        <span className={`gd-severity-badge gd-sev-${r.severity.toLowerCase()}`}>{r.severity}</span>
                        <span className={`gd-rs-badge gd-rs-${r.status.toLowerCase()}`}>{REPORT_STATUS_LABELS[r.status] || r.status}</span>
                      </div>
                    </div>
                    <div className="gd-report-card-patient">👤 <strong>{r.patientName}</strong> · {r.patientRole} · {r.patientEmail}</div>
                    <div className="gd-report-card-desc">{r.description}</div>
                    <div className="gd-report-card-footer">
                      <span className="gd-report-card-time">{new Date(r.reportedAt).toLocaleString()}</span>
                      {r.status === "PENDING" || r.status === "UNDER_REVIEW" ? (
                        <button className="gd-btn gd-btn-sm" onClick={() => { setSelectedReport(r); setReviewData({ status:"UNDER_REVIEW", reviewNotes:"" }); }}>Review</button>
                      ) : (
                        <span className="gd-report-reviewed">Reviewed by {r.reviewedBy}</span>
                      )}
                    </div>
                    {r.reviewNotes && <div className="gd-report-review-note">📝 {r.reviewNotes}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
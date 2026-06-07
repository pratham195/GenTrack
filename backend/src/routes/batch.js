const express = require("express");
const jwt = require("jsonwebtoken");
const { Gateway, Wallets } = require("fabric-network");
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

const router = express.Router();

const TEST_NETWORK = path.join(process.env.HOME, "gentrack/fabric-samples/test-network");
const CCP_PATH = path.join(TEST_NETWORK, "organizations/peerOrganizations/org1.example.com/connection-org1.json");
const WALLET_PATH = path.join(__dirname, "../fabric-wallet");
const CHANNEL = "mychannel";
const CHAINCODE = "gentrack";

function loadCCP() {
  return JSON.parse(fs.readFileSync(CCP_PATH, "utf8"));
}

async function getWallet() {
  const wallet = await Wallets.newFileSystemWallet(WALLET_PATH);
  const identity = await wallet.get("admin");
  if (identity) return wallet;
  const ORG1_MSP = path.join(TEST_NETWORK, "organizations/peerOrganizations/org1.example.com/users/Admin@org1.example.com/msp");
  const certDir = path.join(ORG1_MSP, "signcerts");
  const keyDir = path.join(ORG1_MSP, "keystore");
  const certFiles = fs.readdirSync(certDir);
  const keyFiles = fs.readdirSync(keyDir);
  if (!certFiles.length || !keyFiles.length) throw new Error("Admin MSP credentials not found.");
  await wallet.put("admin", {
    credentials: {
      certificate: fs.readFileSync(path.join(certDir, certFiles[0])).toString(),
      privateKey: fs.readFileSync(path.join(keyDir, keyFiles[0])).toString(),
    },
    mspId: "Org1MSP", type: "X.509",
  });
  console.log("[Fabric] ✅ Org1 Admin loaded into wallet");
  return wallet;
}

async function getContract() {
  const ccp = loadCCP();
  const wallet = await getWallet();
  const gateway = new Gateway();
  await gateway.connect(ccp, { wallet, identity: "admin", discovery: { enabled: true, asLocalhost: true } });
  const network = await gateway.getNetwork(CHANNEL);
  const contract = network.getContract(CHAINCODE);
  return { contract, gateway };
}

function verifyGovToken(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return res.status(401).json({ message: "Unauthorized" });
  try {
    const decoded = jwt.verify(auth.split(" ")[1], process.env.JWT_SECRET || "SECRET_KEY");
    if (decoded.role !== "government") return res.status(403).json({ message: "Government officers only" });
    req.user = decoded;
    next();
  } catch { return res.status(401).json({ message: "Invalid token" }); }
}

function verifyAnyToken(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return res.status(401).json({ message: "Unauthorized" });
  try {
    const decoded = jwt.verify(auth.split(" ")[1], process.env.JWT_SECRET || "SECRET_KEY");
    req.user = decoded;
    next();
  } catch { return res.status(401).json({ message: "Invalid token" }); }
}

async function getUserDetails(userId) {
  try {
    const User = require("../models/user");
    const user = await User.findById(userId);
    return { name: user?.fullName || "Unknown", id: user?.employeeId || user?.badgeId || String(userId), email: user?.email || "", role: user?.role || "unknown" };
  } catch { return { name: "Unknown", id: String(userId), email: "", role: "unknown" }; }
}

// ── MongoDB: Officer Activity ──
const BatchActivitySchema = new mongoose.Schema({
  batchId: { type: String, required: true, index: true },
  action: { type: String, required: true },
  step: { type: String, required: true },
  officerName: { type: String, required: true },
  officerId: { type: String, required: true },
  officerEmail: { type: String, default: "" },
  timestamp: { type: String, required: true },
  notes: { type: String, default: "" },
  txId: { type: String, default: "" },
});
const BatchActivity = mongoose.models.BatchActivity || mongoose.model("BatchActivity", BatchActivitySchema);

// ── MongoDB: Patient Reports ──
const PatientReportSchema = new mongoose.Schema({
  reportId: { type: String, required: true, unique: true },
  batchId: { type: String, required: true, index: true },
  patientName: { type: String, required: true },
  patientEmail: { type: String, default: "" },
  patientRole: { type: String, default: "patient" },
  anomalyType: { type: String, required: true },
  description: { type: String, required: true },
  severity: { type: String, enum: ["LOW", "MEDIUM", "HIGH"], default: "MEDIUM" },
  reportedAt: { type: String, required: true },
  status: { type: String, enum: ["PENDING", "UNDER_REVIEW", "RESOLVED", "DISMISSED", "FLAG_BATCH"], default: "PENDING" },
  reviewedBy: { type: String, default: "" },
  reviewedAt: { type: String, default: "" },
  reviewNotes: { type: String, default: "" },
});
const PatientReport = mongoose.models.PatientReport || mongoose.model("PatientReport", PatientReportSchema);

async function recordActivity(batchId, action, step, officer, notes = "", txId = "") {
  try {
    await BatchActivity.create({ batchId, action, step, officerName: officer.name, officerId: officer.id, officerEmail: officer.email || "", timestamp: new Date().toISOString(), notes, txId });
  } catch (err) { console.error("[MongoDB] Activity record failed:", err.message); }
}

async function attachOfficerActivity(batchData) {
  try {
    const activities = await BatchActivity.find({ batchId: batchData.batchId }).sort({ timestamp: 1 });
    if (batchData.supplyChain && activities.length > 0) {
      batchData.supplyChain = batchData.supplyChain.map((step) => {
        const activity = activities.find(a => a.step === step.step && !a._matched);
        if (activity) { activity._matched = true; return { ...step, submittedBy: activity.officerName, submittedById: activity.officerId, submittedByEmail: activity.officerEmail }; }
        return step;
      });
    }
    batchData.officerActivity = activities.map(a => ({ action: a.action, step: a.step, officerName: a.officerName, officerId: a.officerId, officerEmail: a.officerEmail, timestamp: a.timestamp, notes: a.notes, txId: a.txId }));
  } catch (err) { console.error("[MongoDB] Failed to attach activity:", err.message); batchData.officerActivity = []; }
  return batchData;
}

// ── Allowed transfer actions ──
const FN_MAP = {
  SendToLab: "SendToLab",
  SendToWarehouse: "SendToWarehouse",
  SendToRegionalDepot: "SendToRegionalDepot",
};

const ACTION_TO_STEP = {
  SendToLab: "LAB_TESTING",
  SendToWarehouse: "IN_WAREHOUSE",
  SendToRegionalDepot: "REGIONAL_DEPOT",
};

// GET /api/batch
router.get("/", verifyGovToken, async (req, res) => {
  let gateway;
  try {
    const { contract, gateway: gw } = await getContract(); gateway = gw;
    const result = await contract.evaluateTransaction("GetAllBatches");
    let batches = JSON.parse(result.toString()) || [];
    const { status, flagged } = req.query;
    if (status) batches = batches.filter(b => b.status === status);
    if (flagged === "true") batches = batches.filter(b => b.isFlagged === true);
    res.json(batches);
  } catch (err) { console.error("GetAllBatches error:", err.message); res.status(500).json({ message: err.message }); }
  finally { if (gateway) gateway.disconnect(); }
});

// GET /api/batch/reports
router.get("/reports", verifyGovToken, async (req, res) => {
  try { res.json(await PatientReport.find().sort({ reportedAt: -1 })); }
  catch (err) { res.status(500).json({ message: err.message }); }
});

// POST /api/batch/create
router.post("/create", verifyGovToken, async (req, res) => {
  let gateway;
  try {
    const { batchId, medicineName, manufacturer, manufacturerId, manufactureDate, expiryDate, quantity, unitPrice, compositionNotes, storageCondition, location } = req.body;
    if (!batchId || !medicineName || !manufacturer || !manufacturerId || !manufactureDate || !expiryDate || !quantity || !unitPrice || !location)
      return res.status(400).json({ message: "Missing required fields" });
    const officer = await getUserDetails(req.user.id);
    const { contract, gateway: gw } = await getContract(); gateway = gw;
    const result = await contract.submitTransaction("CreateBatch", batchId, medicineName, manufacturer, manufacturerId, manufactureDate, expiryDate, String(quantity), String(unitPrice), compositionNotes || "", storageCondition || "", location);
    const batchData = JSON.parse(result.toString());
    await recordActivity(batchId, "CreateBatch", "MANUFACTURED", officer, "Batch created", batchData.supplyChain?.[0]?.txId || "");
    console.log(`[Fabric] ✅ Batch ${batchId} created by ${officer.name}`);
    res.json(batchData);
  } catch (err) { console.error("CreateBatch error:", err.message); res.status(500).json({ message: err.message }); }
  finally { if (gateway) gateway.disconnect(); }
});

// POST /api/batch/transfer
router.post("/transfer", verifyGovToken, async (req, res) => {
  let gateway;
  try {
    const { batchId, action, handlerName, handlerId, location, notes, approved } = req.body;
    if (!batchId || !action || !handlerName || !handlerId || !location)
      return res.status(400).json({ message: "Missing required fields" });
    const officer = await getUserDetails(req.user.id);
    const { contract, gateway: gw } = await getContract(); gateway = gw;
    let result; let step;
    if (action === "LabResult") {
      const isApproved = approved === true || approved === "true";
      step = isApproved ? "LAB_APPROVED" : "LAB_REJECTED";
      result = await contract.submitTransaction("LabResult", batchId, handlerName, handlerId, String(isApproved), notes || "");
    } else if (action === "SendToPharmacy") {
      // Chaincode requires WITH_DISTRIBUTOR before WITH_PHARMACY
      // Automatically do both — distributor is treated as internal routing step
      await contract.submitTransaction("SendToDistributor", batchId, handlerName, handlerId, location, notes || "");
      result = await contract.submitTransaction("SendToPharmacy", batchId, handlerName, handlerId, location, notes || "");
      step = "WITH_PHARMACY";
    } else {
      const fn = FN_MAP[action];
      if (!fn) return res.status(400).json({ message: `Unknown action: ${action}` });
      step = ACTION_TO_STEP[action];
      result = await contract.submitTransaction(fn, batchId, handlerName, handlerId, location, notes || "");
    }
    const batchData = JSON.parse(result.toString());
    const lastTxId = batchData.supplyChain?.[batchData.supplyChain.length - 1]?.txId || "";
    await recordActivity(batchId, action, step, officer, notes || "", lastTxId);
    console.log(`[Fabric] ✅ ${action} on ${batchId} by ${officer.name}`);
    res.json(batchData);
  } catch (err) { console.error("Transfer error:", err.message); res.status(500).json({ message: err.message }); }
  finally { if (gateway) gateway.disconnect(); }
});

// POST /api/batch/flag
router.post("/flag", verifyGovToken, async (req, res) => {
  let gateway;
  try {
    const { batchId, reason } = req.body;
    if (!batchId || !reason) return res.status(400).json({ message: "Missing batchId or reason" });
    const officer = await getUserDetails(req.user.id);
    const { contract, gateway: gw } = await getContract(); gateway = gw;
    const result = await contract.submitTransaction("FlagBatch", batchId, officer.name, reason);
    await recordActivity(batchId, "FlagBatch", "FLAGGED", officer, reason);
    console.log(`[Fabric] ✅ Batch ${batchId} flagged by ${officer.name}`);
    res.json(JSON.parse(result.toString()));
  } catch (err) { res.status(500).json({ message: err.message }); }
  finally { if (gateway) gateway.disconnect(); }
});

// POST /api/batch/unflag
router.post("/unflag", verifyGovToken, async (req, res) => {
  let gateway;
  try {
    const { batchId } = req.body;
    if (!batchId) return res.status(400).json({ message: "Missing batchId" });
    const officer = await getUserDetails(req.user.id);
    const { contract, gateway: gw } = await getContract(); gateway = gw;
    let result;
    try { result = await contract.submitTransaction("UnflagBatch", batchId, officer.name); }
    catch { result = await contract.submitTransaction("ReportAnomaly", batchId, officer.name, "FLAG_REMOVED", `Flag removed by ${officer.name}`, "LOW"); }
    await recordActivity(batchId, "UnflagBatch", "UNFLAGGED", officer, "Flag removed");
    console.log(`[Fabric] ✅ Batch ${batchId} unflagged by ${officer.name}`);
    res.json(JSON.parse(result.toString()));
  } catch (err) { res.status(500).json({ message: err.message }); }
  finally { if (gateway) gateway.disconnect(); }
});

// POST /api/batch/report
router.post("/report", verifyAnyToken, async (req, res) => {
  try {
    const { batchId, anomalyType, description, severity } = req.body;
    if (!batchId || !anomalyType || !description) return res.status(400).json({ message: "Missing required fields" });
    const user = await getUserDetails(req.user.id);
    const reportId = `RPT-${batchId}-${Date.now()}`;
    await new PatientReport({ reportId, batchId, patientName: user.name, patientEmail: user.email, patientRole: user.role, anomalyType, description, severity: severity || "MEDIUM", reportedAt: new Date().toISOString(), status: "PENDING" }).save();
    console.log(`[MongoDB] ✅ Report ${reportId} by ${user.name}`);
    res.json({ message: "Report submitted successfully", reportId, batchId });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// POST /api/batch/report-action
router.post("/report-action", verifyGovToken, async (req, res) => {
  let gateway;
  try {
    const { reportId, status, reviewNotes } = req.body;
    if (!reportId || !status) return res.status(400).json({ message: "Missing required fields" });
    const officer = await getUserDetails(req.user.id);
    const report = await PatientReport.findOneAndUpdate({ reportId }, { status, reviewedBy: officer.name, reviewedAt: new Date().toISOString(), reviewNotes: reviewNotes || "" }, { new: true });
    if (!report) return res.status(404).json({ message: "Report not found" });
    if (status === "FLAG_BATCH") {
      try {
        const { contract, gateway: gw } = await getContract(); gateway = gw;
        await contract.submitTransaction("FlagBatch", report.batchId, officer.name, `Flagged from report: ${reviewNotes || report.description}`);
        await recordActivity(report.batchId, "FlagBatch", "FLAGGED", officer, `From report ${reportId}`);
      } catch (e) { console.error("Blockchain flag failed:", e.message); }
    }
    res.json(report);
  } catch (err) { res.status(500).json({ message: err.message }); }
  finally { if (gateway) gateway.disconnect(); }
});

// GET /api/batch/:batchId/verify
router.get("/:batchId/verify", verifyAnyToken, async (req, res) => {
  let gateway;
  try {
    const { contract, gateway: gw } = await getContract(); gateway = gw;
    const result = await contract.evaluateTransaction("VerifyBatch", req.params.batchId);
    res.json(JSON.parse(result.toString()));
  } catch (err) { res.status(500).json({ message: err.message }); }
  finally { if (gateway) gateway.disconnect(); }
});

// GET /api/batch/:batchId
router.get("/:batchId", verifyGovToken, async (req, res) => {
  let gateway;
  try {
    const { contract, gateway: gw } = await getContract(); gateway = gw;
    const result = await contract.evaluateTransaction("QueryBatch", req.params.batchId);
    let batchData = JSON.parse(result.toString());
    try {
      const h = await contract.evaluateTransaction("GetBatchHistory", req.params.batchId);
      batchData.blockchainHistory = JSON.parse(h.toString());
    } catch {}
    batchData = await attachOfficerActivity(batchData);
    batchData.patientReports = await PatientReport.find({ batchId: req.params.batchId }).sort({ reportedAt: -1 });
    res.json(batchData);
  } catch (err) { res.status(500).json({ message: err.message }); }
  finally { if (gateway) gateway.disconnect(); }
});

module.exports = router;
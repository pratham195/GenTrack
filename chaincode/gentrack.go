package main

import (
	"encoding/json"
	"fmt"
	"strconv"
	"time"

	"github.com/hyperledger/fabric-contract-api-go/contractapi"
)

// ── Data Structures ──

type MedicineBatch struct {
	BatchID          string      `json:"batchId"`
	MedicineName     string      `json:"medicineName"`
	Manufacturer     string      `json:"manufacturer"`
	ManufacturerID   string      `json:"manufacturerId"`
	ManufactureDate  string      `json:"manufactureDate"`
	ExpiryDate       string      `json:"expiryDate"`
	Quantity         int         `json:"quantity"`
	UnitPrice        float64     `json:"unitPrice"`
	CompositionNotes string      `json:"compositionNotes"`
	StorageCondition string      `json:"storageCondition"`
	Status           string      `json:"status"`
	CurrentLocation  string      `json:"currentLocation"`
	CurrentHandler   string      `json:"currentHandler"`
	CreatedAt        string      `json:"createdAt"`
	UpdatedAt        string      `json:"updatedAt"`
	SupplyChain      []ChainStep `json:"supplyChain"`
	Anomalies        []Anomaly   `json:"anomalies"`
	IsVerified       bool        `json:"isVerified"`
	IsFlagged        bool        `json:"isFlagged"`
}

type ChainStep struct {
	Step      string `json:"step"`
	Handler   string `json:"handler"`
	HandlerID string `json:"handlerId"`
	Location  string `json:"location"`
	Timestamp string `json:"timestamp"`
	Notes     string `json:"notes"`
	TxID      string `json:"txId"`
}

type Anomaly struct {
	Type        string `json:"type"`
	Description string `json:"description"`
	DetectedAt  string `json:"detectedAt"`
	DetectedBy  string `json:"detectedBy"`
	Severity    string `json:"severity"`
}

type GentrackContract struct {
	contractapi.Contract
}

// ────────────────────────────────────────────
// CreateBatch
// Flow: MANUFACTURED → LAB_TESTING → LAB_APPROVED → IN_WAREHOUSE → REGIONAL_DEPOT
// ────────────────────────────────────────────
func (g *GentrackContract) CreateBatch(
	ctx contractapi.TransactionContextInterface,
	batchID, medicineName, manufacturer, manufacturerID,
	manufactureDate, expiryDate, quantityStr, unitPriceStr,
	compositionNotes, storageCondition, location string,
) (*MedicineBatch, error) {

	existing, err := ctx.GetStub().GetState(batchID)
	if err != nil {
		return nil, fmt.Errorf("failed to read ledger: %v", err)
	}
	if existing != nil {
		return nil, fmt.Errorf("batch %s already exists", batchID)
	}

	quantity, err := strconv.Atoi(quantityStr)
	if err != nil {
		return nil, fmt.Errorf("invalid quantity: %v", err)
	}
	unitPrice, err := strconv.ParseFloat(unitPriceStr, 64)
	if err != nil {
		return nil, fmt.Errorf("invalid unit price: %v", err)
	}

	now := time.Now().UTC().Format(time.RFC3339)
	batch := &MedicineBatch{
		BatchID: batchID, MedicineName: medicineName,
		Manufacturer: manufacturer, ManufacturerID: manufacturerID,
		ManufactureDate: manufactureDate, ExpiryDate: expiryDate,
		Quantity: quantity, UnitPrice: unitPrice,
		CompositionNotes: compositionNotes, StorageCondition: storageCondition,
		Status: "MANUFACTURED", CurrentLocation: location, CurrentHandler: manufacturer,
		CreatedAt: now, UpdatedAt: now,
		SupplyChain: []ChainStep{{
			Step: "MANUFACTURED", Handler: manufacturer, HandlerID: manufacturerID,
			Location: location, Timestamp: now,
			Notes: fmt.Sprintf("Batch created by manufacturer %s", manufacturer),
			TxID:  ctx.GetStub().GetTxID(),
		}},
		Anomalies: []Anomaly{}, IsVerified: false, IsFlagged: false,
	}

	batchJSON, err := json.Marshal(batch)
	if err != nil {
		return nil, fmt.Errorf("failed to marshal batch: %v", err)
	}
	if err := ctx.GetStub().PutState(batchID, batchJSON); err != nil {
		return nil, fmt.Errorf("failed to save batch: %v", err)
	}
	ctx.GetStub().SetEvent("BatchCreated", batchJSON)
	return batch, nil
}

// ────────────────────────────────────────────
// SendToLab — MANUFACTURED → LAB_TESTING
// ────────────────────────────────────────────
func (g *GentrackContract) SendToLab(
	ctx contractapi.TransactionContextInterface,
	batchID, labName, labID, location, notes string,
) (*MedicineBatch, error) {
	batch, err := g.getBatch(ctx, batchID)
	if err != nil {
		return nil, err
	}
	if batch.Status != "MANUFACTURED" {
		return nil, fmt.Errorf("batch must be MANUFACTURED to send to lab, current: %s", batch.Status)
	}
	now := time.Now().UTC().Format(time.RFC3339)
	batch.Status = "LAB_TESTING"
	batch.CurrentHandler = labName
	batch.CurrentLocation = location
	batch.UpdatedAt = now
	batch.SupplyChain = append(batch.SupplyChain, ChainStep{
		Step: "LAB_TESTING", Handler: labName, HandlerID: labID,
		Location: location, Timestamp: now, Notes: notes,
		TxID: ctx.GetStub().GetTxID(),
	})
	return g.saveBatch(ctx, batch)
}

// ────────────────────────────────────────────
// LabResult — LAB_TESTING → LAB_APPROVED or LAB_REJECTED
// ────────────────────────────────────────────
func (g *GentrackContract) LabResult(
	ctx contractapi.TransactionContextInterface,
	batchID, labName, labID, approvedStr, notes string,
) (*MedicineBatch, error) {
	batch, err := g.getBatch(ctx, batchID)
	if err != nil {
		return nil, err
	}
	if batch.Status != "LAB_TESTING" {
		return nil, fmt.Errorf("batch must be LAB_TESTING for lab result, current: %s", batch.Status)
	}
	approved, err := strconv.ParseBool(approvedStr)
	if err != nil {
		return nil, fmt.Errorf("invalid approved value: %v", err)
	}
	now := time.Now().UTC().Format(time.RFC3339)
	newStatus := "LAB_APPROVED"
	if !approved {
		newStatus = "LAB_REJECTED"
		batch.IsFlagged = true
		batch.Anomalies = append(batch.Anomalies, Anomaly{
			Type:        "LAB_REJECTION",
			Description: fmt.Sprintf("Batch rejected by lab %s: %s", labName, notes),
			DetectedAt:  now, DetectedBy: labName, Severity: "HIGH",
		})
		ctx.GetStub().SetEvent("BatchRejected", []byte(batchID))
	} else {
		batch.IsVerified = true
	}
	batch.Status = newStatus
	batch.UpdatedAt = now
	batch.SupplyChain = append(batch.SupplyChain, ChainStep{
		Step: newStatus, Handler: labName, HandlerID: labID,
		Location: batch.CurrentLocation, Timestamp: now, Notes: notes,
		TxID: ctx.GetStub().GetTxID(),
	})
	return g.saveBatch(ctx, batch)
}

// ────────────────────────────────────────────
// SendToWarehouse — LAB_APPROVED → IN_WAREHOUSE
// ────────────────────────────────────────────
func (g *GentrackContract) SendToWarehouse(
	ctx contractapi.TransactionContextInterface,
	batchID, warehouseName, warehouseID, location, notes string,
) (*MedicineBatch, error) {
	batch, err := g.getBatch(ctx, batchID)
	if err != nil {
		return nil, err
	}
	if batch.Status != "LAB_APPROVED" {
		return nil, fmt.Errorf("batch must be LAB_APPROVED before warehouse, current: %s", batch.Status)
	}
	now := time.Now().UTC().Format(time.RFC3339)
	expiry, parseErr := time.Parse("2006-01-02", batch.ExpiryDate)
	if parseErr == nil {
		if daysLeft := time.Until(expiry).Hours() / 24; daysLeft < 30 {
			batch.Anomalies = append(batch.Anomalies, Anomaly{
				Type:        "EXPIRY_WARNING",
				Description: fmt.Sprintf("Batch expires in %.0f days — near expiry alert", daysLeft),
				DetectedAt:  now, DetectedBy: "SMART_CONTRACT", Severity: "MEDIUM",
			})
			batch.IsFlagged = true
		}
	}
	batch.Status = "IN_WAREHOUSE"
	batch.CurrentHandler = warehouseName
	batch.CurrentLocation = location
	batch.UpdatedAt = now
	batch.SupplyChain = append(batch.SupplyChain, ChainStep{
		Step: "IN_WAREHOUSE", Handler: warehouseName, HandlerID: warehouseID,
		Location: location, Timestamp: now, Notes: notes,
		TxID: ctx.GetStub().GetTxID(),
	})
	return g.saveBatch(ctx, batch)
}

// ────────────────────────────────────────────
// SendToRegionalDepot — IN_WAREHOUSE → REGIONAL_DEPOT (final step)
// ────────────────────────────────────────────
func (g *GentrackContract) SendToRegionalDepot(
	ctx contractapi.TransactionContextInterface,
	batchID, depotName, depotID, location, notes string,
) (*MedicineBatch, error) {
	batch, err := g.getBatch(ctx, batchID)
	if err != nil {
		return nil, err
	}
	if batch.Status != "IN_WAREHOUSE" {
		return nil, fmt.Errorf("batch must be IN_WAREHOUSE to send to regional depot, current: %s", batch.Status)
	}
	now := time.Now().UTC().Format(time.RFC3339)
	batch.Status = "REGIONAL_DEPOT"
	batch.CurrentHandler = depotName
	batch.CurrentLocation = location
	batch.UpdatedAt = now
	batch.SupplyChain = append(batch.SupplyChain, ChainStep{
		Step: "REGIONAL_DEPOT", Handler: depotName, HandlerID: depotID,
		Location: location, Timestamp: now, Notes: notes,
		TxID: ctx.GetStub().GetTxID(),
	})
	ctx.GetStub().SetEvent("BatchAtRegionalDepot", []byte(batchID))
	return g.saveBatch(ctx, batch)
}

// ────────────────────────────────────────────
// FlagBatch — flag a batch at any time
// ────────────────────────────────────────────
func (g *GentrackContract) FlagBatch(
	ctx contractapi.TransactionContextInterface,
	batchID, flaggedBy, reason string,
) (*MedicineBatch, error) {
	batch, err := g.getBatch(ctx, batchID)
	if err != nil {
		return nil, err
	}
	now := time.Now().UTC().Format(time.RFC3339)
	batch.IsFlagged = true
	batch.UpdatedAt = now
	batch.Anomalies = append(batch.Anomalies, Anomaly{
		Type:        "MANUAL_FLAG",
		Description: reason,
		DetectedAt:  now, DetectedBy: flaggedBy, Severity: "HIGH",
	})
	ctx.GetStub().SetEvent("BatchFlagged", []byte(batchID))
	return g.saveBatch(ctx, batch)
}

// ────────────────────────────────────────────
// ReportAnomaly — record anomaly on batch
// ────────────────────────────────────────────
func (g *GentrackContract) ReportAnomaly(
	ctx contractapi.TransactionContextInterface,
	batchID, reporterName, anomalyType, description, severity string,
) (*MedicineBatch, error) {
	batch, err := g.getBatch(ctx, batchID)
	if err != nil {
		return nil, err
	}
	if severity != "LOW" && severity != "MEDIUM" && severity != "HIGH" {
		severity = "MEDIUM"
	}
	now := time.Now().UTC().Format(time.RFC3339)
	batch.Anomalies = append(batch.Anomalies, Anomaly{
		Type: anomalyType, Description: description,
		DetectedAt: now, DetectedBy: reporterName, Severity: severity,
	})
	batch.IsFlagged = true
	batch.UpdatedAt = now
	ctx.GetStub().SetEvent("AnomalyReported", []byte(batchID))
	return g.saveBatch(ctx, batch)
}

// ────────────────────────────────────────────
// QueryBatch
// ────────────────────────────────────────────
func (g *GentrackContract) QueryBatch(
	ctx contractapi.TransactionContextInterface,
	batchID string,
) (*MedicineBatch, error) {
	return g.getBatch(ctx, batchID)
}

// ────────────────────────────────────────────
// VerifyBatch — lightweight check for patients
// ────────────────────────────────────────────
func (g *GentrackContract) VerifyBatch(
	ctx contractapi.TransactionContextInterface,
	batchID string,
) (string, error) {
	batch, err := g.getBatch(ctx, batchID)
	if err != nil {
		return "", err
	}
	type VerifyResult struct {
		BatchID      string `json:"batchId"`
		MedicineName string `json:"medicineName"`
		Manufacturer string `json:"manufacturer"`
		ExpiryDate   string `json:"expiryDate"`
		Status       string `json:"status"`
		IsVerified   bool   `json:"isVerified"`
		IsFlagged    bool   `json:"isFlagged"`
		IsExpired    bool   `json:"isExpired"`
		IsAuthentic  bool   `json:"isAuthentic"`
	}
	expiry, parseErr := time.Parse("2006-01-02", batch.ExpiryDate)
	isExpired := parseErr == nil && time.Now().After(expiry)
	result := VerifyResult{
		BatchID: batch.BatchID, MedicineName: batch.MedicineName,
		Manufacturer: batch.Manufacturer, ExpiryDate: batch.ExpiryDate,
		Status: batch.Status, IsVerified: batch.IsVerified,
		IsFlagged: batch.IsFlagged, IsExpired: isExpired,
		IsAuthentic: batch.IsVerified && !batch.IsFlagged && !isExpired,
	}
	resultJSON, err := json.Marshal(result)
	if err != nil {
		return "", fmt.Errorf("failed to marshal result: %v", err)
	}
	return string(resultJSON), nil
}

// ────────────────────────────────────────────
// GetBatchHistory
// ────────────────────────────────────────────
func (g *GentrackContract) GetBatchHistory(
	ctx contractapi.TransactionContextInterface,
	batchID string,
) (string, error) {
	iterator, err := ctx.GetStub().GetHistoryForKey(batchID)
	if err != nil {
		return "", fmt.Errorf("failed to get history: %v", err)
	}
	defer iterator.Close()
	type HistoryEntry struct {
		TxID      string `json:"txId"`
		Timestamp string `json:"timestamp"`
		IsDelete  bool   `json:"isDelete"`
		Value     string `json:"value"`
	}
	var history []HistoryEntry
	for iterator.HasNext() {
		record, err := iterator.Next()
		if err != nil {
			return "", err
		}
		ts := time.Unix(record.Timestamp.Seconds, int64(record.Timestamp.Nanos)).UTC().Format(time.RFC3339)
		history = append(history, HistoryEntry{
			TxID: record.TxId, Timestamp: ts,
			IsDelete: record.IsDelete, Value: string(record.Value),
		})
	}
	historyJSON, err := json.Marshal(history)
	if err != nil {
		return "", fmt.Errorf("failed to marshal history: %v", err)
	}
	return string(historyJSON), nil
}

// ────────────────────────────────────────────
// GetAllBatches
// ────────────────────────────────────────────
func (g *GentrackContract) GetAllBatches(
	ctx contractapi.TransactionContextInterface,
) ([]*MedicineBatch, error) {
	resultsIterator, err := ctx.GetStub().GetStateByRange("", "")
	if err != nil {
		return nil, fmt.Errorf("failed to get all batches: %v", err)
	}
	defer resultsIterator.Close()
	var batches []*MedicineBatch
	for resultsIterator.HasNext() {
		qr, err := resultsIterator.Next()
		if err != nil {
			return nil, err
		}
		var batch MedicineBatch
		if err := json.Unmarshal(qr.Value, &batch); err != nil {
			continue
		}
		if batch.Anomalies == nil {
			batch.Anomalies = []Anomaly{}
		}
		if batch.SupplyChain == nil {
			batch.SupplyChain = []ChainStep{}
		}
		batches = append(batches, &batch)
	}
	return batches, nil
}

// ── Helpers ──

func (g *GentrackContract) getBatch(ctx contractapi.TransactionContextInterface, batchID string) (*MedicineBatch, error) {
	data, err := ctx.GetStub().GetState(batchID)
	if err != nil {
		return nil, fmt.Errorf("failed to read batch %s: %v", batchID, err)
	}
	if data == nil {
		return nil, fmt.Errorf("batch %s does not exist", batchID)
	}
	var batch MedicineBatch
	if err := json.Unmarshal(data, &batch); err != nil {
		return nil, fmt.Errorf("failed to unmarshal batch: %v", err)
	}
	if batch.Anomalies == nil {
		batch.Anomalies = []Anomaly{}
	}
	if batch.SupplyChain == nil {
		batch.SupplyChain = []ChainStep{}
	}
	return &batch, nil
}

func (g *GentrackContract) saveBatch(ctx contractapi.TransactionContextInterface, batch *MedicineBatch) (*MedicineBatch, error) {
	batchJSON, err := json.Marshal(batch)
	if err != nil {
		return nil, fmt.Errorf("failed to marshal batch: %v", err)
	}
	if err := ctx.GetStub().PutState(batch.BatchID, batchJSON); err != nil {
		return nil, fmt.Errorf("failed to save batch: %v", err)
	}
	return batch, nil
}

// ── Main ──

func main() {
	chaincode, err := contractapi.NewChaincode(&GentrackContract{})
	if err != nil {
		panic(fmt.Sprintf("Error creating chaincode: %v", err))
	}
	if err := chaincode.Start(); err != nil {
		panic(fmt.Sprintf("Error starting chaincode: %v", err))
	}
}
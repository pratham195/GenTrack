<div align="center">

# ◯ GENTRACK
### Blockchain-Based Medical Supply Chain Management System
**Hyperledger Fabric v2.5 · React · Node.js · Go**

> A permissioned blockchain system ensuring transparency, traceability, and tamper-proof record-keeping of government-distributed medicine batches — from manufacturer to patient.

*Capstone Project — Semester VIII | FCAIT, GLS University*

</div>

---

## Table of Contents

- [What is GenTrack?](#what-is-gentrack)
- [Why Blockchain?](#why-blockchain)
- [System Architecture](#system-architecture)
- [Security Model — How CA Certificates Work](#security-model--how-ca-certificates-work)
- [Medicine Batch Lifecycle](#medicine-batch-lifecycle)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [User Roles](#user-roles)
- [Features](#features)
- [Data Storage Design](#data-storage-design)
- [Getting Started](#getting-started)
- [Future Enhancements](#future-enhancements)

---

## What is GenTrack?

GenTrack is a **permissioned blockchain application** built on **Hyperledger Fabric v2.5** that digitizes and secures the entire government medicine supply chain. Every medicine batch — from the moment it is manufactured to the moment it reaches a patient — is tracked as an **immutable transaction on the blockchain ledger**.

Unlike public blockchains (like Ethereum or Bitcoin), GenTrack operates on a **private, permissioned network** where only verified, authorized government officers can write to the blockchain. This makes it both highly secure and practical for real-world government healthcare infrastructure.

The system solves three critical problems in traditional medicine distribution:

- **Counterfeit medicines** entering the supply chain undetected
- **No accountability** when batches go missing or get tampered with
- **No patient-side visibility** into whether a medicine is genuine

---

## Why Blockchain?

Traditional databases can be edited, deleted, or tampered with by anyone with admin access. GenTrack uses blockchain to make this impossible.

| Property | Traditional Database | GenTrack (Blockchain) |
|---|---|---|
| Data modification | Anyone with DB access can edit | Immutable — no one can alter past records |
| Audit trail | Can be deleted | Permanent, cryptographically linked |
| Access control | Username + password | X.509 CA Certificate required |
| Trust model | Centralized (trust the admin) | Distributed (trust the network) |
| Fraud resistance | Low | High — every change is consensus-validated |

Every action in GenTrack — creating a batch, approving in lab, transferring to warehouse — is a **blockchain transaction** that gets committed to the Fabric ledger with a unique Transaction ID (TxID). This history can never be erased.

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        FRONTEND LAYER                           │
│                      React + TypeScript                         │
│                                                                 │
│  ┌──────────────┐  ┌──────────────────┐  ┌──────────────────┐  │
│  │Patient Portal│  │Gov Officer Portal│  │   Admin Panel    │  │
│  │(Public Access│  │(CA Cert Required)│  │(Grant/Revoke CA) │  │
│  └──────┬───────┘  └────────┬─────────┘  └────────┬─────────┘  │
└─────────┼───────────────────┼─────────────────────┼────────────┘
          │   HTTP REST (JWT) │                      │
┌─────────┼───────────────────┼─────────────────────┼────────────┐
│         │         BACKEND LAYER                    │            │
│         │        Node.js + Express                 │            │
│  ┌──────▼──────┐  ┌─────────▼──────┐  ┌───────────▼────────┐  │
│  │  Auth Routes│  │  Batch Routes  │  │  Admin Server      │  │
│  │  (JWT auth) │  │  (Supply Chain)│  │  (CA management)   │  │
│  └──────┬──────┘  └────────┬───────┘  └────────────────────┘  │
│         │                  │                                    │
│  ┌──────▼──────────────────▼───────┐   ┌──────────────────┐   │
│  │         Fabric Gateway          │   │     MongoDB       │   │
│  │    (fabric-network SDK)         │   │  (off-chain data) │   │
│  │    Wallet + Enrollment          │   │  Users, Reports   │   │
│  └──────────────┬──────────────────┘   └──────────────────┘   │
└─────────────────┼──────────────────────────────────────────────┘
                  │  Endorse / Submit Transactions
┌─────────────────┼──────────────────────────────────────────────┐
│                 │   HYPERLEDGER FABRIC NETWORK                  │
│                 │        (test-network)                         │
│  ┌──────────────▼──┐  ┌──────────────┐  ┌──────────────────┐  │
│  │  Fabric CA       │  │  Peer Org1   │  │   Peer Org2      │  │
│  │  (ca_org1:7054)  │  │  (port 7051) │  │   (port 9051)    │  │
│  │  Issues X.509    │  │  Endorses Tx │  │   Endorses Tx    │  │
│  └──────────────────┘  └──────┬───────┘  └────────┬─────────┘  │
│                               │                   │             │
│                    ┌──────────▼───────────────────▼──────────┐ │
│                    │            Orderer (port 7050)           │ │
│                    │            Raft Consensus                │ │
│                    └──────────────────┬──────────────────────┘ │
│                                       │                         │
│                    ┌──────────────────▼──────────────────────┐ │
│                    │         Gentrack Chaincode               │ │
│                    │           (gentrack.go)                  │ │
│                    │       Supply Chain Logic                 │ │
│                    └─────────────────────────────────────────┘ │
│                                                                 │
│   Blockchain Ledger stores: Batch records · Status transitions  │
│   Flag events · Verification logic · Full transaction history   │
└─────────────────────────────────────────────────────────────────┘
```

---

## Security Model — How CA Certificates Work

This is the most important security feature of GenTrack. Understanding it is key to understanding the entire system.

### What is a CA Certificate?

A **CA (Certificate Authority) Certificate** is a cryptographic identity file — a `.pem` file — that proves you are a verified, enrolled member of the Hyperledger Fabric network. Without it, **no one can read or write blockchain data**, no matter what username or password they use.

Think of it like this: a password proves *who you claim to be*. A CA certificate proves *who you actually are*, verified by a trusted authority (in this case, the Fabric CA server).

### The Full CA Certificate Flow in GenTrack

```
Step 1: Gov Officer submits enrollment request
        ┌─────────────────────────────────┐
        │  Full Name, Badge ID, Email,    │
        │  Employee ID, Department,       │
        │  Designation, Password          │
        └─────────────┬───────────────────┘
                      │
                      ▼
Step 2: Request stored in MongoDB with status = PENDING
        (Officer cannot access blockchain at this stage)
                      │
                      ▼
Step 3: Admin reviews the request in Admin Panel
        ┌─────────────────────────────────┐
        │  Admin clicks "GRANT CA"        │
        │  admin-server.js calls          │
        │  Fabric CA enrollment API       │
        └─────────────┬───────────────────┘
                      │
                      ▼
Step 4: Fabric CA (ca_org1:7054) generates X.509 Certificate
        ┌─────────────────────────────────┐
        │  Certificate contains:          │
        │  · Officer's identity (MSP ID)  │
        │  · Public key                   │
        │  · Signed by Fabric CA          │
        │  · Expiry date                  │
        └─────────────┬───────────────────┘
                      │
                      ▼
Step 5: Certificate (.pem file) delivered to the officer
        Officer downloads their unique cert file
                      │
                      ▼
Step 6: Officer logs into the Gov Portal
        ┌─────────────────────────────────┐
        │  Inputs: Email + Password       │
        │  Uploads: their .pem cert file  │
        └─────────────┬───────────────────┘
                      │
                      ▼
Step 7: Backend verifies the certificate
        ✓ Is it a valid X.509 certificate?
        ✓ Was it issued by Gentrack's own Fabric CA?
        ✓ Has it expired?
        ✓ Has it been revoked?
        
        If ANY check fails → "Invalid CA certificate" error
        If ALL checks pass → JWT token issued, blockchain access granted
                      │
                      ▼
Step 8: All blockchain transactions are signed with the officer's identity
        Every action on the ledger is cryptographically tied to them
```

### Why Nobody Can Fake Access

The Fabric CA issues certificates using **asymmetric cryptography (RSA/ECDSA)**. The certificate is signed with the CA's private key. When the backend receives a `.pem` file at login, it verifies the signature against the CA's public key. A forged or self-signed certificate will fail this check instantly.

There is no way to:
- Guess or brute-force a CA certificate
- Generate a valid one without the CA's private key
- Reuse someone else's certificate (it contains their specific identity)
- Use a revoked certificate — admins can revoke access at any time via the Admin Panel

This is why the `ca-certs/` and `fabric-wallet/` directories are never committed to version control — they contain the actual cryptographic material for the live network.

### Two-Layer Access Control

GenTrack enforces security at two completely separate layers:

**Layer 1 — Network Level (Hyperledger Fabric)**
Even if someone bypassed the application entirely and tried to connect to the Fabric peer directly, they would still need a valid enrolled identity in the Fabric wallet. The peer node rejects any request not signed by a known MSP (Membership Service Provider) identity.

**Layer 2 — Application Level (Node.js Backend)**
Every API request to the backend that touches blockchain data requires a valid JWT token, which is only issued after successful CA certificate verification. The certificate is re-validated on each login.

---

## Medicine Batch Lifecycle

Every batch goes through a strict state machine enforced by the Go chaincode. States can only move forward — they cannot be rolled back or skipped.

```
                    ┌─────────────┐
                    │    START    │
                    └──────┬──────┘
                           │ Gov Officer creates batch
                           ▼
                  ┌─────────────────┐
                  │  MANUFACTURED   │ ← TxID assigned, recorded on ledger
                  └────────┬────────┘
                           │ Gov Officer sends to lab
                           ▼
                  ┌─────────────────┐
                  │   LAB_TESTING   │ ← Batch under quality verification
                  └────────┬────────┘
                    ┌──────┴──────┐
          Approved  │             │  Rejected
                    ▼             ▼
          ┌──────────────┐  ┌──────────────┐
          │ LAB_APPROVED │  │ LAB_REJECTED │ ← isFlagged=true
          │isVerified=true│  │ Anomaly saved│   Smart contract auto-flags
          └──────┬───────┘  └──────┬───────┘
                 │                 │ Gov Officer reviews
                 │                 ▼
                 │         ┌──────────────┐
                 │         │  WITHDRAWN   │ ← Permanent, on-chain
                 │         └──────────────┘
                 │ Gov Officer sends to warehouse
                 ▼
          ┌──────────────┐
          │ IN_WAREHOUSE │ ← Approved batch stored
          └──────┬───────┘
                 │ Gov Officer sends to depot
                 ▼
          ┌──────────────────┐
          │  REGIONAL_DEPOT  │ ← Final distribution state on blockchain
          └──────────────────┘
```

Every single transition above is a **blockchain transaction** — permanently recorded with a timestamp, Transaction ID, and the Employee ID of the officer who performed it.

---

## Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| Blockchain | Hyperledger Fabric v2.5 | Permissioned ledger, consensus, smart contracts |
| Smart Contract | Go (gentrack.go) | Chaincode — enforces all supply chain business logic |
| Backend | Node.js + Express | REST API, Fabric Gateway integration, JWT auth |
| Frontend | React + TypeScript | Gov portal, Patient portal, Admin panel |
| Database | MongoDB | Off-chain: user accounts, patient reports, activity logs |
| Identity | Fabric CA (X.509) | Certificate issuance, enrollment, revocation |
| Wallet | fabric-network SDK | Stores enrolled identities for Fabric transactions |

---

## Project Structure

```
gentrack/
│
├── frontend/                    # React + TypeScript UI
│   ├── src/
│   │   └── pages/
│   │       ├── GovAuth.tsx          # Gov Officer login with CA cert upload
│   │       ├── GovDashboard.tsx     # Batch management dashboard
│   │       ├── PatientAuth.tsx      # Patient/Distributor login
│   │       ├── PatientDashboard.tsx # Medicine verification + reporting
│   │       └── PortalSelect.tsx     # Entry point — choose your portal
│   └── public/
│
├── backend/                     # Node.js + Express API
│   └── src/
│       ├── routes/
│       │   ├── auth.js              # Registration, login, CA cert verification
│       │   └── batch.js             # Supply chain API (create, transfer, flag)
│       ├── models/
│       │   └── user.js              # MongoDB user schema
│       ├── services/
│       │   └── caService.js         # Fabric CA enrollment logic
│       ├── server.js                # Main Express server
│       └── admin-server.js          # Separate admin server (Grant/Revoke CA)
│
└── chaincode/                   # Go Smart Contract
    ├── gentrack.go               # All on-chain business logic
    ├── go.mod
    └── go.sum
```

---

## User Roles

### 1. Admin
Accessed via `admin-server.js` and `admin.html`. The admin is the gatekeeper of the entire system.

- Views all registered government officers and their CA status (PENDING / GRANTED / REVOKED)
- Issues Fabric CA certificates to verified officers
- Revokes certificates from officers who should no longer have access
- Manages the entire user registry

### 2. Government Officer
Accessed via the Gov Officer Portal. Requires a valid Fabric CA certificate (`.pem` file) to log in.

- Creates medicine batches on the blockchain
- Manages batch lifecycle (send to lab, send to warehouse, send to depot)
- Monitors all batches and their current status
- Reviews patient-submitted reports of suspicious medicines
- Flags or withdraws batches based on reports or lab rejection

### 3. Patient / Distributor
Accessed via the Patient Portal. Uses standard email/password — no CA cert needed.

- Enters a Batch ID to verify whether a medicine is authentic, expired, or flagged
- Views batch details (manufacturer, expiry date, lab verification status)
- Reports suspicious or fake medicines with type, severity, and description
- Reports are immediately escalated to government officers

---

## Features

### Government Officer Portal
- **CA Certificate Login** — Only officers with a valid `.pem` file issued by the Gentrack Fabric CA can access the portal
- **Create Batch** — Record a new medicine batch directly on the blockchain with full details (Batch ID, medicine name, manufacturer, expiry date, quantity, composition, storage conditions)
- **Submit Transfer** — Move a batch through the supply chain stages (Lab Testing → Lab Result → Warehouse → Distributor → Pharmacy → Delivered)
- **Monitor** — Real-time dashboard showing all batches, their statuses, locations, and flags
- **Blockchain Transaction History** — Full immutable history of every action taken on a batch, with timestamps and TxIDs
- **Patient Reports** — Review, investigate, and resolve suspicious medicine reports submitted by patients

### Patient / Distributor Portal
- **Verify Medicine** — Enter a Batch ID to instantly check authenticity status (AUTHENTIC / FLAGGED / EXPIRED / UNVERIFIED)
- **Report Fake Medicine** — Submit a report with anomaly type, severity level, and description
- Supply chain details remain private — patients only see what they need to

### Admin Panel
- **User Management** — View all registered users with role, badge ID, department, and CA status
- **Grant CA** — Enroll a verified officer into the Fabric network and issue their certificate
- **Revoke CA** — Immediately remove an officer's blockchain access
- **View Certificate** — Inspect issued certificates

---

## Data Storage Design

GenTrack uses a **hybrid storage model** — sensitive supply chain data lives on the blockchain, while off-chain operational data lives in MongoDB.

### On-Chain (Hyperledger Fabric Ledger)
All medicine batch data is stored here. It is immutable and auditable.

| Field | Description |
|---|---|
| `batchId` | Unique identifier (UUID) — acts as the ledger key |
| `medicineName` | Name of the medicine |
| `manufacturer` | Manufacturing organization |
| `status` | Current lifecycle state (enforced by chaincode) |
| `isVerified` | Set to true when lab approves |
| `isFlagged` | Set to true automatically on rejection or officer action |
| `isExpired` | Computed from expiry date during verification |
| `expiryDate` | ISO 8601 formatted expiry |
| `txId` | Transaction ID of the last update |
| `anomalyRecord` | Description of anomaly during lab rejection |
| `createdBy` | Employee ID of the batch creator |
| `createdAt` | Timestamp of ledger creation |

### Off-Chain (MongoDB)
User accounts and patient reports are stored here — data that doesn't need blockchain immutability but does need to be queryable.

**GovOfficer collection** — Registration profiles, hashed passwords, CA status

**PatientDistributor collection** — Public portal accounts

**PatientReports collection** — Suspicious medicine reports with status (PENDING / RESOLVED / DISMISSED)

**BatchActivity collection** — Officer activity log (who did what and when)

---

## Getting Started

> **Prerequisites:** Docker, Node.js v18+, Go 1.20+, Hyperledger Fabric v2.5 binaries

### 1. Start the Hyperledger Fabric Network

```bash
# Navigate to your Fabric test-network directory
cd fabric-samples/test-network

# Start the network with CA enabled
./network.sh up createChannel -ca -c mychannel

# Deploy the GenTrack chaincode
./network.sh deployCC -ccn gentrack -ccp /path/to/chaincode -ccl go
```

### 2. Set Up the Backend

```bash
cd backend
npm install

# Create your environment file
cp .env.example .env
# Fill in: MongoDB URI, JWT secret, Fabric connection profile path, CA details

npm start
```

### 3. Start the Admin Server

```bash
# The admin server runs separately on its own port
node src/admin-server.js
```

### 4. Set Up the Frontend

```bash
cd frontend
npm install
npm start
```

### 5. First-Time Setup

1. Open the Admin Panel and log in
2. Register a Government Officer via the Gov Officer Portal (Request Enrollment)
3. In the Admin Panel, find the officer and click **Grant CA** — this enrolls them in the Fabric CA
4. The officer downloads their `.pem` certificate
5. The officer logs into the Gov Officer Portal using their email, password, and `.pem` file
6. They are now authenticated and can access the blockchain

---

## Future Enhancements

- **QR Code Verification** — Each medicine batch gets a QR code for quick mobile scanning
- **Mobile Application** — React Native app for officers and patients on smartphones
- **Automated Alerts** — SMS/email notifications for batch status changes and rejection events
- **Public Key Exchange via Secure Channel** — Officers share their public key with admin; CA cert is delivered via encrypted SMS
- **Advanced Analytics Dashboard** — Charts and trends for supply chain performance monitoring
- **Multi-Organization Network** — Expand to include actual pharmaceutical manufacturers as separate Fabric organizations

---

<div align="center">

**GenTrack** — Built with Hyperledger Fabric · React · Node.js · Go

*FCAIT, GLS University — Capstone Project, Semester VIII*

</div>

const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");

// ── Paths ──
const FABRIC_BIN = path.join(os.homedir(), "gentrack/fabric-samples/bin");
const FABRIC_CA_CLIENT = path.join(FABRIC_BIN, "fabric-ca-client");
const TEST_NETWORK = path.join(os.homedir(), "gentrack/fabric-samples/test-network");
const CA_CERT = path.join(TEST_NETWORK, "organizations/fabric-ca/org1/ca-cert.pem");
const CA_NAME = "ca-org1";
const CERTS_DIR = path.join(__dirname, "../ca-certs");

// Admin MSP dir — where admin is already enrolled by network.sh
const ADMIN_MSP = path.join(
  TEST_NETWORK,
  "organizations/peerOrganizations/org1.example.com/msp"
);

if (!fs.existsSync(CERTS_DIR)) fs.mkdirSync(CERTS_DIR, { recursive: true });

function enrollOfficer(userId, email) {
  const username = `gov_${userId}`;
  const password = `${userId}pw`;
  const userMspDir = path.join(CERTS_DIR, userId);

  // Always start clean
  if (fs.existsSync(userMspDir)) {
    fs.rmSync(userMspDir, { recursive: true, force: true });
  }
  fs.mkdirSync(userMspDir, { recursive: true });

  // Use admin MSP as home so register command works with admin identity
  const adminEnv = {
    ...process.env,
    PATH: `${FABRIC_BIN}:${process.env.PATH}`,
    FABRIC_CA_CLIENT_HOME: path.join(
      TEST_NETWORK,
      "organizations/peerOrganizations/org1.example.com"
    ),
  };

  // User env — clean home with no prior enrollment
  const userEnv = {
    ...process.env,
    PATH: `${FABRIC_BIN}:${process.env.PATH}`,
    FABRIC_CA_CLIENT_HOME: userMspDir,
  };

  try {
    // Step 1: Register using admin identity
    console.log(`[CA] Registering ${username}...`);
    execSync(
      `${FABRIC_CA_CLIENT} register \
        --caname ${CA_NAME} \
        --id.name "${username}" \
        --id.secret "${password}" \
        --id.type client \
        --tls.certfiles "${CA_CERT}"`,
      { env: adminEnv, stdio: "pipe" }
    );
    console.log(`[CA] Registered ${username} successfully`);
  } catch (err) {
    const msg = err.stderr?.toString() || err.message;
    if (!msg.includes("already registered")) {
      throw new Error(`CA register failed: ${msg}`);
    }
    console.log(`[CA] ${username} already registered, proceeding to enroll...`);
  }

  // Step 2: Enroll with user's own credentials — fresh home dir, no prior state
  console.log(`[CA] Enrolling ${username}...`);
  execSync(
    `${FABRIC_CA_CLIENT} enroll \
      -u "https://${username}:${password}@localhost:7054" \
      --caname ${CA_NAME} \
      --tls.certfiles "${CA_CERT}" \
      -M "${path.join(userMspDir, "msp")}"`,
    { env: userEnv, stdio: "pipe" }
  );

  const certPath = path.join(userMspDir, "msp/signcerts/cert.pem");
  if (!fs.existsSync(certPath)) {
    throw new Error("Certificate file not generated after enroll");
  }

  // Save a copy of the CA cert used to sign this certificate
  // This ensures verification works even if the network is restarted
  const savedCACertPath = path.join(userMspDir, "ca-cert.pem");
  fs.copyFileSync(CA_CERT, savedCACertPath);

  console.log(`[CA] ✅ Certificate issued for ${username}`);
  return { certPath, username };
}

function verifyCert(uploadedCertPath, userId) {
  try {
    // First try with the CA cert that was used when this user was enrolled
    if (userId) {
      const savedCACertPath = path.join(CERTS_DIR, userId, "ca-cert.pem");
      if (fs.existsSync(savedCACertPath)) {
        try {
          execSync(
            `openssl verify -CAfile "${savedCACertPath}" "${uploadedCertPath}"`,
            { stdio: "pipe" }
          );
          return true;
        } catch {
          // Fall through to try current CA
        }
      }
    }

    // Fallback — try current CA cert
    execSync(
      `openssl verify -CAfile "${CA_CERT}" "${uploadedCertPath}"`,
      { stdio: "pipe" }
    );
    return true;
  } catch {
    return false;
  }
}

module.exports = { enrollOfficer, verifyCert, CERTS_DIR };
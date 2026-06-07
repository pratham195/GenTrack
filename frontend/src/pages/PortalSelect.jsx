import { useNavigate } from "react-router-dom";
import "./PortalSelect.css";

const portals = [
  {
    id: "government",
    icon: "🏛",
    badge: "RESTRICTED ACCESS",
    badgeColor: "badge--gold",
    title: "Government Officer",
    description:
      "Authorized personnel only. CA certificate required to access blockchain data and manage medicine batch records.",
    route: "/government/auth",
  },
  {
    id: "patient",
    icon: "💊",
    badge: "PUBLIC ACCESS",
    badgeColor: "badge--teal",
    title: "Patient / Distributor",
    description:
      "Verify medicine batch validity and expiry status. Limited access — supply chain details remain private.",
    route: "/patient/auth",
  },
];

export default function PortalSelect() {
  const navigate = useNavigate();

  return (
    <div className="ps-root">
      {/* Grid background */}
      <div className="ps-grid" aria-hidden="true" />

      <div className="ps-content">
        <div className="ps-logo">
          <span className="ps-hex">⬡</span>
          <span className="ps-brand">GENTRACK</span>
        </div>

        <p className="ps-subtitle">
          MEDICINE SUPPLY CHAIN — HYPERLEDGER FABRIC v2.5
        </p>

        <p className="ps-description">
          A permissioned blockchain system ensuring transparency and
          traceability of medicine batches — from manufacturer to patient.
          Select your portal to continue.
        </p>

        <div className="ps-cards">
          {portals.map((portal) => (
            <button
              key={portal.id}
              className="ps-card"
              onClick={() => navigate(portal.route)}
            >
              <span className="ps-card-icon">{portal.icon}</span>
              <span className={`ps-badge ${portal.badgeColor}`}>
                {portal.badge}
              </span>
              <h2 className="ps-card-title">{portal.title}</h2>
              <p className="ps-card-desc">{portal.description}</p>
              <span className="ps-enter">ENTER PORTAL →</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
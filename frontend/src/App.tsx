import { Routes, Route } from "react-router-dom";
import PortalSelect from "./pages/PortalSelect";
import GovAuth from "./pages/GovAuth";
import PatientAuth from "./pages/PatientAuth";
import GovDashboard from "./pages/GovDashboard";
import PatientDashboard from "./pages/PatientDashboard";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<PortalSelect />} />
      <Route path="/government/auth" element={<GovAuth />} />
      <Route path="/government/dashboard" element={<GovDashboard />} />
      <Route path="/patient/auth" element={<PatientAuth />} />
      <Route path="/patient/dashboard" element={<PatientDashboard />} />
    </Routes>
  );
}
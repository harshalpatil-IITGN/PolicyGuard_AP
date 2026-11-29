import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

// Layouts
import AppLayout from './layouts/AppLayout';

// Pages
import Dashboard from './pages/Dashboard';
import UploadPDF from './pages/UploadPDF';
import AuditLogs from './pages/AuditLogs';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* ── Authenticated App Shell ── */}
        <Route path="/app" element={<AppLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="upload" element={<UploadPDF />} />
          <Route path="audit" element={<AuditLogs />} />
        </Route>

        {/* ── Root redirect (until Landing Page is built in Step 2) ── */}
        <Route path="/" element={<Navigate to="/app/dashboard" replace />} />

        {/* ── Catch-all: redirect unknown routes ── */}
        <Route path="*" element={<Navigate to="/app/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

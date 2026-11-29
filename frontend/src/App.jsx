import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

// Layouts
import AppLayout from './layouts/AppLayout';

// Public & Funnel Pages
import LandingPage from './pages/LandingPage';
import PricingPage from './pages/PricingPage';
import DemoPage from './pages/DemoPage';
import AuthPage from './pages/AuthPage';
import OnboardingWizard from './pages/OnboardingWizard';

// Authenticated App Pages
import Dashboard from './pages/Dashboard';
import UploadPDF from './pages/UploadPDF';
import AuditLogs from './pages/AuditLogs';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* ── Public Visitor Pages ── */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/demo" element={<DemoPage />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/onboarding" element={<OnboardingWizard />} />

        {/* ── Authenticated App Shell ── */}
        <Route path="/app" element={<AppLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="upload" element={<UploadPDF />} />
          <Route path="audit" element={<AuditLogs />} />
        </Route>

        {/* ── Catch-all: redirect unknown routes back to Landing ── */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

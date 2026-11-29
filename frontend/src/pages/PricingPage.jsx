import React, { useState } from 'react';
import { Link } from 'react-router-dom';

export default function PricingPage() {
  const [billingCycle, setBillingCycle] = useState('monthly'); // 'monthly' | 'annual'
  const [openFaq, setOpenFaq] = useState(null);

  const toggleFaq = (index) => {
    setOpenFaq(openFaq === index ? null : index);
  };

  const FAQS = [
    {
      q: 'How does the free Starter plan work?',
      a: 'The Starter plan gives you full access to the deterministic 3-way match engine for up to 50 invoices per month, completely free forever. No credit card is required to sign up or start matching.',
    },
    {
      q: 'What happens if we process more than 50 invoices in a month?',
      a: 'Once your monthly volume approaches the 50-invoice limit, you will receive a notification on your dashboard. You can easily upgrade to the Professional plan to unlock 2,000 invoices/month, or wait until your quota resets on the 1st of the next calendar month.',
    },
    {
      q: 'Why do you emphasize "Zero LLM Math"?',
      a: 'Large Language Models are probabilistic and prone to arithmetic hallucinations. In PolicyGuard AP, Gemini Multimodal AI is strictly restricted to reading and extracting unformatted data from vendor PDFs. 100% of mathematical variance calculations, unit conversions, and policy tolerance checks are executed by deterministic Python logic with zero hallucination risk.',
    },
    {
      q: 'Can we integrate PolicyGuard AP directly with SAP or Oracle?',
      a: 'Yes. Our Professional and Enterprise tiers support direct ERP integration via REST/OData APIs and RFC connectors, allowing seamless synchronization of Purchase Orders (EKPO), Goods Receipts (MSEG), and Invoices (RBKP/RSEG).',
    },
    {
      q: 'How does the Slack interactive approval card work?',
      a: 'When an invoice has a marginal variance within policy tolerance, PolicyGuard AP sends an interactive Block Kit notification to the designated procurement head. They can review line-by-line evidence and approve or reject the invoice directly from their mobile phone in seconds.',
    },
    {
      q: 'Is our corporate data secure and audit-ready?',
      a: 'Yes. PolicyGuard AP maintains an immutable, tamper-proof event audit log recording every match, escalation, approval, and override timestamp, fully compliant with SOX Section 404, Internal Financial Controls (IFC), and GST e-invoicing standards.',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-white">
      {/* ── Navbar ── */}
      <nav className="bg-white border-b border-gray-100 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="text-2xl">🛡️</span>
            <span className="text-lg font-bold text-gray-900 tracking-tight">PolicyGuard AP</span>
          </Link>
          <div className="hidden md:flex items-center gap-6 text-sm font-medium text-gray-600">
            <Link to="/" className="hover:text-brand-700 transition-colors">Home</Link>
            <a href="#plans" className="hover:text-brand-700 transition-colors">Plans</a>
            <a href="#faqs" className="hover:text-brand-700 transition-colors">FAQ</a>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/app/dashboard"
              className="text-sm font-medium text-gray-600 hover:text-brand-700 transition-colors hidden sm:block"
            >
              Sign In
            </Link>
            <Link
              to="/app/dashboard"
              className="px-4 py-2 bg-brand-600 text-white text-sm font-semibold rounded-lg hover:bg-brand-700 transition-colors shadow-sm"
            >
              Try Free →
            </Link>
          </div>
        </div>
      </nav>

      {/* ── Pricing Hero ── */}
      <section className="pt-16 pb-12 bg-gradient-to-b from-brand-50/50 via-white to-white text-center px-4">
        <div className="max-w-3xl mx-auto">
          <span className="px-3 py-1 bg-brand-100 text-brand-800 text-xs font-semibold rounded-full border border-brand-200 uppercase tracking-wider">
            Transparent Enterprise Pricing
          </span>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-gray-900 tracking-tight mt-4">
            Predictable Plans for Every AP Team
          </h1>
          <p className="mt-4 text-base sm:text-lg text-gray-600">
            Start free with straight-through processing. Upgrade when you need team collaboration,
            multimodal PDF vision, and real-time Slack decision cards.
          </p>

          {/* Billing Cycle Toggle */}
          <div className="mt-8 inline-flex items-center gap-2 p-1 bg-gray-100 rounded-xl border border-gray-200">
            <button
              onClick={() => setBillingCycle('monthly')}
              className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${
                billingCycle === 'monthly'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Monthly Billing
            </button>
            <button
              onClick={() => setBillingCycle('annual')}
              className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                billingCycle === 'annual'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span>Annual Billing</span>
              <span className="bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded text-[10px]">Save 20%</span>
            </button>
          </div>
        </div>
      </section>

      {/* ── Pricing Cards Grid ── */}
      <section id="plans" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
        <div className="grid md:grid-cols-3 gap-8 items-stretch">
          {/* Card 1: Starter (Free) */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-8 flex flex-col justify-between hover:shadow-md transition-shadow">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-900">Starter</h3>
                <span className="px-2.5 py-0.5 text-xs font-semibold bg-gray-100 text-gray-700 rounded-full">
                  Free Forever
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-2">
                Ideal for small businesses or single plants evaluating automated 3-way matching.
              </p>
              <div className="mt-6 flex items-baseline gap-1">
                <span className="text-4xl font-extrabold text-gray-900">₹0</span>
                <span className="text-xs text-gray-500">/ month</span>
              </div>

              <div className="mt-8 space-y-3">
                <div className="text-xs font-bold text-gray-900 uppercase tracking-wider">What's included:</div>
                <ul className="space-y-2.5 text-xs text-gray-600">
                  <li className="flex items-center gap-2">
                    <span className="text-emerald-500 font-bold">✓</span>
                    <span><strong>50 invoices</strong> / month</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-emerald-500 font-bold">✓</span>
                    <span>Deterministic 3-Way Match Engine</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-emerald-500 font-bold">✓</span>
                    <span>Standard FIN-AP-07 v3.2 Policy Rules</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-emerald-500 font-bold">✓</span>
                    <span>CSV Ingestion & Export</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-emerald-500 font-bold">✓</span>
                    <span>7-Day Audit Trail History</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-emerald-500 font-bold">✓</span>
                    <span>Up to 3 Team Users</span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-gray-100">
              <Link
                to="/app/dashboard"
                className="w-full py-2.5 px-4 bg-gray-900 text-white text-xs font-bold rounded-xl hover:bg-gray-800 transition-colors flex items-center justify-center gap-1.5 shadow-sm"
              >
                Start Free Now →
              </Link>
            </div>
          </div>

          {/* Card 2: Professional (Featured / Most Popular) */}
          <div className="bg-white rounded-2xl border-2 border-brand-600 shadow-xl p-8 flex flex-col justify-between relative overflow-hidden">
            <div className="absolute top-0 right-0 bg-brand-600 text-white text-[10px] font-extrabold uppercase tracking-wider py-1 px-3 rounded-bl-lg">
              Most Popular
            </div>

            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-brand-700">Professional</h3>
                <span className="px-2.5 py-0.5 text-xs font-bold bg-brand-100 text-brand-800 rounded-full">
                  For Growing Teams
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-2">
                For manufacturing & infrastructure enterprises needing multimodal AI and Slack mobile approvals.
              </p>
              <div className="mt-6 flex items-baseline gap-1">
                <span className="text-4xl font-extrabold text-gray-900">
                  {billingCycle === 'annual' ? '₹3,999' : '₹4,999'}
                </span>
                <span className="text-xs text-gray-500">/ month</span>
              </div>
              {billingCycle === 'annual' && (
                <div className="text-[11px] text-emerald-600 font-semibold mt-1">
                  Billed annually (₹47,988/year)
                </div>
              )}

              <div className="mt-8 space-y-3">
                <div className="text-xs font-bold text-gray-900 uppercase tracking-wider">Everything in Starter, plus:</div>
                <ul className="space-y-2.5 text-xs text-gray-600">
                  <li className="flex items-center gap-2">
                    <span className="text-brand-600 font-bold">✓</span>
                    <span><strong>2,000 invoices</strong> / month</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-brand-600 font-bold">✓</span>
                    <span><strong>Multimodal Gemini PDF OCR</strong> Ingestion</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-brand-600 font-bold">✓</span>
                    <span><strong>Slack Interactive Decision Cards</strong> (Approve/Reject)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-brand-600 font-bold">✓</span>
                    <span>Custom Category & Value-Band Tolerances</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-brand-600 font-bold">✓</span>
                    <span>1-Year Tamper-Proof Audit Trail</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-brand-600 font-bold">✓</span>
                    <span>Up to 15 Team Members with Role Governance</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-brand-600 font-bold">✓</span>
                    <span>Priority Email Support & Webhook Alerts</span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-gray-100">
              <Link
                to="/app/dashboard"
                className="w-full py-3 px-4 bg-brand-600 text-white text-xs font-bold rounded-xl hover:bg-brand-700 transition-all shadow-md shadow-brand-600/25 flex items-center justify-center gap-1.5"
              >
                <span>⚡</span> Start 14-Day Free Trial
              </Link>
            </div>
          </div>

          {/* Card 3: Enterprise */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-8 flex flex-col justify-between hover:shadow-md transition-shadow">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-900">Enterprise</h3>
                <span className="px-2.5 py-0.5 text-xs font-semibold bg-blue-100 text-blue-800 rounded-full">
                  Full Compliance
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-2">
                For large conglomerates with multi-plant operations, custom SAP/Oracle connectors, and SOX compliance.
              </p>
              <div className="mt-6 flex items-baseline gap-1">
                <span className="text-4xl font-extrabold text-gray-900">Custom</span>
              </div>
              <div className="text-[11px] text-gray-400 font-medium mt-1">
                Tailored to your monthly invoice run-rate
              </div>

              <div className="mt-8 space-y-3">
                <div className="text-xs font-bold text-gray-900 uppercase tracking-wider">Everything in Professional, plus:</div>
                <ul className="space-y-2.5 text-xs text-gray-600">
                  <li className="flex items-center gap-2">
                    <span className="text-emerald-500 font-bold">✓</span>
                    <span><strong>Unlimited invoices</strong> & unlimited users</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-emerald-500 font-bold">✓</span>
                    <span>Direct SAP S/4HANA & Oracle NetSuite Connectors</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-emerald-500 font-bold">✓</span>
                    <span>Government GSTN e-Invoice API Auto-Pull</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-emerald-500 font-bold">✓</span>
                    <span>MS Teams, WhatsApp & Slack Multi-Channel HITL</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-emerald-500 font-bold">✓</span>
                    <span>Perpetual 8-Year Statutory Audit Retention</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-emerald-500 font-bold">✓</span>
                    <span>Dedicated Technical Account Manager & 99.99% SLA</span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-gray-100">
              <a
                href="mailto:sales@policyguard.app?subject=Enterprise%20Inquiry%20-%20PolicyGuard%20AP"
                className="w-full py-2.5 px-4 bg-white border border-gray-300 text-gray-700 text-xs font-bold rounded-xl hover:bg-gray-50 transition-colors flex items-center justify-center gap-1.5 shadow-sm"
              >
                Contact Enterprise Sales →
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ── Feature Comparison Table ── */}
      <section className="py-16 bg-gray-50 border-t border-gray-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="text-2xl font-bold text-gray-900">Detailed Feature Comparison</h2>
            <p className="text-xs text-gray-500 mt-1">Everything you need to choose the right plan for your team.</p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-100 text-gray-700 font-bold border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">Feature</th>
                  <th className="py-3 px-4 text-center">Starter</th>
                  <th className="py-3 px-4 text-center bg-brand-50/50 text-brand-800">Professional</th>
                  <th className="py-3 px-4 text-center">Enterprise</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {[
                  ['Monthly Invoice Volume', '50', '2,000', 'Unlimited'],
                  ['Deterministic 3-Way Match Engine', '✓', '✓', '✓'],
                  ['Closed PO Defense (CL-1)', '✓', '✓', '✓'],
                  ['UoM 2-Hop Graph Conversion', '✓', '✓', '✓'],
                  ['Financial Controller Release (APR-1)', '✓', '✓', '✓'],
                  ['Multimodal PDF Ingestion (Gemini AI)', '—', '✓', '✓'],
                  ['Slack Interactive Mobile Approvals', '—', '✓', '✓'],
                  ['Audit Trail Retention', '7 Days', '1 Year', '8 Years (Perpetual)'],
                  ['Team Members Included', '3', '15', 'Unlimited'],
                  ['Direct SAP / Oracle Connectors', '—', 'Optional Add-on', 'Included'],
                  ['Support Channel', 'Community Docs', 'Priority Email', 'Dedicated CSM + 24/7 Phone'],
                ].map(([feat, s, p, e], i) => (
                  <tr key={i} className="hover:bg-gray-50/50">
                    <td className="py-3 px-4 font-medium text-gray-900">{feat}</td>
                    <td className="py-3 px-4 text-center text-gray-600">{s}</td>
                    <td className="py-3 px-4 text-center font-semibold text-brand-700 bg-brand-50/20">{p}</td>
                    <td className="py-3 px-4 text-center font-semibold text-gray-900">{e}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ── FAQ Section ── */}
      <section id="faqs" className="py-16 max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-10">
          <h2 className="text-2xl font-bold text-gray-900">Frequently Asked Questions</h2>
          <p className="text-xs text-gray-500 mt-1">Have questions? We have answers.</p>
        </div>

        <div className="space-y-3">
          {FAQS.map((faq, index) => (
            <div
              key={index}
              className="border border-gray-200 rounded-xl overflow-hidden bg-white shadow-sm transition-colors"
            >
              <button
                onClick={() => toggleFaq(index)}
                className="w-full py-4 px-5 text-left font-semibold text-sm text-gray-900 flex items-center justify-between gap-4 hover:bg-gray-50 transition-colors"
              >
                <span>{faq.q}</span>
                <span className="text-gray-400 text-base">{openFaq === index ? '−' : '+'}</span>
              </button>
              {openFaq === index && (
                <div className="px-5 pb-4 text-xs text-gray-600 leading-relaxed border-t border-gray-100 pt-3 bg-gray-50/30">
                  {faq.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="bg-gray-900 text-gray-400 py-10 border-t mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid sm:grid-cols-3 gap-8">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <span className="text-xl">🛡️</span>
                <span className="text-sm font-bold text-white">PolicyGuard AP</span>
              </div>
              <p className="text-xs leading-relaxed">
                Autonomous Three-Way Transaction Reconciliation for enterprise accounts payable.
              </p>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-gray-300 uppercase tracking-wider mb-3">Product</h4>
              <ul className="space-y-2 text-xs">
                <li><Link to="/" className="hover:text-white transition-colors">Home</Link></li>
                <li><Link to="/app/dashboard" className="hover:text-white transition-colors">Dashboard</Link></li>
                <li><Link to="/app/upload" className="hover:text-white transition-colors">PDF Ingestion</Link></li>
                <li><Link to="/pricing" className="hover:text-white transition-colors">Pricing</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-gray-300 uppercase tracking-wider mb-3">Security & Compliance</h4>
              <ul className="space-y-2 text-xs text-gray-400">
                <li>SOX Section 404 Ready</li>
                <li>GST e-Invoicing Verification</li>
                <li>100% Deterministic Engine</li>
              </ul>
            </div>
          </div>
          <div className="mt-8 pt-6 border-t border-gray-800 text-xs text-center text-gray-500">
            © 2026 PolicyGuard AP. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}

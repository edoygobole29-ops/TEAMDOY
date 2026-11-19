/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Navbar } from './components/Navbar.jsx';
import { Footer } from './components/Footer.jsx';
import { HomePage } from './components/HomePage.jsx';
import { BrowseMealsPage } from './components/BrowseMealsPage.jsx';
import { AboutPage } from './components/AboutPage.jsx';
import { AdminPage } from './components/AdminPage.jsx';
import { MealDetailModal } from './components/MealDetailModal.jsx';
import { ReportModal } from './components/ReportModal.jsx';
import { Lock, X, Key, ShieldCheck } from 'lucide-react';

export default function App() {
  const [currentTab, setCurrentTab] = useState('home');
  const [browseInitialSearch, setBrowseInitialSearch] = useState('');
  const [browseInitialDietary, setBrowseInitialDietary] = useState('');

  // Selected meal for detail view
  const [selectedMeal, setSelectedMeal] = useState(null);

  // Meal selected for reporting
  const [reportingMeal, setReportingMeal] = useState(null);

  // Admin authentication state
  const [adminEmail, setAdminEmail] = useState(() => {
    return localStorage.getItem('cmg_admin_email') || null;
  });
  const [showAdminLoginModal, setShowAdminLoginModal] = useState(false);
  const [loginInputEmail, setLoginInputEmail] = useState('');
  const [loginInputPassword, setLoginInputPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState(null);

  const handleUpdateAdminEmail = (email) => {
    setAdminEmail(email);
    if (email) {
      localStorage.setItem('cmg_admin_email', email);
    } else {
      localStorage.removeItem('cmg_admin_email');
    }
  };

  const handleNavigateToBrowse = (search = '', dietary = '') => {
    setBrowseInitialSearch(search);
    setBrowseInitialDietary(dietary);
    setCurrentTab('browse');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAdminLoginSubmit = async (e) => {
    e.preventDefault();
    const cleanEmail = loginInputEmail.trim().toLowerCase();
    const password = loginInputPassword;

    if (!cleanEmail) {
      setLoginError('Please enter your verifier email address.');
      return;
    }
    if (!password) {
      setLoginError('Please enter your verifier password credentials.');
      return;
    }

    setLoginLoading(true);
    setLoginError(null);

    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed. Please verify your credentials.');
      }

      handleUpdateAdminEmail(data.token || cleanEmail);
      setShowAdminLoginModal(false);
      setLoginInputPassword('');
      setCurrentTab('admin');
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setLoginLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 flex flex-col font-sans antialiased selection:bg-emerald-200 selection:text-emerald-900">
      {/* Top Banner Notice */}
      <div className="bg-emerald-950 text-emerald-200 text-[11px] py-1.5 px-4 text-center border-b border-emerald-900/40">
        <span>Sorsogon State University Bulan Campus • Verified Student Meal Directory MVP • Team DOY</span>
      </div>

      {/* Global Navigation */}
      <Navbar
        currentTab={currentTab}
        setCurrentTab={(tab) => {
          setCurrentTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        isAdminLoggedIn={!!adminEmail}
        adminEmail={adminEmail}
        onOpenAdminLogin={() => setShowAdminLoginModal(true)}
      />

      {/* Main Page Routing */}
      <main className="flex-1">
        {currentTab === 'home' && (
          <HomePage
            onNavigateToBrowse={handleNavigateToBrowse}
            onSelectMeal={(meal) => setSelectedMeal(meal)}
            onReportMeal={(meal) => setReportingMeal(meal)}
          />
        )}

        {currentTab === 'browse' && (
          <BrowseMealsPage
            initialSearch={browseInitialSearch}
            initialDietary={browseInitialDietary}
            onSelectMeal={(meal) => setSelectedMeal(meal)}
            onReportMeal={(meal) => setReportingMeal(meal)}
          />
        )}

        {currentTab === 'about' && <AboutPage />}

        {currentTab === 'admin' && (
          adminEmail ? (
            <AdminPage
              adminEmail={adminEmail}
              setAdminEmail={handleUpdateAdminEmail}
              onOpenMealDetail={(meal) => setSelectedMeal(meal)}
            />
          ) : (
            <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-stone-900 text-white flex items-center justify-center mx-auto shadow-lg">
                <Lock className="w-8 h-8 text-emerald-400" />
              </div>
              <h2 className="text-2xl font-black text-stone-900">Verifier Authentication Required</h2>
              <p className="text-sm text-stone-600 leading-relaxed">
                The Administrator & Verifier Portal is only accessible to authorized SorsU Bulan Campus team members upon signing in.
              </p>
              <div className="pt-2">
                <button
                  onClick={() => setShowAdminLoginModal(true)}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm transition"
                >
                  Sign In as Verifier
                </button>
              </div>
            </div>
          )
        )}
      </main>

      {/* Global Footer */}
      <Footer
        isAdminLoggedIn={!!adminEmail}
        onOpenAdminLogin={() => setShowAdminLoginModal(true)}
        onNavigate={(tab) => {
          if (tab === 'admin' && !adminEmail) {
            setShowAdminLoginModal(true);
            return;
          }
          setCurrentTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Meal Detail Modal */}
      {selectedMeal && (
        <MealDetailModal
          meal={selectedMeal}
          onClose={() => setSelectedMeal(null)}
          onReport={(meal) => setReportingMeal(meal)}
          onChoiceRecorded={(_id, count) => {
            setSelectedMeal((prev) => (prev ? { ...prev, choiceCount: count } : null));
          }}
        />
      )}

      {/* Report Modal */}
      {reportingMeal && (
        <ReportModal
          meal={reportingMeal}
          onClose={() => setReportingMeal(null)}
        />
      )}

      {/* Verifier Sign In Modal */}
      {showAdminLoginModal && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowAdminLoginModal(false)}
        >
          <div
            className="relative bg-white rounded-3xl max-w-md w-full shadow-2xl border border-stone-200 p-6 space-y-4 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-stone-900">
                <Lock className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-base">SSU Verifier Sign In</h3>
              </div>
              <button
                onClick={() => setShowAdminLoginModal(false)}
                className="p-1 rounded-full text-stone-400 hover:text-stone-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              Administrative functions and listing verifications are restricted to authorized SorsU Bulan Campus team members on the server allowlist.
            </p>

            {loginError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {loginError}
              </div>
            )}

            <form onSubmit={handleAdminLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
                  Verifier Email Address
                </label>
                <input
                  type="email"
                  value={loginInputEmail}
                  onChange={(e) => {
                    setLoginInputEmail(e.target.value);
                    setLoginError(null);
                  }}
                  placeholder="e.g. edoygobole29@gmail.com"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold uppercase tracking-wider text-stone-700">
                    Verifier Password / Passkey
                  </label>
                  <span className="text-[10px] text-stone-400">Required credentials</span>
                </div>
                <div className="relative">
                  <input
                    type="password"
                    value={loginInputPassword}
                    onChange={(e) => {
                      setLoginInputPassword(e.target.value);
                      setLoginError(null);
                    }}
                    placeholder="Enter verifier password (e.g. verifier2026)"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                    required
                  />
                </div>
              </div>

              <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 text-[11px] text-stone-600 space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-stone-800">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Authorized Verifier Accounts:</span>
                </div>
                <div className="font-mono text-emerald-800 space-y-1">
                  <div
                    onClick={() => {
                      setLoginInputEmail('edoygobole29@gmail.com');
                      setLoginInputPassword('verifier2026');
                    }}
                    className="cursor-pointer hover:underline flex items-center justify-between p-1 rounded hover:bg-emerald-50/80 transition"
                  >
                    <span>• edoygobole29@gmail.com</span>
                    <span className="text-[10px] bg-emerald-100 px-1.5 py-0.5 rounded text-emerald-800 font-sans">Fill Demo Pass</span>
                  </div>
                  <div
                    onClick={() => {
                      setLoginInputEmail('verifier.bulan@sorsu.edu.ph');
                      setLoginInputPassword('verifier2026');
                    }}
                    className="cursor-pointer hover:underline flex items-center justify-between p-1 rounded hover:bg-emerald-50/80 transition"
                  >
                    <span>• verifier.bulan@sorsu.edu.ph</span>
                    <span className="text-[10px] bg-emerald-100 px-1.5 py-0.5 rounded text-emerald-800 font-sans">Fill Demo Pass</span>
                  </div>
                </div>
                <p className="text-[10px] text-stone-500 pt-1 border-t border-stone-200">
                  Default passkey for authorized accounts: <code className="font-bold text-stone-700">verifier2026</code>
                </p>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdminLoginModal(false)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                  disabled={loginLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loginLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition disabled:opacity-50"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{loginLoading ? 'Authenticating...' : 'Sign In as Verifier'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar.jsx';
import { Footer } from './components/Footer.jsx';
import { HomePage } from './components/HomePage.jsx';
import { BrowseMealsPage } from './components/BrowseMealsPage.jsx';
import { AboutPage } from './components/AboutPage.jsx';
import { AdminPage } from './components/AdminPage.jsx';
import { MealDetailModal } from './components/MealDetailModal.jsx';
import { ReportModal } from './components/ReportModal.jsx';
import { Lock, X, Eye, EyeOff } from 'lucide-react';
import { fetchJsonWithRetry } from './utils/safeFetchJson.js';

export default function App() {
  const [currentTab, setCurrentTab] = useState('home');
  const [browseInitialSearch, setBrowseInitialSearch] = useState('');
  const [browseInitialDietary, setBrowseInitialDietary] = useState('');

  // Selected meal for detail view
  const [selectedMeal, setSelectedMeal] = useState(null);

  // Meal selected for reporting
  const [reportingMeal, setReportingMeal] = useState(null);

  // Admin session held strictly in React memory (never persisted to localStorage/sessionStorage)
  const [adminSession, setAdminSession] = useState(null);
  const adminToken = adminSession?.token || null;
  const adminEmail = adminSession?.email || null;

  const [showAdminLoginModal, setShowAdminLoginModal] = useState(false);
  const [requiresSetup, setRequiresSetup] = useState(false);
  const [loginInputEmail, setLoginInputEmail] = useState('');
  const [loginInputPassword, setLoginInputPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState(null);

  // Clear any legacy plaintext email key from browser storage
  useEffect(() => {
    try {
      localStorage.removeItem('cmg_admin_email');
    } catch (_e) {
      // Ignore storage access errors
    }
  }, []);

  const refreshAuthStatus = async () => {
    try {
      const { res, data } = await fetchJsonWithRetry('/api/admin/auth/status');
      if (res.ok && data) {
        setRequiresSetup(!!data.requiresSetup);
      }
    } catch (_err) {
      // Keep default state on transient network error
    }
  };

  const openAdminLoginModal = () => {
    setLoginError(null);
    setShowAdminLoginModal(true);
    refreshAuthStatus();
  };

  const handleAdminLogout = async () => {
    const activeToken = adminToken;
    setAdminSession(null);
    setCurrentTab('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (activeToken) {
      try {
        await fetch('/api/admin/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${activeToken}` },
        });
      } catch (_err) {
        // Ignore network errors during logout cleanup
      }
    }
  };

  const handleSessionInvalid = () => {
    setAdminSession(null);
    setLoginError('Your session has expired or is unauthorized. Please sign in again.');
    setShowAdminLoginModal(true);
    refreshAuthStatus();
  };

  const handleNavigateToBrowse = (search = '', dietary = '') => {
    setBrowseInitialSearch(search);
    setBrowseInitialDietary(dietary);
    setCurrentTab('browse');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAdminAuthSubmit = async (e) => {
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

    if (requiresSetup && password.length < 8) {
      setLoginError('Verifier password must be at least 8 characters long.');
      return;
    }

    setLoginLoading(true);
    setLoginError(null);

    try {
      const endpoint = requiresSetup
        ? '/api/admin/auth/setup'
        : '/api/admin/auth/login';
      let { res, data, isHtml } = await fetchJsonWithRetry(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password }),
      });

      if (!res.ok && data?.requiresSetup) {
        setRequiresSetup(true);
        if (password.length < 8) {
          throw new Error('Verifier password must be at least 8 characters long.');
        }
        ({ res, data, isHtml } = await fetchJsonWithRetry('/api/admin/auth/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, password }),
        }));
      }

      if (isHtml || !data) {
        throw new Error(
          'Unable to reach the authentication server right now. Please try again in a moment.'
        );
      }

      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed. Please verify your credentials.');
      }

      setAdminSession({
        token: data.token,
        email: data.user?.email || cleanEmail,
      });
      setRequiresSetup(false);
      setShowAdminLoginModal(false);
      setLoginInputPassword('');
      setShowLoginPassword(false);
      setCurrentTab('admin');
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setLoginLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f9f8] text-stone-900 flex flex-col font-sans antialiased selection:bg-emerald-200 selection:text-emerald-900">
      {/* Global Navigation */}
      <Navbar
        currentTab={currentTab}
        setCurrentTab={(tab) => {
          setCurrentTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        isAdminLoggedIn={!!adminToken}
        adminEmail={adminEmail}
        onOpenAdminLogin={openAdminLoginModal}
        onLogout={handleAdminLogout}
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
          adminToken ? (
            <AdminPage
              adminToken={adminToken}
              adminEmail={adminEmail}
              onSessionInvalid={handleSessionInvalid}
              onOpenMealDetail={(meal) => setSelectedMeal(meal)}
            />
          ) : (
            <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-stone-900 text-white flex items-center justify-center mx-auto shadow-lg">
                <Lock className="w-8 h-8 text-emerald-400" />
              </div>
              <h2 className="text-2xl font-black text-stone-900">Verifier Authentication Required</h2>
              <p className="text-sm text-stone-600 leading-relaxed">
                The Administrator &amp; Verifier Portal is strictly restricted to the authorized system owner upon signing in.
              </p>
              <div className="pt-2">
                <button
                  onClick={openAdminLoginModal}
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
        isAdminLoggedIn={!!adminToken}
        onOpenAdminLogin={openAdminLoginModal}
        onNavigate={(tab) => {
          if (tab === 'admin' && !adminToken) {
            openAdminLoginModal();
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
          className="fixed inset-0 z-50 overflow-y-auto bg-stone-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowAdminLoginModal(false)}
        >
          <div
            className="relative bg-white rounded-[24px] max-w-[440px] w-full shadow-[0_24px_48px_-12px_rgba(0,0,0,0.18)] border border-stone-100 p-7 sm:p-8 space-y-5 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4">
              <h3 className="font-extrabold text-[21px] text-stone-900 tracking-tight leading-tight">
                SSU Verifier Sign In
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAdminLoginModal(false);
                  setShowLoginPassword(false);
                }}
                className="w-8 h-8 rounded-full border border-stone-200 text-stone-400 hover:text-stone-700 hover:bg-stone-50 flex items-center justify-center transition shrink-0"
                aria-label="Close sign in dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[13.5px] text-stone-600 leading-relaxed">
              Administrative functions and listing verifications are restricted to authorized SorsU Bulan Campus team members on the server allowlist.
            </p>

            {loginError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {loginError}
              </div>
            )}

            <form onSubmit={handleAdminAuthSubmit} autoComplete="off" className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-stone-700 mb-2">
                  Verifier Email Address
                </label>
                <input
                  type="email"
                  name="verifier_email"
                  autoComplete="off"
                  value={loginInputEmail}
                  onChange={(e) => {
                    setLoginInputEmail(e.target.value);
                    setLoginError(null);
                  }}
                  className="w-full h-11 px-3.5 rounded-xl border border-stone-300/90 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600 font-medium bg-white"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-stone-700 mb-2">
                  Verifier Password
                </label>
                <div className="relative">
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    name="verifier_password"
                    autoComplete="new-password"
                    value={loginInputPassword}
                    onChange={(e) => {
                      setLoginInputPassword(e.target.value);
                      setLoginError(null);
                    }}
                    className="w-full h-11 pl-3.5 pr-11 rounded-xl border border-stone-300/90 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600 font-medium bg-white"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 px-3.5 flex items-center text-stone-400 hover:text-stone-600 transition"
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                  >
                    {showLoginPassword ? (
                      <EyeOff className="w-[18px] h-[18px]" />
                    ) : (
                      <Eye className="w-[18px] h-[18px]" />
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-2 flex flex-col items-center gap-2.5">
                <button
                  type="submit"
                  disabled={loginLoading}
                  className="px-7 py-2.5 rounded-xl bg-[#00895A] hover:bg-[#00734B] text-white font-bold text-sm shadow-xs transition disabled:opacity-50"
                >
                  {loginLoading ? 'Authenticating...' : 'Sign In'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAdminLoginModal(false);
                    setShowLoginPassword(false);
                  }}
                  className="px-6 py-2 rounded-xl border border-stone-300/90 bg-white text-sm font-semibold text-stone-700 hover:bg-stone-50 transition"
                  disabled={loginLoading}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

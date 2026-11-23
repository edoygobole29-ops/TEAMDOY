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
import { Lock, X, Eye, EyeOff, ShieldCheck } from 'lucide-react';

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
  const [confirmSetupPassword, setConfirmSetupPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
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
      const res = await fetch('/api/admin/auth/status');
      if (res.ok) {
        const data = await res.json();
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

    if (requiresSetup) {
      if (password.length < 8) {
        setLoginError('Owner password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmSetupPassword) {
        setLoginError('Passwords do not match. Please confirm your password.');
        return;
      }
    }

    setLoginLoading(true);
    setLoginError(null);

    try {
      const endpoint = requiresSetup
        ? '/api/admin/auth/setup'
        : '/api/admin/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (data?.requiresSetup) {
          setRequiresSetup(true);
        }
        throw new Error(data.error || 'Authentication failed. Please verify your credentials.');
      }

      setAdminSession({
        token: data.token,
        email: data.user?.email || cleanEmail,
      });
      setRequiresSetup(false);
      setShowAdminLoginModal(false);
      setLoginInputPassword('');
      setConfirmSetupPassword('');
      setShowLoginPassword(false);
      setShowConfirmPassword(false);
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

      {/* Verifier Sign In / First-Run Owner Claim Modal */}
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
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-base sm:text-lg text-stone-900">
                  {requiresSetup ? 'Set Owner Verifier Password' : 'SSU Verifier Sign In'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAdminLoginModal(false);
                  setShowLoginPassword(false);
                  setShowConfirmPassword(false);
                }}
                className="w-7 h-7 rounded-full border border-stone-200 text-stone-400 hover:text-stone-700 hover:bg-stone-50 flex items-center justify-center transition"
                aria-label="Close sign in dialog"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              {requiresSetup
                ? 'First-time setup: enter your authorized owner email and choose a strong password (minimum 8 characters) to lock and protect the Admin Dashboard.'
                : 'Access to the Admin Dashboard is strictly restricted to the authorized system owner. Other accounts will be denied.'}
            </p>

            {loginError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {loginError}
              </div>
            )}

            <form onSubmit={handleAdminAuthSubmit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-700 mb-1.5">
                  Verifier Email Address
                </label>
                <input
                  type="email"
                  value={loginInputEmail}
                  onChange={(e) => {
                    setLoginInputEmail(e.target.value);
                    setLoginError(null);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-700 mb-1.5">
                  {requiresSetup ? 'Create Verifier Password' : 'Verifier Password'}
                </label>
                <div className="relative">
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    value={loginInputPassword}
                    onChange={(e) => {
                      setLoginInputPassword(e.target.value);
                      setLoginError(null);
                    }}
                    minLength={requiresSetup ? 8 : undefined}
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 px-3 flex items-center text-stone-400 hover:text-stone-700 transition"
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                  >
                    {showLoginPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {requiresSetup && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-700 mb-1.5">
                    Confirm Verifier Password
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmSetupPassword}
                      onChange={(e) => {
                        setConfirmSetupPassword(e.target.value);
                        setLoginError(null);
                      }}
                      minLength={8}
                      className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute inset-y-0 right-0 px-3 flex items-center text-stone-400 hover:text-stone-700 transition"
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <div className="pt-2 flex flex-col items-center gap-2">
                <button
                  type="submit"
                  disabled={loginLoading}
                  className="px-6 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-bold text-xs shadow-xs transition disabled:opacity-50"
                >
                  {loginLoading
                    ? 'Authenticating...'
                    : requiresSetup
                    ? 'Save Password & Sign In'
                    : 'Sign In'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAdminLoginModal(false);
                    setShowLoginPassword(false);
                    setShowConfirmPassword(false);
                  }}
                  className="px-5 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition"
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

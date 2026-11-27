/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Navbar } from './components/Navbar.jsx';
import { Footer } from './components/Footer.jsx';
import { HomePage } from './components/HomePage.jsx';
import { BrowseMealsPage } from './components/BrowseMealsPage.jsx';
import { AboutPage } from './components/AboutPage.jsx';
import { AdminPage } from './components/AdminPage.jsx';
import { MealDetailModal } from './components/MealDetailModal.jsx';
import { ReportModal } from './components/ReportModal.jsx';
import { Lock, X, Eye, EyeOff } from 'lucide-react';
import { fetchJsonWithRetry, parseJsonResponse } from './utils/safeFetchJson.js';

function getOrCreateStudentToken(fallbackRef) {
  try {
    let token = localStorage.getItem('cmg_student_token');
    if (!token) {
      token = 'tok_' + Math.random().toString(36).substring(2, 12);
      localStorage.setItem('cmg_student_token', token);
    }
    return token;
  } catch (_e) {
    if (!fallbackRef.current) {
      fallbackRef.current = 'tok_' + Math.random().toString(36).substring(2, 12);
    }
    return fallbackRef.current;
  }
}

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

  // Student meal choice synchronization across Home, Browse Meals, and Detail Modal
  const studentTokenFallbackRef = useRef('');
  const [chosenMealIds, setChosenMealIds] = useState(() => new Set());
  const [mealChoiceCounts, setMealChoiceCounts] = useState({});
  const [pendingChoiceIds, setPendingChoiceIds] = useState(() => new Set());

  // Clear any legacy plaintext email key from browser storage & load student choices
  useEffect(() => {
    try {
      localStorage.removeItem('cmg_admin_email');
    } catch (_e) {
      // Ignore storage access errors
    }

    let cancelled = false;
    async function loadMyChoices() {
      const token = getOrCreateStudentToken(studentTokenFallbackRef);
      try {
        const { res, data } = await fetchJsonWithRetry(
          `/api/choices?token=${encodeURIComponent(token)}`
        );
        if (!cancelled && res.ok && Array.isArray(data?.chosenMealIds)) {
          setChosenMealIds(new Set(data.chosenMealIds));
        }
      } catch (_err) {
        // Ignore transient fetch errors; user can still toggle choices directly
      }
    }
    loadMyChoices();
    return () => {
      cancelled = true;
    };
  }, []);

  const syncMealCounts = useCallback((items) => {
    if (!Array.isArray(items) || items.length === 0) return;
    setMealChoiceCounts((prev) => {
      const next = { ...prev };
      for (const item of items) {
        if (item?.id && typeof item.choiceCount === 'number') {
          next[item.id] = item.choiceCount;
        }
      }
      return next;
    });
  }, []);

  const handleToggleMealChoice = useCallback(
    async (meal) => {
      if (!meal?.id) return;
      const mealId = meal.id;
      if (pendingChoiceIds.has(mealId)) return;

      const isCurrentlyChosen = chosenMealIds.has(mealId);
      const token = getOrCreateStudentToken(studentTokenFallbackRef);

      setPendingChoiceIds((prev) => {
        const next = new Set(prev);
        next.add(mealId);
        return next;
      });

      try {
        const res = await fetch(
          isCurrentlyChosen
            ? `/api/meals/${mealId}/choices?token=${encodeURIComponent(token)}`
            : `/api/meals/${mealId}/choices`,
          {
            method: isCurrentlyChosen ? 'DELETE' : 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Student-Token': token,
            },
            body: JSON.stringify({ dedupToken: token }),
          }
        );

        const { data } = await parseJsonResponse(res);
        if (res.ok && data) {
          const nextChosen =
            typeof data.chosen === 'boolean' ? data.chosen : !isCurrentlyChosen;
          const nextCount =
            typeof data.choiceCount === 'number'
              ? data.choiceCount
              : mealChoiceCounts[mealId] ?? meal.choiceCount ?? 0;

          setChosenMealIds((prev) => {
            const next = new Set(prev);
            if (nextChosen) {
              next.add(mealId);
            } else {
              next.delete(mealId);
            }
            return next;
          });

          setMealChoiceCounts((prev) => ({
            ...prev,
            [mealId]: nextCount,
          }));

          setSelectedMeal((prev) =>
            prev && prev.id === mealId ? { ...prev, choiceCount: nextCount } : prev
          );
        }
      } catch (err) {
        console.error('Failed to toggle meal choice:', err);
      } finally {
        setPendingChoiceIds((prev) => {
          const next = new Set(prev);
          next.delete(mealId);
          return next;
        });
      }
    },
    [chosenMealIds, mealChoiceCounts, pendingChoiceIds]
  );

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
            chosenMealIds={chosenMealIds}
            mealChoiceCounts={mealChoiceCounts}
            pendingChoiceIds={pendingChoiceIds}
            onToggleChoice={handleToggleMealChoice}
            onSyncMealCounts={syncMealCounts}
          />
        )}

        {currentTab === 'browse' && (
          <BrowseMealsPage
            initialSearch={browseInitialSearch}
            initialDietary={browseInitialDietary}
            onSelectMeal={(meal) => setSelectedMeal(meal)}
            onReportMeal={(meal) => setReportingMeal(meal)}
            chosenMealIds={chosenMealIds}
            mealChoiceCounts={mealChoiceCounts}
            pendingChoiceIds={pendingChoiceIds}
            onToggleChoice={handleToggleMealChoice}
            onSyncMealCounts={syncMealCounts}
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
              <p className="text-base text-stone-700 leading-relaxed">
                The Administrator &amp; Verifier Portal is strictly restricted to authorized system verifiers upon signing in.
              </p>
              <div className="pt-2">
                <button
                  onClick={openAdminLoginModal}
                  className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white font-bold text-sm shadow-sm transition"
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
          isChosen={chosenMealIds.has(selectedMeal.id)}
          choiceCount={mealChoiceCounts[selectedMeal.id] ?? selectedMeal.choiceCount ?? 0}
          choiceLoading={pendingChoiceIds.has(selectedMeal.id)}
          onToggleChoice={handleToggleMealChoice}
          onClose={() => setSelectedMeal(null)}
          onReport={(meal) => setReportingMeal(meal)}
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
          className="fixed inset-0 z-50 overflow-y-auto bg-stone-900/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowAdminLoginModal(false)}
        >
          <div
            className="relative bg-white rounded-[28px] max-w-[440px] w-full shadow-[0_24px_48px_-12px_rgba(0,0,0,0.16)] border border-stone-200/80 p-7 sm:p-9 space-y-5 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4">
              <h3 className="font-extrabold text-[22px] sm:text-2xl text-stone-900 tracking-tight leading-tight">
                SSU Verifier Sign In
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAdminLoginModal(false);
                  setShowLoginPassword(false);
                }}
                className="min-w-[44px] min-h-[44px] rounded-full border border-stone-200 text-stone-500 hover:text-stone-900 hover:bg-stone-50 flex items-center justify-center transition shrink-0"
                aria-label="Close sign in dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-base text-stone-600 leading-relaxed">
              Administrative functions and listing verifications are restricted to authorized SorsU Bulan Campus team members on the server allowlist.
            </p>

            {loginError && (
              <div
                role="alert"
                className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 text-sm font-medium text-[#991B1B]"
              >
                {loginError}
              </div>
            )}

            <form onSubmit={handleAdminAuthSubmit} noValidate autoComplete="off" className="space-y-5">
              <div>
                <label
                  htmlFor="verifier-email-input"
                  className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-2"
                >
                  VERIFIER EMAIL ADDRESS
                </label>
                <input
                  id="verifier-email-input"
                  type="email"
                  name="verifier_email"
                  autoComplete="off"
                  value={loginInputEmail}
                  onChange={(e) => {
                    setLoginInputEmail(e.target.value);
                    setLoginError(null);
                  }}
                  aria-label="Verifier Email Address"
                  className="w-full min-h-[48px] px-4 rounded-2xl border border-stone-300 text-base text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#047857] font-medium bg-white"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="verifier-password-input"
                  className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-2"
                >
                  VERIFIER PASSWORD
                </label>
                <div className="relative">
                  <input
                    id="verifier-password-input"
                    type={showLoginPassword ? 'text' : 'password'}
                    name="verifier_password"
                    autoComplete="new-password"
                    value={loginInputPassword}
                    onChange={(e) => {
                      setLoginInputPassword(e.target.value);
                      setLoginError(null);
                    }}
                    aria-label="Verifier Password"
                    className="w-full min-h-[48px] pl-4 pr-12 rounded-2xl border border-stone-300 text-base text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#047857] font-medium bg-white"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-1 min-w-[44px] min-h-[44px] flex items-center justify-center text-stone-500 hover:text-stone-900 transition"
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                  >
                    {showLoginPassword ? (
                      <EyeOff className="w-5 h-5" />
                    ) : (
                      <Eye className="w-5 h-5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-2 flex flex-col items-center gap-3">
                <button
                  type="submit"
                  disabled={loginLoading}
                  className="min-h-[46px] px-9 py-2.5 rounded-full bg-[#047857] hover:bg-[#065F46] text-white font-bold text-base shadow-xs transition disabled:opacity-50"
                >
                  {loginLoading ? 'Authenticating...' : 'Sign In'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAdminLoginModal(false);
                    setShowLoginPassword(false);
                  }}
                  className="min-h-[46px] px-9 py-2.5 rounded-full border border-stone-300 bg-white text-base font-bold text-stone-800 hover:bg-stone-50 transition"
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

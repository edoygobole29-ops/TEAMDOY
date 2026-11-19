import React, { useState, useEffect, useCallback } from 'react';
import { AdminMealFormModal } from './AdminMealFormModal.jsx';
import { AdminReportModal } from './AdminReportModal.jsx';
import {
  ShieldCheck,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
  Archive,
  RotateCcw,
  Flag,
  FileText,
  Activity,
  History,
  Lock,
  LogOut,
  SlidersHorizontal,
  ExternalLink,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';

export const AdminPage = ({
  adminEmail,
  setAdminEmail,
  onOpenMealDetail,
}) => {
  const [activeTab, setActiveTab] = useState('overview');

  // Login state
  const [inputEmail, setInputEmail] = useState(adminEmail || 'edoygobole29@gmail.com');
  const [authError, setAuthError] = useState(null);
  const [allowlist, setAllowlist] = useState([]);

  // Dashboard metrics & chart data
  const [metrics, setMetrics] = useState(null);
  const [chartData, setChartData] = useState(null);

  // Meals data
  const [meals, setMeals] = useState([]);
  const [mealStatusFilter, setMealStatusFilter] = useState('ALL');
  const [mealSearch, setMealSearch] = useState('');
  const [vendors, setVendors] = useState([]);

  // Reports data
  const [reports, setReports] = useState([]);
  const [reportStatusFilter, setReportStatusFilter] = useState('ALL');

  // Audit logs data
  const [auditLogs, setAuditLogs] = useState([]);

  // Loading & notification states
  const [loading, setLoading] = useState(false);
  const [bannerMessage, setBannerMessage] = useState(null);

  // Modals
  const [showMealModal, setShowMealModal] = useState(false);
  const [editingMeal, setEditingMeal] = useState(null);
  const [inspectingReport, setInspectingReport] = useState(null);

  // Check auth and allowlist on mount
  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch('/api/admin/auth/me', {
          headers: adminEmail ? { Authorization: `Bearer ${adminEmail}` } : {},
        });
        const data = await res.json();
        if (data.allowlist) setAllowlist(data.allowlist);
        if (data.authenticated && data.user) {
          setAdminEmail(data.user.email);
        }
      } catch (err) {
        console.error('Auth check error:', err);
      }
    }
    checkAuth();
  }, [adminEmail, setAdminEmail]);

  // Load vendors
  useEffect(() => {
    async function loadVendors() {
      try {
        const res = await fetch('/api/vendors');
        if (res.ok) {
          const list = await res.json();
          setVendors(list);
        }
      } catch (err) {
        console.error('Failed to load vendors:', err);
      }
    }
    loadVendors();
  }, []);

  // Fetch Dashboard Overview
  const fetchDashboard = useCallback(async () => {
    if (!adminEmail) return;
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${adminEmail}` },
      });
      if (res.ok) {
        const data = await res.json();
        setMetrics(data.metrics);
        setChartData(data.charts);
      }
    } catch (err) {
      console.error('Error fetching dashboard:', err);
    }
  }, [adminEmail]);

  // Fetch Meals
  const fetchMeals = useCallback(async () => {
    if (!adminEmail) return;
    try {
      const params = new URLSearchParams();
      if (mealStatusFilter !== 'ALL') params.append('status', mealStatusFilter);
      if (mealSearch.trim()) params.append('search', mealSearch.trim());

      const res = await fetch(`/api/admin/meals?${params.toString()}`, {
        headers: { Authorization: `Bearer ${adminEmail}` },
      });
      if (res.ok) {
        const data = await res.json();
        setMeals(data);
      }
    } catch (err) {
      console.error('Error fetching admin meals:', err);
    }
  }, [adminEmail, mealStatusFilter, mealSearch]);

  // Fetch Reports
  const fetchReports = useCallback(async () => {
    if (!adminEmail) return;
    try {
      const params = new URLSearchParams();
      if (reportStatusFilter !== 'ALL') params.append('status', reportStatusFilter);

      const res = await fetch(`/api/admin/reports?${params.toString()}`, {
        headers: { Authorization: `Bearer ${adminEmail}` },
      });
      if (res.ok) {
        const data = await res.json();
        setReports(data);
      }
    } catch (err) {
      console.error('Error fetching admin reports:', err);
    }
  }, [adminEmail, reportStatusFilter]);

  // Fetch Audit Logs
  const fetchAuditLogs = useCallback(async () => {
    if (!adminEmail) return;
    try {
      const res = await fetch('/api/admin/audit-logs', {
        headers: { Authorization: `Bearer ${adminEmail}` },
      });
      if (res.ok) {
        const data = await res.json();
        setAuditLogs(data);
      }
    } catch (err) {
      console.error('Error fetching audit logs:', err);
    }
  }, [adminEmail]);

  // Load active tab data
  useEffect(() => {
    if (!adminEmail) return;
    if (activeTab === 'overview') fetchDashboard();
    if (activeTab === 'meals') fetchMeals();
    if (activeTab === 'reports') fetchReports();
    if (activeTab === 'audit') fetchAuditLogs();
  }, [activeTab, adminEmail, fetchDashboard, fetchMeals, fetchReports, fetchAuditLogs]);

  const showBanner = (text, type = 'success') => {
    setBannerMessage({ text, type });
    setTimeout(() => setBannerMessage(null), 5000);
  };

  const handleLogin = (emailToUse) => {
    const clean = emailToUse.trim().toLowerCase();
    if (!clean) {
      setAuthError('Please enter an authorized email.');
      return;
    }
    setAdminEmail(clean);
    setAuthError(null);
    showBanner(`Signed in as verifier: ${clean}`);
  };

  const handleLogout = () => {
    setAdminEmail(null);
    showBanner('Logged out of admin portal.');
  };

  // State Transition Actions: Verify
  const handleVerifyMeal = async (meal) => {
    const notes = window.prompt(
      `Enter verification audit notes for "${meal.name}" (confirming stall visit & ingredients):`,
      meal.verificationNotes || 'On-site audit completed with stall manager; verified recipe and ingredients.'
    );
    if (notes === null) return; // User cancelled

    setLoading(true);
    try {
      const res = await fetch(`/api/admin/meals/${meal.id}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminEmail}`,
        },
        body: JSON.stringify({ notes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      showBanner(`Successfully verified "${meal.name}". Published to public directory!`);
      fetchMeals();
      fetchDashboard();
    } catch (err) {
      showBanner(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // State Transition Actions: Flag
  const handleFlagMeal = async (meal) => {
    const reason = window.prompt(
      `Enter reason for flagging "${meal.name}" (it will immediately disappear from the public directory):`,
      'Potential allergen cross-contact reported by students. Temporarily suspended for audit.'
    );
    if (!reason) return;

    setLoading(true);
    try {
      const res = await fetch(`/api/admin/meals/${meal.id}/flag`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminEmail}`,
        },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      showBanner(`"${meal.name}" has been FLAGGED and pulled from the public directory.`);
      fetchMeals();
      fetchDashboard();
    } catch (err) {
      showBanner(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // State Transition Actions: Archive
  const handleArchiveMeal = async (meal) => {
    if (!window.confirm(`Archive "${meal.name}"? It will be removed from active listings.`)) return;

    setLoading(true);
    try {
      const res = await fetch(`/api/admin/meals/${meal.id}/archive`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminEmail}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      showBanner(`"${meal.name}" archived.`);
      fetchMeals();
      fetchDashboard();
    } catch (err) {
      showBanner(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // State Transition Actions: Reopen
  const handleReopenMeal = async (meal) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/meals/${meal.id}/reopen`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminEmail}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      showBanner(`"${meal.name}" reopened as DRAFT. Ready for review.`);
      fetchMeals();
      fetchDashboard();
    } catch (err) {
      showBanner(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // Reset Sample Seed Database
  const handleResetSeed = async () => {
    if (
      !window.confirm(
        'Reset database with fresh SSU Bulan Campus sample demonstration data?'
      )
    ) {
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/admin/seed-reset', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminEmail}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      showBanner('Database reset successfully to clean sample seed state.');
      fetchDashboard();
      fetchMeals();
      fetchReports();
      fetchAuditLogs();
    } catch (err) {
      showBanner(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // Status Badge Helper
  const renderStatusBadge = (status) => {
    switch (status) {
      case 'VERIFIED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            <span>VERIFIED</span>
          </span>
        );
      case 'DRAFT':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-stone-200 text-stone-800">
            <SlidersHorizontal className="w-3 h-3 text-stone-600" />
            <span>DRAFT</span>
          </span>
        );
      case 'FLAGGED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800">
            <Flag className="w-3 h-3 text-rose-600" />
            <span>FLAGGED</span>
          </span>
        );
      case 'ARCHIVED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
            <Archive className="w-3 h-3 text-amber-600" />
            <span>ARCHIVED</span>
          </span>
        );
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Banner Notice */}
      {bannerMessage && (
        <div
          className={`p-4 rounded-2xl text-xs font-semibold flex items-center justify-between shadow-xs transition ${
            bannerMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
              : 'bg-rose-50 text-rose-900 border border-rose-200'
          }`}
        >
          <span>{bannerMessage.text}</span>
          <button
            onClick={() => setBannerMessage(null)}
            className="text-stone-400 hover:text-stone-700"
          >
            ✕
          </button>
        </div>
      )}

      {/* Admin Auth Header & Session Controls */}
      <div className="bg-stone-900 rounded-3xl p-6 text-white flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-md">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-500 text-stone-950 flex items-center justify-center font-bold">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              Administrator & Verifier Portal
            </h1>
          </div>
          <p className="text-xs text-stone-400">
            Sorsogon State University Bulan Campus Food Security & Audit System
          </p>
        </div>

        {/* Auth control */}
        <div className="flex flex-wrap items-center gap-3">
          {adminEmail ? (
            <div className="flex items-center gap-3 bg-stone-800/90 px-4 py-2 rounded-2xl border border-stone-700">
              <div className="text-left">
                <div className="text-[10px] uppercase font-bold text-emerald-400 tracking-wider">
                  Authorized Verifier
                </div>
                <div className="text-xs font-mono font-medium text-stone-200">
                  {adminEmail}
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="p-1.5 rounded-lg text-stone-400 hover:text-rose-400 hover:bg-stone-700/60 transition"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative">
                <input
                  type="email"
                  value={inputEmail}
                  onChange={(e) => setInputEmail(e.target.value)}
                  placeholder="Enter authorized verifier email..."
                  className="px-3 py-2 rounded-xl bg-stone-800 text-xs text-stone-100 border border-stone-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 w-64"
                />
              </div>
              <button
                onClick={() => handleLogin(inputEmail)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition"
              >
                Authenticate
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Allowlist Helper Information */}
      <div className="px-4 py-2.5 rounded-2xl bg-stone-100 border border-stone-200/80 text-xs text-stone-600 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 text-stone-500" />
          <span>
            Server-side Allowlist Enforced: <strong>edoygobole29@gmail.com</strong>, <strong>verifier.bulan@sorsu.edu.ph</strong>, <strong>admin@sorsu.edu.ph</strong>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleLogin('edoygobole29@gmail.com')}
            className="text-[11px] underline text-emerald-700 hover:text-emerald-900"
          >
            Switch to edoygobole29@gmail.com
          </button>
          <span>•</span>
          <button
            onClick={() => handleLogin('verifier.bulan@sorsu.edu.ph')}
            className="text-[11px] underline text-emerald-700 hover:text-emerald-900"
          >
            Switch to SorsU Verifier
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-stone-200 overflow-x-auto gap-2">
        <button
          onClick={() => setActiveTab('overview')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition whitespace-nowrap ${
            activeTab === 'overview'
              ? 'border-emerald-600 text-emerald-800 bg-emerald-50/50'
              : 'border-transparent text-stone-600 hover:text-stone-900'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>Dashboard Overview</span>
        </button>

        <button
          onClick={() => setActiveTab('meals')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition whitespace-nowrap ${
            activeTab === 'meals'
              ? 'border-emerald-600 text-emerald-800 bg-emerald-50/50'
              : 'border-transparent text-stone-600 hover:text-stone-900'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>Meal Listings ({meals.length || '...'})</span>
        </button>

        <button
          onClick={() => setActiveTab('reports')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition whitespace-nowrap ${
            activeTab === 'reports'
              ? 'border-emerald-600 text-emerald-800 bg-emerald-50/50'
              : 'border-transparent text-stone-600 hover:text-stone-900'
          }`}
        >
          <Flag className="w-4 h-4" />
          <span>Student Reports</span>
          {metrics?.pendingReports > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px]">
              {metrics.pendingReports}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('audit')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition whitespace-nowrap ${
            activeTab === 'audit'
              ? 'border-emerald-600 text-emerald-800 bg-emerald-50/50'
              : 'border-transparent text-stone-600 hover:text-stone-900'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Administrative Audit Trail</span>
        </button>
      </div>

      {/* TAB 1: OVERVIEW & CHARTS */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Total Listings
              </span>
              <div className="text-2xl font-black text-stone-900 mt-1">
                {metrics?.totalListings ?? '...'}
              </div>
            </div>

            <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200 shadow-2xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                Verified
              </span>
              <div className="text-2xl font-black text-emerald-700 mt-1">
                {metrics?.verifiedMeals ?? '...'}
              </div>
            </div>

            <div className="bg-stone-50 p-4 rounded-2xl border border-stone-200 shadow-2xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-600">
                Drafts
              </span>
              <div className="text-2xl font-black text-stone-700 mt-1">
                {metrics?.draftListings ?? '...'}
              </div>
            </div>

            <div className="bg-rose-50/70 p-4 rounded-2xl border border-rose-200 shadow-2xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-800">
                Flagged
              </span>
              <div className="text-2xl font-black text-rose-700 mt-1">
                {metrics?.flaggedListings ?? '...'}
              </div>
            </div>

            <div className="bg-amber-50/70 p-4 rounded-2xl border border-amber-200 shadow-2xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                Archived
              </span>
              <div className="text-2xl font-black text-amber-700 mt-1">
                {metrics?.archivedListings ?? '...'}
              </div>
            </div>

            <div className="bg-rose-100/70 p-4 rounded-2xl border border-rose-300 shadow-2xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-900">
                Pending Reports
              </span>
              <div className="text-2xl font-black text-rose-900 mt-1">
                {metrics?.pendingReports ?? '...'}
              </div>
            </div>

            <div className="bg-teal-50/70 p-4 rounded-2xl border border-teal-200 shadow-2xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-teal-800">
                Total Choices
              </span>
              <div className="text-2xl font-black text-teal-700 mt-1">
                {metrics?.totalMealChoices ?? '...'}
              </div>
            </div>
          </div>

          {/* Real Recharts Visualizations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 1: Dietary Distribution */}
            <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-2xs space-y-4">
              <div>
                <h3 className="font-bold text-sm text-stone-900">
                  Dietary Classification Distribution
                </h3>
                <p className="text-xs text-stone-500">
                  Number of verified meals meeting each strict dietary restriction
                </p>
              </div>
              <div className="h-64 w-full">
                {chartData?.dietaryDistribution && chartData.dietaryDistribution.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData.dietaryDistribution}>
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#059669" radius={[6, 6, 0, 0]}>
                        {chartData.dietaryDistribution.map((_, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={['#059669', '#0d9488', '#0284c7', '#6366f1', '#d97706'][index % 5]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-stone-400">
                    No dietary data available
                  </div>
                )}
              </div>
            </div>

            {/* Chart 2: Top Chosen Meals ("I Chose This" Events) */}
            <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-2xs space-y-4">
              <div>
                <h3 className="font-bold text-sm text-stone-900">
                  Top Student Meal Choices ("I Chose This" Intent)
                </h3>
                <p className="text-xs text-stone-500">
                  Total student taps recorded in database per verified meal
                </p>
              </div>
              <div className="h-64 w-full">
                {chartData?.topChosenMeals && chartData.topChosenMeals.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData.topChosenMeals}
                      layout="vertical"
                      margin={{ left: 40 }}
                    >
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={130}
                        tick={{ fontSize: 11 }}
                      />
                      <Tooltip />
                      <Bar dataKey="choiceCount" fill="#0284c7" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-stone-400">
                    No student choices recorded yet
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Quick Actions & Seed Tools */}
          <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-stone-600">
              Database state: <strong>SQLite (WAL mode enabled)</strong> • Seed data clearly marked as demonstration records.
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleResetSeed}
                className="px-3 py-1.5 rounded-xl border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-white transition flex items-center gap-1.5 shadow-2xs"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload Seed Demonstration Data</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MEAL MANAGEMENT TABLE */}
      {activeTab === 'meals' && (
        <div className="space-y-4">
          {/* Controls: Search, Status Filter, and Add Meal button */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {['ALL', 'VERIFIED', 'DRAFT', 'FLAGGED', 'ARCHIVED'].map((st) => (
                <button
                  key={st}
                  onClick={() => setMealStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border ${
                    mealStatusFilter === st
                      ? 'bg-stone-900 text-white border-stone-900 shadow-2xs'
                      : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={mealSearch}
                  onChange={(e) => setMealSearch(e.target.value)}
                  placeholder="Filter table..."
                  className="pl-9 pr-3 py-1.5 rounded-xl border border-stone-300 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <button
                onClick={() => {
                  setEditingMeal(null);
                  setShowMealModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition shadow-2xs"
              >
                <Plus className="w-4 h-4" />
                <span>Add Listing</span>
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-stone-700">
                <thead className="bg-stone-50 border-b border-stone-200 uppercase font-bold tracking-wider text-stone-500 text-[10px]">
                  <tr>
                    <th className="p-3.5">Meal Name</th>
                    <th className="p-3.5">Stall / Vendor</th>
                    <th className="p-3.5">Price</th>
                    <th className="p-3.5">Dietary</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">Verification</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {meals.length > 0 ? (
                    meals.map((meal) => (
                      <tr key={meal.id} className="hover:bg-stone-50/60 transition">
                        <td className="p-3.5 font-bold text-stone-900 max-w-[200px] truncate">
                          {meal.name}
                          {meal.isSampleSeed === 1 && (
                            <span className="ml-1.5 px-1.5 py-0.2 rounded text-[9px] bg-stone-100 text-stone-500">
                              seed
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 text-stone-600 max-w-[180px] truncate">
                          <div className="font-medium text-stone-800">{meal.vendorName}</div>
                          <div className="text-[10px] text-stone-400">{meal.vendorLocation}</div>
                        </td>
                        <td className="p-3.5 font-bold text-stone-900">
                          ₱{meal.price.toFixed(2)}
                        </td>
                        <td className="p-3.5">
                          <div className="flex flex-wrap gap-1 max-w-[180px]">
                            {meal.dietaryRestrictions && meal.dietaryRestrictions.length > 0 ? (
                              meal.dietaryRestrictions.map((d) => (
                                <span
                                  key={d}
                                  className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200/60"
                                >
                                  {d}
                                </span>
                              ))
                            ) : (
                              <span className="text-stone-400">—</span>
                            )}
                          </div>
                        </td>
                        <td className="p-3.5">
                          {renderStatusBadge(meal.status)}
                        </td>
                        <td className="p-3.5 text-[11px] text-stone-500">
                          {meal.verifiedAt ? (
                            <div>
                              <div className="font-medium text-stone-700">
                                {new Date(meal.verifiedAt).toLocaleDateString()}
                              </div>
                              <div className="text-[10px] text-stone-400 truncate max-w-[120px]">
                                by {meal.verifiedByAdminName || 'Verifier'}
                              </div>
                            </div>
                          ) : (
                            <span className="text-stone-400 italic">Not Verified</span>
                          )}
                        </td>
                        <td className="p-3.5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* View action */}
                            <button
                              onClick={() => onOpenMealDetail(meal)}
                              className="p-1 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100"
                              title="Preview as student"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>

                            {/* Edit action */}
                            <button
                              onClick={() => {
                                setEditingMeal(meal);
                                setShowMealModal(true);
                              }}
                              className="p-1 rounded-lg text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 text-xs font-semibold"
                              title="Edit listing details"
                            >
                              Edit
                            </button>

                            {/* State transitions */}
                            {(meal.status === 'DRAFT' || meal.status === 'FLAGGED') && (
                              <button
                                onClick={() => handleVerifyMeal(meal)}
                                className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-2xs"
                                title="Explicit verification review"
                              >
                                Verify
                              </button>
                            )}

                            {meal.status === 'VERIFIED' && (
                              <button
                                onClick={() => handleFlagMeal(meal)}
                                className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold border border-rose-200"
                                title="Flag issue / withdraw from directory"
                              >
                                Flag
                              </button>
                            )}

                            {meal.status !== 'ARCHIVED' ? (
                              <button
                                onClick={() => handleArchiveMeal(meal)}
                                className="p-1 rounded-lg text-stone-400 hover:text-stone-600"
                                title="Archive listing"
                              >
                                <Archive className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button
                                onClick={() => handleReopenMeal(meal)}
                                className="px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 text-[11px] font-semibold"
                                title="Reopen as DRAFT"
                              >
                                Reopen
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-xs text-stone-400">
                        No meal listings found for this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: STUDENT REPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {['ALL', 'PENDING', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED'].map((st) => (
                <button
                  key={st}
                  onClick={() => setReportStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border ${
                    reportStatusFilter === st
                      ? 'bg-stone-900 text-white border-stone-900 shadow-2xs'
                      : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <button
              onClick={fetchReports}
              className="p-1.5 rounded-xl border border-stone-200 text-stone-600 hover:bg-stone-50"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-2xs">
            <table className="w-full text-left text-xs text-stone-700">
              <thead className="bg-stone-50 border-b border-stone-200 uppercase font-bold tracking-wider text-stone-500 text-[10px]">
                <tr>
                  <th className="p-3.5">Ref Code</th>
                  <th className="p-3.5">Meal / Vendor</th>
                  <th className="p-3.5">Category</th>
                  <th className="p-3.5">Report Description</th>
                  <th className="p-3.5">Date Submitted</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {reports.length > 0 ? (
                  reports.map((rpt) => (
                    <tr key={rpt.id} className="hover:bg-stone-50/60 transition">
                      <td className="p-3.5 font-mono font-bold text-stone-900">
                        {rpt.referenceCode}
                      </td>
                      <td className="p-3.5 max-w-[160px] truncate">
                        <div className="font-bold text-stone-900">{rpt.mealName}</div>
                        <div className="text-[10px] text-stone-400">{rpt.vendorName}</div>
                      </td>
                      <td className="p-3.5 font-medium text-stone-800">
                        {rpt.category}
                      </td>
                      <td className="p-3.5 text-stone-600 max-w-xs truncate">
                        {rpt.description}
                      </td>
                      <td className="p-3.5 text-[11px] text-stone-500">
                        {new Date(rpt.submittedAt).toLocaleDateString()}
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            rpt.status === 'PENDING'
                              ? 'bg-rose-100 text-rose-800'
                              : rpt.status === 'UNDER_REVIEW'
                              ? 'bg-amber-100 text-amber-800'
                              : rpt.status === 'RESOLVED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-stone-100 text-stone-600'
                          }`}
                        >
                          {rpt.status}
                        </span>
                      </td>
                      <td className="p-3.5 text-right">
                        <button
                          onClick={() => setInspectingReport(rpt)}
                          className="px-2.5 py-1 rounded-lg bg-stone-900 hover:bg-stone-800 text-white font-semibold text-xs transition shadow-2xs"
                        >
                          Review & Action
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-xs text-stone-400">
                      No reports found for this status.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: AUDIT LOGS */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-stone-900">
              Administrative Audit Log (Immutable Record)
            </h3>
            <button
              onClick={fetchAuditLogs}
              className="p-1.5 rounded-xl border border-stone-200 text-stone-600 hover:bg-stone-50"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-2xs">
            <table className="w-full text-left text-xs text-stone-700">
              <thead className="bg-stone-50 border-b border-stone-200 uppercase font-bold tracking-wider text-stone-500 text-[10px]">
                <tr>
                  <th className="p-3.5">Timestamp</th>
                  <th className="p-3.5">Administrator</th>
                  <th className="p-3.5">Action</th>
                  <th className="p-3.5">Target Entity</th>
                  <th className="p-3.5">Change Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 font-mono text-[11px]">
                {auditLogs.length > 0 ? (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-stone-50/60">
                      <td className="p-3.5 text-stone-500 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="p-3.5 font-bold text-stone-900 whitespace-nowrap">
                        {log.adminEmail}
                      </td>
                      <td className="p-3.5">
                        <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-800 font-bold">
                          {log.action}
                        </span>
                      </td>
                      <td className="p-3.5 text-stone-600 whitespace-nowrap">
                        {log.entityType} ({log.entityId})
                      </td>
                      <td className="p-3.5 text-stone-600 max-w-sm truncate">
                        {log.changeDetails}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-xs text-stone-400 font-sans">
                      No audit records logged yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {showMealModal && (
        <AdminMealFormModal
          meal={editingMeal}
          vendors={vendors}
          adminToken={adminEmail || 'edoygobole29@gmail.com'}
          onClose={() => {
            setShowMealModal(false);
            setEditingMeal(null);
          }}
          onSuccess={(saved) => {
            setShowMealModal(false);
            setEditingMeal(null);
            showBanner(`Meal "${saved.name}" saved successfully.`);
            fetchMeals();
            fetchDashboard();
          }}
        />
      )}

      {/* Report Review Modal */}
      {inspectingReport && (
        <AdminReportModal
          report={inspectingReport}
          adminToken={adminEmail || 'edoygobole29@gmail.com'}
          onClose={() => setInspectingReport(null)}
          onSuccess={(updated) => {
            setInspectingReport(null);
            showBanner(`Report ${updated.referenceCode} updated.`);
            fetchReports();
            fetchDashboard();
          }}
        />
      )}
    </div>
  );
};

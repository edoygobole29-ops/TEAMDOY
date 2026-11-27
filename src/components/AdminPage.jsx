import React, { useState, useEffect, useCallback } from 'react';
import { AdminMealFormModal } from './AdminMealFormModal.jsx';
import { AdminReportModal } from './AdminReportModal.jsx';
import { X, CheckCircle2, AlertTriangle, Clock, Archive } from 'lucide-react';
import { fetchJsonWithRetry, parseJsonResponse } from '../utils/safeFetchJson.js';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  LabelList,
} from 'recharts';

const DIETARY_CHART_COLORS = [
  '#059669',
  '#0f766e',
  '#0284c7',
  '#6366f1',
  '#d97706',
  '#10b981',
];

export const AdminPage = ({
  adminToken,
  adminEmail,
  onSessionInvalid,
  onOpenMealDetail,
}) => {
  const [activeTab, setActiveTab] = useState('overview');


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

  // In-app action prompt/confirm modal (replaces window.prompt / window.confirm)
  const [actionDialog, setActionDialog] = useState(null);
  const [actionInput, setActionInput] = useState('');

  useEffect(() => {
    if (!adminToken) return;
    async function checkAuth() {
      try {
        const { res, data } = await fetchJsonWithRetry('/api/admin/auth/me', {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        if (res.ok && data && (!data.authenticated || !data.user)) {
          if (onSessionInvalid) onSessionInvalid();
        }
      } catch (err) {
        console.error('Auth check error:', err);
      }
    }
    checkAuth();
  }, [adminToken, onSessionInvalid]);

  const fetchVendors = useCallback(async () => {
    if (!adminToken) return;
    try {
      const { res, data } = await fetchJsonWithRetry('/api/admin/vendors', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401 || res.status === 403) {
        if (onSessionInvalid) onSessionInvalid();
        return;
      }
      if (res.ok && data) {
        setVendors(data);
      }
    } catch (err) {
      console.error('Failed to load vendors:', err);
    }
  }, [adminToken, onSessionInvalid]);

  useEffect(() => {
    fetchVendors();
  }, [fetchVendors]);

  const fetchDashboard = useCallback(async () => {
    if (!adminToken) return;
    try {
      const { res, data } = await fetchJsonWithRetry('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401 || res.status === 403) {
        if (onSessionInvalid) onSessionInvalid();
        return;
      }
      if (res.ok && data) {
        setMetrics(data.metrics);
        setChartData(data.charts);
      }
    } catch (err) {
      console.error('Error fetching dashboard:', err);
    }
  }, [adminToken, onSessionInvalid]);

  const fetchMeals = useCallback(async () => {
    if (!adminToken) return;
    try {
      const params = new URLSearchParams();
      if (mealStatusFilter !== 'ALL') params.append('status', mealStatusFilter);
      if (mealSearch.trim()) params.append('search', mealSearch.trim());

      const { res, data } = await fetchJsonWithRetry(`/api/admin/meals?${params.toString()}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401 || res.status === 403) {
        if (onSessionInvalid) onSessionInvalid();
        return;
      }
      if (res.ok && data) {
        setMeals(data);
      }
    } catch (err) {
      console.error('Error fetching admin meals:', err);
    }
  }, [adminToken, mealStatusFilter, mealSearch, onSessionInvalid]);

  const fetchReports = useCallback(async () => {
    if (!adminToken) return;
    try {
      const params = new URLSearchParams();
      if (reportStatusFilter !== 'ALL') params.append('status', reportStatusFilter);

      const { res, data } = await fetchJsonWithRetry(`/api/admin/reports?${params.toString()}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401 || res.status === 403) {
        if (onSessionInvalid) onSessionInvalid();
        return;
      }
      if (res.ok && data) {
        setReports(data);
      }
    } catch (err) {
      console.error('Error fetching admin reports:', err);
    }
  }, [adminToken, reportStatusFilter, onSessionInvalid]);

  const fetchAuditLogs = useCallback(async () => {
    if (!adminToken) return;
    try {
      const { res, data } = await fetchJsonWithRetry('/api/admin/audit-logs', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401 || res.status === 403) {
        if (onSessionInvalid) onSessionInvalid();
        return;
      }
      if (res.ok && data) {
        setAuditLogs(data);
      }
    } catch (err) {
      console.error('Error fetching audit logs:', err);
    }
  }, [adminToken, onSessionInvalid]);

  // Initial load so tab counts and overview are ready immediately
  useEffect(() => {
    if (!adminToken) return;
    fetchDashboard();
    fetchMeals();
    fetchReports();
  }, [adminToken, fetchDashboard, fetchMeals, fetchReports]);

  useEffect(() => {
    if (!adminToken) return;
    if (activeTab === 'overview') fetchDashboard();
    if (activeTab === 'meals') {
      fetchMeals();
      fetchVendors();
    }
    if (activeTab === 'reports') fetchReports();
    if (activeTab === 'audit') fetchAuditLogs();
  }, [activeTab, adminToken, fetchDashboard, fetchMeals, fetchVendors, fetchReports, fetchAuditLogs]);

  const showBanner = (text, type = 'success') => {
    setBannerMessage({ text, type });
    setTimeout(() => setBannerMessage(null), 5000);
  };

  // Open Verify Dialog
  const openVerifyDialog = (meal) => {
    setActionInput(
      meal.verificationNotes ||
        'On-site audit completed with stall manager; verified recipe and ingredients.'
    );
    setActionDialog({
      type: 'verify',
      meal,
      title: 'Verify Meal Listing',
      description: `Confirm on-site stall visit & ingredient verification for "${meal.name}".`,
      inputLabel: 'Verification Audit Notes',
      confirmLabel: 'Confirm & Publish',
      confirmStyle: 'emerald',
    });
  };

  // Open Flag Dialog
  const openFlagDialog = (meal) => {
    setActionInput(
      'Potential allergen cross-contact reported by students. Temporarily suspended for audit.'
    );
    setActionDialog({
      type: 'flag',
      meal,
      title: 'Flag Meal Listing',
      description: `Flagging "${meal.name}" immediately removes it from the public student directory until re-verified.`,
      inputLabel: 'Flagging Reason *',
      confirmLabel: 'Flag Meal',
      confirmStyle: 'rose',
    });
  };

  // Open Archive Dialog
  const openArchiveDialog = (meal) => {
    setActionInput('');
    setActionDialog({
      type: 'archive',
      meal,
      title: 'Archive Meal Listing',
      description: `Archive "${meal.name}"? It will be removed from active public listings.`,
      confirmLabel: 'Archive Listing',
      confirmStyle: 'amber',
    });
  };

  // Open Delete Meal Dialog
  const openDeleteDialog = (meal) => {
    setActionInput('');
    setActionDialog({
      type: 'delete',
      meal,
      title: 'Delete Meal Listing',
      description: `Permanently delete "${meal.name}"? This action cannot be undone.`,
      confirmLabel: 'Delete Listing',
      confirmStyle: 'rose',
    });
  };

  // Open Seed Reset Dialog
  const openSeedResetDialog = () => {
    setActionInput('');
    setActionDialog({
      type: 'seed-reset',
      title: 'Restore Default Campus Menu',
      description:
        'Restore the default SSU Bulan Campus meal listings and stall directory? Any unsaved edits will revert to the baseline menu.',
      confirmLabel: 'Restore Default Menu',
      confirmStyle: 'dark',
    });
  };

  const handleConfirmActionDialog = async (e) => {
    e.preventDefault();
    if (!actionDialog) return;

    const { type, meal } = actionDialog;
    setLoading(true);

    try {
      if (type === 'verify') {
        const res = await fetch(`/api/admin/meals/${meal.id}/verify`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ notes: actionInput }),
        });
        const { data } = await parseJsonResponse(res);
        if (!res.ok) throw new Error(data?.error || 'Failed to verify meal.');
        showBanner(`Successfully verified "${meal.name}". Published to public directory.`);
      } else if (type === 'flag') {
        if (!actionInput.trim()) {
          throw new Error('Flagging reason is required.');
        }
        const res = await fetch(`/api/admin/meals/${meal.id}/flag`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ reason: actionInput.trim() }),
        });
        const { data } = await parseJsonResponse(res);
        if (!res.ok) throw new Error(data?.error || 'Failed to flag meal.');
        showBanner(`"${meal.name}" has been FLAGGED and withdrawn from the public directory.`);
      } else if (type === 'archive') {
        const res = await fetch(`/api/admin/meals/${meal.id}/archive`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        const { data } = await parseJsonResponse(res);
        if (!res.ok) throw new Error(data?.error || 'Failed to archive meal.');
        showBanner(`"${meal.name}" archived.`);
        setShowMealModal(false);
        setEditingMeal(null);
      } else if (type === 'delete') {
        const res = await fetch(`/api/admin/meals/${meal.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        const { data } = await parseJsonResponse(res);
        if (!res.ok) throw new Error(data?.error || 'Failed to delete meal.');
        showBanner(`"${meal.name}" deleted.`);
      } else if (type === 'seed-reset') {
        const res = await fetch('/api/admin/seed-reset', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        const { data } = await parseJsonResponse(res);
        if (!res.ok) throw new Error(data?.error || 'Failed to reset database.');
        showBanner('Database reset successfully to clean sample seed state.');
      }

      setActionDialog(null);
      fetchDashboard();
      fetchMeals();
      fetchVendors();
      fetchReports();
      fetchAuditLogs();
    } catch (err) {
      showBanner(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleReopenMeal = async (meal) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/meals/${meal.id}/reopen`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const { data } = await parseJsonResponse(res);
      if (!res.ok) throw new Error(data?.error || 'Failed to reopen meal.');

      showBanner(`"${meal.name}" reopened as DRAFT. Ready for review.`);
      fetchMeals();
      fetchDashboard();
    } catch (err) {
      showBanner(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const renderStatusBadge = (status) => {
    switch (status) {
      case 'VERIFIED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-50 text-[#065F46] border border-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>VERIFIED</span>
          </span>
        );
      case 'DRAFT':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-stone-100 text-stone-800 border border-stone-300">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>DRAFT</span>
          </span>
        );
      case 'FLAGGED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-rose-50 text-[#991B1B] border border-rose-300">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>FLAGGED</span>
          </span>
        );
      case 'ARCHIVED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-amber-50 text-[#78350F] border border-amber-300">
            <Archive className="w-3.5 h-3.5 shrink-0" />
            <span>ARCHIVED</span>
          </span>
        );
      default:
        return null;
    }
  };

  const formatVerificationDate = (isoString) => {
    if (!isoString) return null;
    return new Date(isoString).toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const formatShortDate = (isoString) => {
    if (!isoString) return '—';
    return new Date(isoString).toLocaleDateString('en-US');
  };

  const totalMealCount = metrics?.totalListings ?? meals.length;
  const openReportCount =
    metrics?.pendingReports ??
    reports.filter((r) => r.status === 'PENDING' || r.status === 'UNDER_REVIEW').length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-5">
      {/* Top Banner Notice */}
      {bannerMessage && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-semibold flex items-center justify-between shadow-xs transition ${
            bannerMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
              : 'bg-rose-50 text-rose-900 border border-rose-200'
          }`}
        >
          <span>{bannerMessage.text}</span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-stone-400 hover:text-stone-700"
          >
            ✕
          </button>
        </div>
      )}

      {/* Admin Auth Header */}
      <div className="bg-[#047857] rounded-3xl p-6 text-white shadow-sm">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
            Admin Dashboard
          </h1>
          <p className="text-xs text-emerald-100/90">
            Sorsogon State University Bulan Campus Food Security &amp; Audit System
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-stone-200 overflow-x-auto gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`min-h-[44px] px-4 py-2.5 text-sm font-bold rounded-t-xl border-b-2 transition whitespace-nowrap ${
            activeTab === 'overview'
              ? 'border-[#047857] text-[#065F46] bg-emerald-50/70'
              : 'border-transparent text-stone-700 hover:text-stone-900'
          }`}
        >
          Dashboard Overview
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('meals')}
          className={`min-h-[44px] px-4 py-2.5 text-sm font-bold rounded-t-xl border-b-2 transition whitespace-nowrap ${
            activeTab === 'meals'
              ? 'border-[#047857] text-[#065F46] bg-emerald-50/70'
              : 'border-transparent text-stone-700 hover:text-stone-900'
          }`}
        >
          Meal Listings ({totalMealCount})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('reports')}
          className={`min-h-[44px] px-4 py-2.5 text-sm font-bold rounded-t-xl border-b-2 transition whitespace-nowrap ${
            activeTab === 'reports'
              ? 'border-[#047857] text-[#065F46] bg-emerald-50/70'
              : 'border-transparent text-stone-700 hover:text-stone-900'
          }`}
        >
          Student Reports ({openReportCount})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('audit')}
          className={`min-h-[44px] px-4 py-2.5 text-sm font-bold rounded-t-xl border-b-2 transition whitespace-nowrap ${
            activeTab === 'audit'
              ? 'border-[#047857] text-[#065F46] bg-emerald-50/70'
              : 'border-transparent text-stone-700 hover:text-stone-900'
          }`}
        >
          Administrative Audit Trail
        </button>
      </div>

      {/* TAB 1: OVERVIEW & CHARTS */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                Total Listings
              </span>
              <div className="text-2xl font-black text-stone-900 mt-1">
                {metrics?.totalListings ?? '—'}
              </div>
            </div>

            <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                Verified
              </span>
              <div className="text-2xl font-black text-emerald-700 mt-1">
                {metrics?.verifiedMeals ?? '—'}
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-600">
                Drafts
              </span>
              <div className="text-2xl font-black text-stone-700 mt-1">
                {metrics?.draftListings ?? '—'}
              </div>
            </div>

            <div className="bg-rose-50/70 p-4 rounded-2xl border border-rose-200 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
                Flagged
              </span>
              <div className="text-2xl font-black text-rose-700 mt-1">
                {metrics?.flaggedListings ?? '—'}
              </div>
            </div>

            <div className="bg-amber-50/70 p-4 rounded-2xl border border-amber-200 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                Archived
              </span>
              <div className="text-2xl font-black text-amber-700 mt-1">
                {metrics?.archivedListings ?? '—'}
              </div>
            </div>

            <div className="bg-rose-50/90 p-4 rounded-2xl border border-rose-200 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-800">
                Pending Reports
              </span>
              <div className="text-2xl font-black text-rose-800 mt-1">
                {metrics?.pendingReports ?? '—'}
              </div>
            </div>

            <div className="bg-teal-50/70 p-4 rounded-2xl border border-teal-200 shadow-2xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-teal-800">
                Total Choices
              </span>
              <div className="text-2xl font-black text-teal-700 mt-1">
                {metrics?.totalMealChoices ?? '—'}
              </div>
            </div>
          </div>

          {/* Charts */}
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
                    <BarChart
                      data={chartData.dietaryDistribution}
                      margin={{ top: 22, right: 8, left: 8, bottom: 5 }}
                    >
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11, fill: '#57534e' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis hide allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                        {chartData.dietaryDistribution.map((_, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={DIETARY_CHART_COLORS[index % DIETARY_CHART_COLORS.length]}
                          />
                        ))}
                        <LabelList
                          dataKey="count"
                          position="top"
                          style={{ fill: '#1c1917', fontSize: 11, fontWeight: 700 }}
                        />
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

            {/* Chart 2: Top Chosen Meals */}
            <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-2xs space-y-4">
              <div>
                <h3 className="font-bold text-sm text-stone-900">
                  Top Student Meal Choices (&quot;I Chose This&quot; Intent)
                </h3>
                <p className="text-xs text-stone-500">
                  Total student taps recorded per verified meal
                </p>
              </div>
              <div className="h-64 w-full">
                {chartData?.topChosenMeals && chartData.topChosenMeals.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData.topChosenMeals}
                      layout="vertical"
                      margin={{ top: 8, right: 36, left: 8, bottom: 8 }}
                    >
                      <XAxis type="number" hide allowDecimals={false} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={165}
                        tick={{ fontSize: 11, fill: '#44403c' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip />
                      <Bar
                        dataKey="choiceCount"
                        fill="#0284c7"
                        radius={[0, 6, 6, 0]}
                        barSize={20}
                      >
                        <LabelList
                          dataKey="choiceCount"
                          position="right"
                          style={{ fill: '#1c1917', fontSize: 11, fontWeight: 700 }}
                        />
                      </Bar>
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

          {/* Campus Menu Data Controls */}
          <div className="bg-white rounded-2xl p-4 border border-stone-200 flex flex-wrap items-center justify-between gap-3">
            <div className="text-base font-medium text-stone-700">
              SSU Bulan Campus Directory Records
            </div>
            <button
              type="button"
              onClick={openSeedResetDialog}
              disabled={loading}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-stone-300 bg-white text-sm font-bold text-stone-800 hover:bg-stone-50 transition shadow-2xs"
            >
              Restore Default Campus Menu
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: MEAL LISTINGS */}
      {activeTab === 'meals' && (
        <div className="space-y-4">
          {/* Status Filters */}
          <div className="flex flex-wrap items-center gap-2">
            {['ALL', 'VERIFIED', 'DRAFT', 'FLAGGED', 'ARCHIVED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setMealStatusFilter(st)}
                aria-pressed={mealStatusFilter === st}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold transition border ${
                  mealStatusFilter === st
                    ? 'bg-[#1A1B19] text-white border-[#1A1B19]'
                    : 'bg-white text-stone-800 border-stone-300 hover:bg-stone-50'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {/* Search Input with Visible Label */}
          <div>
            <label
              htmlFor="admin-meal-search"
              className="block text-sm font-bold text-stone-800 mb-1.5"
            >
              Filter Meal Listings
            </label>
            <input
              id="admin-meal-search"
              type="text"
              value={mealSearch}
              onChange={(e) => setMealSearch(e.target.value)}
              placeholder="Search meal name or campus stall..."
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-stone-300 bg-white text-base text-stone-900 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-[#047857]"
            />
          </div>

          {/* Add Listing Action */}
          <div>
            <button
              type="button"
              onClick={() => {
                setEditingMeal(null);
                setShowMealModal(true);
              }}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white font-bold text-sm transition shadow-2xs"
            >
              <span>+ Add Listing</span>
            </button>
          </div>

          {/* Meals Table */}
          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-stone-700">
                <thead className="bg-stone-50/70 border-b border-stone-200 uppercase font-bold tracking-wider text-stone-500 text-[10px]">
                  <tr>
                    <th className="p-4">Meal Name</th>
                    <th className="p-4">Stall / Vendor</th>
                    <th className="p-4">Price</th>
                    <th className="p-4">Dietary</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Verification</th>
                    <th className="p-4">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {meals.length > 0 ? (
                    meals.map((meal) => (
                      <tr key={meal.id} className="hover:bg-stone-50/60 transition">
                        <td className="p-4 font-bold text-stone-900">
                          <button
                            type="button"
                            onClick={() => onOpenMealDetail && onOpenMealDetail(meal)}
                            className="text-left hover:text-[#059669] transition"
                          >
                            {meal.name}
                          </button>
                        </td>
                        <td className="p-4 text-stone-700">
                          <div className="font-medium text-stone-800">{meal.vendorName}</div>
                          <div className="text-[10px] text-stone-400">
                            {meal.vendorLocation || 'Bulan Campus'}
                          </div>
                        </td>
                        <td className="p-4 font-bold text-stone-900 whitespace-nowrap">
                          ₱{meal.price.toFixed(2)}
                        </td>
                        <td className="p-4">
                          <div className="flex flex-wrap gap-1 max-w-[180px]">
                            {meal.dietaryRestrictions && meal.dietaryRestrictions.length > 0 ? (
                              meal.dietaryRestrictions.slice(0, 2).map((d) => (
                                <span
                                  key={d}
                                  className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200"
                                >
                                  {d}
                                </span>
                              ))
                            ) : (
                              <span className="text-stone-400">—</span>
                            )}
                          </div>
                        </td>
                        <td className="p-4 whitespace-nowrap">
                          {renderStatusBadge(meal.status)}
                        </td>
                        <td className="p-4 text-xs text-stone-500 whitespace-nowrap">
                          {meal.verifiedAt ? (
                            formatVerificationDate(meal.verifiedAt)
                          ) : (
                            <span className="text-stone-400">Not Verified</span>
                          )}
                        </td>
                        <td className="p-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMeal(meal);
                                setShowMealModal(true);
                              }}
                              className="min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-900 text-sm font-semibold transition"
                            >
                              Edit
                            </button>

                            {(meal.status === 'DRAFT' || meal.status === 'FLAGGED') && (
                              <button
                                type="button"
                                onClick={() => openVerifyDialog(meal)}
                                className="min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white text-sm font-bold transition"
                              >
                                Verify
                              </button>
                            )}

                            {meal.status === 'VERIFIED' && (
                              <button
                                type="button"
                                onClick={() => openFlagDialog(meal)}
                                className="min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-[#B91C1C] text-sm font-bold transition"
                              >
                                Flag
                              </button>
                            )}

                            {meal.status === 'ARCHIVED' && (
                              <button
                                type="button"
                                onClick={() => handleReopenMeal(meal)}
                                className="min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-900 text-sm font-semibold transition"
                              >
                                Reopen
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => openDeleteDialog(meal)}
                              className="min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-[#B91C1C] text-sm font-bold transition"
                            >
                              Delete
                            </button>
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
          <div className="flex flex-wrap items-center gap-2">
            {['ALL', 'PENDING', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setReportStatusFilter(st)}
                aria-pressed={reportStatusFilter === st}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold transition border ${
                  reportStatusFilter === st
                    ? 'bg-[#1A1B19] text-white border-[#1A1B19]'
                    : 'bg-white text-stone-800 border-stone-300 hover:bg-stone-50'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-stone-700">
                <thead className="bg-stone-50/70 border-b border-stone-200 uppercase font-bold tracking-wider text-stone-500 text-[10px]">
                  <tr>
                    <th className="p-4">Ref Code</th>
                    <th className="p-4">Meal / Vendor</th>
                    <th className="p-4">Category</th>
                    <th className="p-4">Report Description</th>
                    <th className="p-4">Date</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {reports.length > 0 ? (
                    reports.map((rpt) => (
                      <tr key={rpt.id} className="hover:bg-stone-50/60 transition">
                        <td className="p-4 font-mono font-bold text-stone-900 whitespace-nowrap">
                          {rpt.referenceCode}
                        </td>
                        <td className="p-4">
                          <div className="font-bold text-stone-900">{rpt.mealName}</div>
                        </td>
                        <td className="p-4 text-stone-700 whitespace-nowrap">
                          {rpt.category}
                        </td>
                        <td className="p-4 text-stone-600 max-w-xs">
                          {rpt.description}
                        </td>
                        <td className="p-4 text-stone-500 whitespace-nowrap">
                          {formatShortDate(rpt.submittedAt)}
                        </td>
                        <td className="p-4 whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-md text-[10px] font-bold border ${
                              rpt.status === 'PENDING'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : rpt.status === 'UNDER_REVIEW'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : rpt.status === 'RESOLVED'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-stone-100 text-stone-600 border-stone-200'
                            }`}
                          >
                            {rpt.status}
                          </span>
                        </td>
                        <td className="p-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setInspectingReport(rpt)}
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1A1B19] hover:bg-stone-800 text-white font-bold text-sm transition shadow-2xs"
                          >
                            Review &amp; Action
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
        </div>
      )}

      {/* TAB 4: AUDIT LOGS */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          <h3 className="font-bold text-base text-stone-900">
            Administrative Audit Log (Immutable Record)
          </h3>

          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-stone-700">
                <thead className="bg-stone-50/70 border-b border-stone-200 uppercase font-bold tracking-wider text-stone-500 text-[10px]">
                  <tr>
                    <th className="p-4">Timestamp</th>
                    <th className="p-4">Administrator</th>
                    <th className="p-4">Action</th>
                    <th className="p-4">Target Entity</th>
                    <th className="p-4">Change Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-xs">
                  {auditLogs.length > 0 ? (
                    auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-stone-50/60">
                        <td className="p-4 text-stone-500 whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="p-4 font-bold text-stone-900 whitespace-nowrap">
                          {log.adminEmail || adminEmail || 'adminverifier@sorsu.com'}
                        </td>
                        <td className="p-4 whitespace-nowrap">
                          <span className="px-2.5 py-1 rounded-md bg-stone-100 text-stone-900 font-mono font-bold text-xs">
                            {log.action}
                          </span>
                        </td>
                        <td className="p-4 text-stone-800 whitespace-nowrap">
                          {log.entityType} ({log.entityId})
                        </td>
                        <td className="p-4 text-stone-700 font-mono text-xs break-all max-w-md">
                          {log.changeDetails}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-xs text-stone-400">
                        No audit records logged yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {showMealModal && (
        <AdminMealFormModal
          meal={editingMeal}
          vendors={vendors}
          adminToken={adminToken}
          onClose={() => {
            setShowMealModal(false);
            setEditingMeal(null);
          }}
          onVendorCreated={() => {
            fetchVendors();
            fetchAuditLogs();
          }}
          onArchive={(meal) => openArchiveDialog(meal)}
          onSuccess={(saved) => {
            setShowMealModal(false);
            setEditingMeal(null);
            showBanner(`Meal "${saved.name}" saved successfully.`);
            fetchMeals();
            fetchVendors();
            fetchDashboard();
          }}
        />
      )}

      {/* Report Review Modal */}
      {inspectingReport && (
        <AdminReportModal
          report={inspectingReport}
          adminToken={adminToken}
          onClose={() => setInspectingReport(null)}
          onSuccess={(updated) => {
            setInspectingReport(null);
            showBanner(`Report ${updated.referenceCode} updated.`);
            fetchReports();
            fetchDashboard();
          }}
        />
      )}

      {/* In-App Confirmation & Audit Input Modal */}
      {actionDialog && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !loading && setActionDialog(null)}
        >
          <div
            className="relative bg-white rounded-3xl max-w-md w-full shadow-2xl border border-stone-200 p-6 space-y-4 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-stone-900">
                {actionDialog.title}
              </h3>
              <button
                type="button"
                onClick={() => !loading && setActionDialog(null)}
                aria-label="Close confirmation dialog"
                className="min-w-[44px] min-h-[44px] rounded-full border border-stone-300 text-stone-700 hover:text-stone-900 flex items-center justify-center transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-base text-stone-700 leading-relaxed">
              {actionDialog.description}
            </p>

            <form onSubmit={handleConfirmActionDialog} className="space-y-4">
              {actionDialog.inputLabel && (
                <div>
                  <label
                    htmlFor="admin-action-notes-input"
                    className="block text-sm font-bold text-stone-800 mb-1.5"
                  >
                    {actionDialog.inputLabel}
                  </label>
                  <textarea
                    id="admin-action-notes-input"
                    value={actionInput}
                    onChange={(e) => setActionInput(e.target.value)}
                    rows={3}
                    required={actionDialog.type === 'flag'}
                    className="w-full p-3 rounded-xl border border-stone-300 text-base text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#047857]"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setActionDialog(null)}
                  disabled={loading}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm font-bold text-stone-800 hover:bg-stone-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className={`min-h-[44px] px-5 py-2.5 rounded-xl text-white text-sm font-bold shadow-xs transition disabled:opacity-50 ${
                    actionDialog.confirmStyle === 'rose'
                      ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
                      : actionDialog.confirmStyle === 'amber'
                      ? 'bg-amber-700 hover:bg-amber-800'
                      : actionDialog.confirmStyle === 'dark'
                      ? 'bg-[#1A1B19] hover:bg-stone-800'
                      : 'bg-[#047857] hover:bg-[#065F46]'
                  }`}
                >
                  {loading ? 'Processing...' : actionDialog.confirmLabel}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

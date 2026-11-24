import React, { useState } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { parseJsonResponse } from '../utils/safeFetchJson.js';

export const AdminReportModal = ({
  report,
  adminToken,
  onClose,
  onSuccess,
}) => {
  const [status, setStatus] = useState(report.status);
  const [adminNotes, setAdminNotes] = useState(report.adminNotes || '');
  const [flagMeal, setFlagMeal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSave = async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/admin/reports/${report.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          status,
          adminNotes: adminNotes.trim(),
          flagMeal,
        }),
      });

      const { data } = await parseJsonResponse(res);
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to update report.');
      }

      onSuccess(data);
    } catch (err) {
      setError(err.message || 'Error occurred.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="relative bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-stone-200 overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-100 bg-white flex items-center justify-between gap-4">
          <h3 className="font-bold text-base sm:text-lg text-stone-900">
            Review Student Report
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full border border-stone-200 text-stone-400 hover:text-stone-700 hover:bg-stone-50 flex items-center justify-center transition"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Reference Code & Target Info */}
          <div className="flex items-center flex-wrap gap-2 text-xs text-stone-600">
            <span className="font-mono font-bold px-2.5 py-0.5 rounded-md bg-stone-100 text-stone-800 border border-stone-200">
              {report.referenceCode}
            </span>
            <span className="font-medium text-stone-700">
              {report.mealName} ({report.vendorName})
            </span>
          </div>

          {/* Student complaint details */}
          <div className="p-4 rounded-xl bg-stone-50 border border-stone-200/80 text-xs space-y-1.5">
            <div className="font-bold text-stone-900">
              Category: {report.category}
            </div>
            <p className="text-stone-700 leading-relaxed">
              &quot;{report.description}&quot;
            </p>
            {report.optionalContact && (
              <div className="text-[11px] text-stone-500 pt-1">
                Provided contact: <span className="font-semibold text-stone-700">{report.optionalContact}</span>
              </div>
            )}
          </div>

          {/* Status selector */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-700 mb-1.5">
              Report Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm font-medium text-stone-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="PENDING">PENDING</option>
              <option value="UNDER_REVIEW">UNDER_REVIEW</option>
              <option value="RESOLVED">RESOLVED</option>
              <option value="DISMISSED">DISMISSED</option>
            </select>
          </div>

          {/* Administrative investigation notes */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-700 mb-1.5">
              Administrative Resolution Notes
            </label>
            <textarea
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              rows={3}
              placeholder="e.g., Visited vendor at 10 AM. Verified ingredients..."
              className="w-full p-3.5 rounded-xl border border-stone-300 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Quick Flag Option */}
          <label className="flex items-start gap-2.5 p-3.5 rounded-xl border border-amber-200 bg-amber-50/70 text-xs text-amber-950 cursor-pointer">
            <input
              type="checkbox"
              checked={flagMeal}
              onChange={(e) => setFlagMeal(e.target.checked)}
              className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
            />
            <div>
              <span className="font-bold text-amber-900 block">
                Immediately flag this meal listing
              </span>
              <p className="text-[11px] text-amber-800 leading-normal mt-0.5">
                Automatically sets status to FLAGGED, taking it offline from the public directory while under investigation.
              </p>
            </div>
          </label>

          {/* Footer buttons */}
          <div className="pt-1 flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={loading}
              className="px-5 py-2 rounded-xl bg-[#1A1B19] hover:bg-stone-800 text-white text-xs font-bold shadow-xs transition disabled:opacity-50"
            >
              {loading ? 'Updating...' : 'Update Report'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

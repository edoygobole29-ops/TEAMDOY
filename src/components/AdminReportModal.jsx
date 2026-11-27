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
        <div className="px-6 py-4 border-b border-stone-200 bg-white flex items-center justify-between gap-4">
          <h3 className="font-extrabold text-lg text-stone-900">
            Review Student Report
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-full border border-stone-300 text-stone-700 hover:text-stone-900 hover:bg-stone-100 flex items-center justify-center transition"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-sm font-medium text-[#991B1B] flex items-start gap-2.5"
            >
              <AlertCircle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Reference Code & Target Info */}
          <div className="flex items-center flex-wrap gap-2 text-sm text-stone-700">
            <span className="font-mono font-bold px-2.5 py-1 rounded-md bg-stone-100 text-stone-900 border border-stone-300">
              {report.referenceCode}
            </span>
            <span className="font-semibold text-stone-800">
              {report.mealName} ({report.vendorName})
            </span>
          </div>

          {/* Student complaint details */}
          <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5">
            <div className="text-sm font-bold text-stone-900">
              Category: {report.category}
            </div>
            <p className="text-base text-stone-800 leading-relaxed">
              &quot;{report.description}&quot;
            </p>
            {report.optionalContact && (
              <div className="text-xs text-stone-600 pt-1">
                Contact provided (private)
              </div>
            )}
          </div>

          {/* Status selector */}
          <div>
            <label
              htmlFor="admin-report-status"
              className="block text-sm font-bold text-stone-800 mb-1.5"
            >
              Report Status
            </label>
            <select
              id="admin-report-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-stone-300 text-base font-medium text-stone-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#047857]"
            >
              <option value="PENDING">PENDING</option>
              <option value="UNDER_REVIEW">UNDER_REVIEW</option>
              <option value="RESOLVED">RESOLVED</option>
              <option value="DISMISSED">DISMISSED</option>
            </select>
          </div>

          {/* Administrative investigation notes */}
          <div>
            <label
              htmlFor="admin-report-notes"
              className="block text-sm font-bold text-stone-800 mb-1.5"
            >
              Administrative Resolution Notes
            </label>
            <textarea
              id="admin-report-notes"
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              rows={3}
              placeholder="e.g., Visited vendor at 10 AM. Verified ingredients..."
              className="w-full p-3.5 rounded-xl border border-stone-300 text-base text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#047857]"
            />
          </div>

          {/* Quick Flag Option */}
          <label className="min-h-[44px] flex items-start gap-3 p-3.5 rounded-xl border border-amber-300 bg-amber-50 text-sm text-[#78350F] cursor-pointer">
            <input
              type="checkbox"
              checked={flagMeal}
              onChange={(e) => setFlagMeal(e.target.checked)}
              className="mt-1 w-5 h-5 rounded text-amber-700 focus:ring-amber-600"
            />
            <div>
              <span className="font-bold text-[#78350F] block text-base">
                Immediately flag this meal listing
              </span>
              <p className="text-sm text-[#78350F] leading-normal mt-0.5">
                Automatically sets status to FLAGGED, taking it offline from the public directory while under investigation.
              </p>
            </div>
          </label>

          {/* Footer buttons */}
          <div className="pt-1 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm font-bold text-stone-800 hover:bg-stone-50 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={loading}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#1A1B19] hover:bg-stone-800 text-white text-sm font-bold shadow-xs transition disabled:opacity-50"
            >
              {loading ? 'Updating...' : 'Update Report'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

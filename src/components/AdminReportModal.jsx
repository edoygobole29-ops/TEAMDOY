import React, { useState } from 'react';
import { X, CheckCircle, Flag, AlertCircle } from 'lucide-react';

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

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update report.');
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
        <div className="p-5 border-b border-stone-200 bg-stone-50 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-stone-200 text-stone-800">
                {report.referenceCode}
              </span>
              <h3 className="font-bold text-base text-stone-900">Review Student Report</h3>
            </div>
            <p className="text-xs text-stone-500 mt-0.5">
              Target: {report.mealName} ({report.vendorName})
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-200 transition"
          >
            <X className="w-5 h-5" />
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

          {/* Student complaint details */}
          <div className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200 text-xs space-y-2">
            <div className="flex justify-between items-center text-stone-500">
              <span className="font-bold text-stone-700">Category: {report.category}</span>
              <span>{new Date(report.submittedAt).toLocaleString()}</span>
            </div>
            <p className="text-stone-800 leading-relaxed font-medium bg-white p-2.5 rounded-xl border border-stone-200/80">
              "{report.description}"
            </p>
            {report.optionalContact && (
              <div className="text-[11px] text-stone-500">
                Provided contact: <span className="font-semibold text-stone-700">{report.optionalContact}</span>
              </div>
            )}
          </div>

          {/* Status selector */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
              Report Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs font-medium text-stone-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="PENDING">PENDING - Awaiting verifier audit</option>
              <option value="UNDER_REVIEW">UNDER_REVIEW - Currently investigating with vendor</option>
              <option value="RESOLVED">RESOLVED - Corrected or confirmed resolved</option>
              <option value="DISMISSED">DISMISSED - Invalid or duplicate report</option>
            </select>
          </div>

          {/* Administrative investigation notes */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
              Administrative Resolution Notes
            </label>
            <textarea
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              rows={3}
              placeholder="e.g. Visited vendor at 10 AM. Verified ingredients and updated price to ₱35..."
              className="w-full p-3 rounded-xl border border-stone-300 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Quick Flag Option for immediate hazard mitigation */}
          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-200 bg-amber-50/70 text-xs text-amber-950 cursor-pointer">
            <input
              type="checkbox"
              checked={flagMeal}
              onChange={(e) => setFlagMeal(e.target.checked)}
              className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
            />
            <div>
              <span className="font-bold flex items-center gap-1 text-amber-900">
                <Flag className="w-3.5 h-3.5 text-amber-700" />
                Immediately flag this meal listing
              </span>
              <p className="text-[11px] text-amber-800 leading-normal mt-0.5">
                Automatically sets the meal status to FLAGGED, taking it offline from the public directory while the issue is being investigated.
              </p>
            </div>
          </label>

          {/* Footer buttons */}
          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition disabled:opacity-50"
            >
              <CheckCircle className="w-3.5 h-3.5" />
              <span>{loading ? 'Saving...' : 'Update & Save'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

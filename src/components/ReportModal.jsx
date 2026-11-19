import React, { useState } from 'react';
import { X, AlertCircle, CheckCircle, Send, ShieldAlert } from 'lucide-react';

const REPORT_CATEGORIES = [
  'Incorrect ingredients',
  'Missing allergen information',
  'Incorrect dietary classification',
  'Incorrect price',
  'Outdated meal information',
  'Other',
];

export const ReportModal = ({ meal, onClose }) => {
  if (!meal) return null;

  const [category, setCategory] = useState('Incorrect ingredients');
  const [description, setDescription] = useState('');
  const [optionalContact, setOptionalContact] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [successReference, setSuccessReference] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!description.trim() || description.trim().length < 8) {
      setError('Please provide at least 8 characters explaining the inaccuracy.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/meals/${meal.id}/reports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          description: description.trim(),
          optionalContact: optionalContact.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit report');
      }

      setSuccessReference(data.referenceCode);
    } catch (err) {
      setError(err.message || 'An unexpected error occurred.');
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
        <div className="p-5 border-b border-stone-100 flex items-center justify-between bg-stone-50/70">
          <div className="flex items-center gap-2 text-rose-700">
            <ShieldAlert className="w-5 h-5 text-rose-600" />
            <h3 className="font-bold text-base text-stone-900">
              Report Inaccurate Information
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 transition"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body or Success State */}
        {successReference ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle className="w-6 h-6" />
            </div>
            <h4 className="text-lg font-bold text-stone-900">
              Report Submitted Successfully
            </h4>
            <p className="text-xs text-stone-600 leading-relaxed max-w-sm mx-auto">
              Thank you for keeping SorsU Bulan Campus meals accurate and safe. Our student verification team will inspect this listing with the food stall vendor.
            </p>
            <div className="p-3 bg-stone-100 rounded-xl border border-stone-200 inline-block text-xs">
              <span className="text-stone-500 font-medium">Report Reference: </span>
              <strong className="font-mono text-emerald-700 font-bold tracking-wider">
                {successReference}
              </strong>
            </div>
            <div className="pt-2">
              <button
                onClick={onClose}
                className="w-full py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-semibold text-sm transition"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {/* Target Meal Summary */}
            <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs">
              <span className="text-stone-500">Meal Listing:</span>
              <div className="font-bold text-stone-900 text-sm">{meal.name}</div>
              <div className="text-stone-600">{meal.vendorName} • {meal.vendorLocation}</div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Category Dropdown */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
                Report Category <span className="text-rose-500">*</span>
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {REPORT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Problem Description */}
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-stone-700">
                  Description of the Issue <span className="text-rose-500">*</span>
                </label>
                <span className="text-[11px] text-stone-400">
                  {description.length}/1000
                </span>
              </div>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                maxLength={1000}
                placeholder="e.g., The vendor added unlisted oyster sauce or changed the price from ₱35 to ₱40 today..."
                className="w-full p-3 rounded-xl border border-stone-300 text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder-stone-400"
                required
              />
            </div>

            {/* Optional Contact */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
                Optional Contact Info
              </label>
              <input
                type="text"
                value={optionalContact}
                onChange={(e) => setOptionalContact(e.target.value)}
                maxLength={100}
                placeholder="Student email or mobile (only if follow-up is needed)"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder-stone-400"
              />
              <p className="text-[11px] text-stone-400 mt-1">
                Contact details are private and never shown publicly.
              </p>
            </div>

            {/* Action buttons */}
            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-medium text-stone-700 hover:bg-stone-50 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs transition disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{loading ? 'Submitting...' : 'Submit Report'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

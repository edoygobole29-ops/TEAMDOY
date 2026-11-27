import React, { useState } from 'react';
import { X, AlertCircle, CheckCircle } from 'lucide-react';
import { parseJsonResponse } from '../utils/safeFetchJson.js';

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
    const len = description.trim().length;
    if (len < 8) {
      setError(
        `Description is too short (${len}/8 characters minimum). Enter at least 8 characters explaining what is inaccurate so verifiers can inspect the stall.`
      );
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

      const { data } = await parseJsonResponse(res);
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to submit report. Please review your entries and try again.');
      }

      setSuccessReference(data?.referenceCode);
    } catch (err) {
      setError(err.message || 'An unexpected error occurred. Please check your connection and try again.');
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
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-white">
          <h3 className="font-extrabold text-lg text-stone-900">
            Report Inaccurate Information
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-full border border-stone-300 text-stone-700 hover:text-stone-900 hover:bg-stone-100 flex items-center justify-center transition"
            aria-label="Close report form"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body or Success State */}
        {successReference ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-[#047857] flex items-center justify-center mx-auto">
              <CheckCircle className="w-6 h-6" />
            </div>
            <h4 className="text-xl font-bold text-stone-900">
              Report Submitted Successfully
            </h4>
            <p className="text-base text-stone-700 leading-relaxed max-w-sm mx-auto">
              Thank you for keeping SorsU Bulan Campus meals accurate and safe. Our student verification team will inspect this listing with the food stall vendor.
            </p>
            <div className="p-3.5 bg-stone-100 rounded-xl border border-stone-300 inline-block text-sm">
              <span className="text-stone-700 font-semibold">Report Reference: </span>
              <strong className="font-mono text-[#065F46] font-bold tracking-wider">
                {successReference}
              </strong>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-base transition"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
            {/* Target Meal Summary */}
            <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-0.5">
              <div className="text-xs font-bold text-stone-600">Meal Listing:</div>
              <div className="font-bold text-stone-900 text-base">{meal.name}</div>
              <div className="text-sm text-stone-700">
                {meal.vendorName} · {meal.vendorLocation}
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-sm font-medium text-[#991B1B] flex items-start gap-2.5"
              >
                <AlertCircle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Category Dropdown */}
            <div>
              <label
                htmlFor="report-category"
                className="block text-sm font-bold text-stone-800 mb-1.5"
              >
                Report Category <span className="text-[#B91C1C]">*</span>
              </label>
              <select
                id="report-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-base text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#047857]"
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
                <label
                  htmlFor="report-description"
                  className="text-sm font-bold text-stone-800"
                >
                  Description of the Issue <span className="text-[#B91C1C]">*</span>
                </label>
                <span className="text-xs font-medium text-stone-600 tabular-nums">
                  {description.length}/1000
                </span>
              </div>
              <textarea
                id="report-description"
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (error) setError(null);
                }}
                rows={4}
                maxLength={1000}
                placeholder="e.g., The vendor added unlisted oyster sauce or changed the price from ₱35 to ₱40 today..."
                className={`w-full p-3.5 rounded-xl border text-base text-stone-900 focus:outline-none focus:ring-2 placeholder-stone-500 ${
                  error
                    ? 'border-[#B91C1C] focus:ring-[#B91C1C]'
                    : 'border-stone-300 focus:ring-[#047857]'
                }`}
                required
              />
            </div>

            {/* Optional Contact */}
            <div>
              <label
                htmlFor="report-contact"
                className="block text-sm font-bold text-stone-800 mb-1.5"
              >
                Optional Contact Info
              </label>
              <input
                id="report-contact"
                type="text"
                value={optionalContact}
                onChange={(e) => setOptionalContact(e.target.value)}
                maxLength={100}
                placeholder="Student email or mobile (optional)"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-stone-300 text-base text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#047857] placeholder-stone-500"
              />
              <p className="text-xs text-stone-600 mt-1.5">
                Contact details are private and never shown publicly.
              </p>
            </div>

            {/* Action buttons */}
            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm font-bold text-stone-800 hover:bg-stone-50 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold shadow-xs transition disabled:opacity-50"
              >
                {loading ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

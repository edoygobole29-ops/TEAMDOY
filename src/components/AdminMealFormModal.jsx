import React, { useState, useEffect } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { parseJsonResponse } from '../utils/safeFetchJson.js';

const AVAILABLE_DIETARY = [
  'Halal',
  'Vegan',
  'Vegetarian',
  'Gluten-Free',
  'Lactose-Free',
  'Nut-Free',
];

const AVAILABLE_ALLERGENS = [
  'Peanuts',
  'Tree Nuts',
  'Dairy / Milk',
  'Eggs',
  'Wheat / Gluten',
  'Soy',
  'Fish',
  'Shellfish',
];

export const AdminMealFormModal = ({
  meal,
  vendors,
  adminToken,
  onClose,
  onSuccess,
  onArchive,
  onVendorCreated,
}) => {
  const isEdit = !!meal;

  const [name, setName] = useState(meal?.name || '');
  const [description, setDescription] = useState(meal?.description || '');
  const [price, setPrice] = useState(meal ? String(meal.price) : '');
  const [vendorId, setVendorId] = useState(meal?.vendorId || (vendors[0]?.id || ''));
  const [imageUrl, setImageUrl] = useState(meal?.imageUrl || '');
  const [safetyNotes] = useState(meal?.safetyNotes || '');
  const [verificationNotes, setVerificationNotes] = useState(
    meal?.verificationNotes || ''
  );
  const [showOptionalMedia, setShowOptionalMedia] = useState(false);

  // Ingredients tagger
  const [ingredients, setIngredients] = useState(
    meal?.ingredients && meal.ingredients.length > 0 ? meal.ingredients : []
  );
  const [newIngredient, setNewIngredient] = useState('');

  // Selected Allergens
  const [selectedAllergens, setSelectedAllergens] = useState(
    meal?.allergens || []
  );

  // Selected Dietary
  const [selectedDietary, setSelectedDietary] = useState(
    meal?.dietaryRestrictions || []
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Inline new campus stall creation
  const [showNewStallForm, setShowNewStallForm] = useState(false);
  const [newStallName, setNewStallName] = useState('');
  const [newStallLocation, setNewStallLocation] = useState('');
  const [creatingStall, setCreatingStall] = useState(false);

  useEffect(() => {
    if (!vendorId && vendors.length > 0) {
      setVendorId(vendors[0].id);
    }
  }, [vendors, vendorId]);

  const handleAddIngredient = (rawValue = newIngredient) => {
    const trimmed = rawValue.trim();
    if (!trimmed) return;
    if (!ingredients.includes(trimmed)) {
      setIngredients([...ingredients, trimmed]);
    }
    setNewIngredient('');
  };

  const handleRemoveIngredient = (idx) => {
    setIngredients(ingredients.filter((_, i) => i !== idx));
  };

  const toggleAllergen = (alg) => {
    if (selectedAllergens.includes(alg)) {
      setSelectedAllergens(selectedAllergens.filter((a) => a !== alg));
    } else {
      setSelectedAllergens([...selectedAllergens, alg]);
    }
  };

  const toggleDietary = (diet) => {
    if (selectedDietary.includes(diet)) {
      setSelectedDietary(selectedDietary.filter((d) => d !== diet));
    } else {
      setSelectedDietary([...selectedDietary, diet]);
    }
  };

  const createNewStall = async () => {
    const trimmedName = newStallName.trim();
    if (!trimmedName) {
      setError('Please enter a name for the new campus stall.');
      return null;
    }

    setCreatingStall(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/vendors', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          name: trimmedName,
          location: newStallLocation.trim() || 'SSU Bulan Campus',
        }),
      });
      const { data } = await parseJsonResponse(res);
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to add new campus stall.');
      }
      if (onVendorCreated) {
        onVendorCreated(data);
      }
      setVendorId(data.id);
      setNewStallName('');
      setNewStallLocation('');
      setShowNewStallForm(false);
      return data;
    } catch (err) {
      setError(err.message || 'Could not create new campus stall.');
      return null;
    } finally {
      setCreatingStall(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Meal name is required.');
      return;
    }

    const priceNum = parseFloat(price);
    if (isNaN(priceNum) || priceNum < 0) {
      setError('Price must be a non-negative number.');
      return;
    }

    let resolvedVendorId = vendorId;
    if (showNewStallForm && newStallName.trim()) {
      const createdStall = await createNewStall();
      if (!createdStall) return;
      resolvedVendorId = createdStall.id;
    }

    if (!resolvedVendorId) {
      setError('Please select a campus stall/vendor.');
      return;
    }

    // Include unsubmitted text typed into ingredient field if non-empty
    let finalIngredients = [...ingredients];
    if (newIngredient.trim() && !finalIngredients.includes(newIngredient.trim())) {
      finalIngredients.push(newIngredient.trim());
    }

    if (finalIngredients.length === 0) {
      setError('At least one verified ingredient is required.');
      return;
    }

    setLoading(true);

    try {
      const url = isEdit ? `/api/admin/meals/${meal.id}` : '/api/admin/meals';
      const method = isEdit ? 'PATCH' : 'POST';

      const payload = {
        name: name.trim(),
        description: description.trim(),
        price: priceNum,
        vendorId: resolvedVendorId,
        imageUrl: imageUrl.trim() || undefined,
        safetyNotes: safetyNotes.trim() || undefined,
        verificationNotes: verificationNotes.trim() || undefined,
        ingredients: finalIngredients,
        allergens: selectedAllergens,
        dietary: selectedDietary,
      };

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(payload),
      });

      const { data } = await parseJsonResponse(res);
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to save meal listing.');
      }

      onSuccess(data);
    } catch (err) {
      setError(err.message || 'Error occurred while saving listing.');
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
        className="relative bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-stone-200 overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-100 bg-white flex items-center justify-between shrink-0">
          <h3 className="font-bold text-base sm:text-lg text-stone-900">
            {isEdit ? 'Edit Campus Meal Listing' : 'Add New Campus Meal Listing'}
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

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Meal Name */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-700 mb-1.5">
              Meal Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Ginisang Monggo with Malunggay"
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>

          {/* Campus Stall / Vendor & Price */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-700">
                  Campus Stall / Vendor <span className="text-rose-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setShowNewStallForm((v) => !v);
                    setError(null);
                  }}
                  className="text-[11px] font-bold text-[#059669] hover:text-[#047857] transition"
                >
                  {showNewStallForm ? 'Cancel New Stall' : '+ Add New Campus Stall'}
                </button>
              </div>
              <select
                value={vendorId}
                onChange={(e) => setVendorId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                required={!showNewStallForm}
              >
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-700 mb-1.5">
                Price (PHP) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="35"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                required
              />
            </div>
          </div>

          {showNewStallForm && (
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-900">
                Input New Campus Stall / Vendor
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={newStallName}
                  onChange={(e) => setNewStallName(e.target.value)}
                  placeholder="Stall name (e.g., Biglang Liko)"
                  className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <input
                  type="text"
                  value={newStallLocation}
                  onChange={(e) => setNewStallLocation(e.target.value)}
                  placeholder="Campus location (optional)"
                  className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={createNewStall}
                  disabled={creatingStall}
                  className="px-3.5 py-1.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold transition disabled:opacity-50"
                >
                  {creatingStall ? 'Adding...' : 'Add & Select Stall'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowNewStallForm(false);
                    setNewStallName('');
                    setNewStallLocation('');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Verified Ingredients */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-700 mb-1.5">
              Verified Ingredients <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={newIngredient}
              onChange={(e) => setNewIngredient(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddIngredient();
                }
              }}
              placeholder="Add ingredient, press Enter"
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            {ingredients.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {ingredients.map((ing, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-stone-100 border border-stone-200 text-xs font-medium text-stone-800"
                  >
                    <span>{ing}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveIngredient(idx)}
                      className="text-stone-400 hover:text-rose-600 transition leading-none"
                      aria-label={`Remove ${ing}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Dietary Classifications (Pill Toggles) */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-700 mb-2">
              Dietary Classifications
            </label>
            <div className="flex flex-wrap gap-2">
              {AVAILABLE_DIETARY.map((diet) => {
                const selected = selectedDietary.includes(diet);
                return (
                  <button
                    key={diet}
                    type="button"
                    onClick={() => toggleDietary(diet)}
                    className={`px-3.5 py-1.5 rounded-lg border text-xs font-semibold transition ${
                      selected
                        ? 'bg-[#059669] border-[#059669] text-white'
                        : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    {diet}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Declared Allergens (8 Checkboxes) */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-700 mb-2">
              Declared Allergens (8 Checkboxes)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {AVAILABLE_ALLERGENS.map((alg) => {
                const checked = selectedAllergens.includes(alg);
                return (
                  <label
                    key={alg}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs cursor-pointer transition ${
                      checked
                        ? 'bg-amber-100/80 border-amber-400 text-amber-950 font-semibold'
                        : 'bg-amber-50/40 border-amber-300/80 text-amber-900 hover:bg-amber-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAllergen(alg)}
                      className="rounded text-amber-600 focus:ring-amber-500"
                    />
                    <span className="truncate">{alg}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Verification & Safety Notes */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-700 mb-1.5">
              Verification &amp; Safety Notes
            </label>
            <textarea
              value={verificationNotes}
              onChange={(e) => setVerificationNotes(e.target.value)}
              rows={3}
              placeholder="e.g., Vendor recipe reviewed in-person at School Canteen / Biglang Liko. Prepared in separate vegetable pot."
              className="w-full p-3.5 rounded-xl border border-stone-300 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Optional Description & Photo URL disclosure */}
          <div>
            <button
              type="button"
              onClick={() => setShowOptionalMedia((v) => !v)}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline"
            >
              {showOptionalMedia ? 'Hide meal description & photo path' : 'Edit meal description & photo path (optional)'}
            </button>
            {showOptionalMedia && (
              <div className="mt-2.5 space-y-3 p-3.5 rounded-xl bg-stone-50 border border-stone-200">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-600 mb-1">
                    Description
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={2}
                    placeholder="Describe preparation, main flavors, and serving size..."
                    className="w-full p-2.5 rounded-xl border border-stone-300 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-600 mb-1">
                    Photo Path / URL
                  </label>
                  <input
                    type="text"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="/assets/aistudio/... or https://..."
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
            )}
          </div>

          <p className="text-xs text-stone-500">
            Note: New listings start strictly in DRAFT state until verified.
          </p>

          {/* Footer Actions */}
          <div className="pt-2 flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold shadow-xs transition disabled:opacity-50"
            >
              {loading ? 'Saving...' : isEdit ? 'Save Changes' : 'Save Draft Meal'}
            </button>

            {isEdit && onArchive && meal.status !== 'ARCHIVED' && (
              <button
                type="button"
                onClick={() => onArchive(meal)}
                className="ml-auto px-3.5 py-2 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold transition"
              >
                Archive Listing
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

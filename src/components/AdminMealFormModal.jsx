import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, AlertCircle, Save } from 'lucide-react';

const AVAILABLE_DIETARY = [
  'Vegan',
  'Vegetarian',
  'Gluten-Free',
  'Lactose-Free',
  'Halal',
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
}) => {
  const isEdit = !!meal;

  const [name, setName] = useState(meal?.name || '');
  const [description, setDescription] = useState(meal?.description || '');
  const [price, setPrice] = useState(meal ? String(meal.price) : '35.00');
  const [vendorId, setVendorId] = useState(meal?.vendorId || (vendors[0]?.id || ''));
  const [imageUrl, setImageUrl] = useState(meal?.imageUrl || '');
  const [safetyNotes, setSafetyNotes] = useState(meal?.safetyNotes || '');
  const [verificationNotes, setVerificationNotes] = useState(meal?.verificationNotes || '');

  // Ingredients tagger
  const [ingredients, setIngredients] = useState(
    meal?.ingredients && meal.ingredients.length > 0
      ? meal.ingredients
      : ['Dinorado rice', 'Ginger']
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

  useEffect(() => {
    if (!vendorId && vendors.length > 0) {
      setVendorId(vendors[0].id);
    }
  }, [vendors, vendorId]);

  const handleAddIngredient = () => {
    if (!newIngredient.trim()) return;
    if (!ingredients.includes(newIngredient.trim())) {
      setIngredients([...ingredients, newIngredient.trim()]);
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

    if (!vendorId) {
      setError('Please select a campus stall/vendor.');
      return;
    }

    if (ingredients.length === 0) {
      setError('At least one ingredient is required.');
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
        vendorId,
        imageUrl: imageUrl.trim() || undefined,
        safetyNotes: safetyNotes.trim() || undefined,
        verificationNotes: verificationNotes.trim() || undefined,
        ingredients,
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

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save meal listing.');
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
        <div className="p-5 border-b border-stone-200 bg-stone-50 flex items-center justify-between shrink-0">
          <div>
            <h3 className="font-bold text-base text-stone-900">
              {isEdit ? 'Edit Meal Listing' : 'Create New Meal Listing (DRAFT)'}
            </h3>
            <p className="text-xs text-stone-500">
              {isEdit
                ? 'Update ingredients, allergens, or verification notes'
                : 'New listings are created in DRAFT state and require explicit review to be VERIFIED.'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-200 transition"
          >
            <X className="w-5 h-5" />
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

          {/* Meal Name & Price */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
                Meal Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Ginisang Monggo with Malunggay"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
                Price in PHP (₱) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2 text-xs font-bold text-stone-500">
                  ₱
                </span>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full pl-7 pr-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
                  required
                />
              </div>
            </div>
          </div>

          {/* Vendor Selection */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
              Food Stall / Vendor <span className="text-rose-500">*</span>
            </label>
            <select
              value={vendorId}
              onChange={(e) => setVendorId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            >
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.location})
                </option>
              ))}
            </select>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Describe preparation, main flavors, and serving size..."
              className="w-full p-3 rounded-xl border border-stone-300 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Image URL */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
              Photo URL (Optional)
            </label>
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://images.unsplash.com/photo-..."
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Ingredients Breakdown */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
              Ingredients List ({ingredients.length} declared) <span className="text-rose-500">*</span>
            </label>
            <div className="flex gap-2 mb-2">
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
                placeholder="Add ingredient (e.g. malunggay, coconut milk, garlic)"
                className="flex-1 px-3 py-1.5 rounded-xl border border-stone-300 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="button"
                onClick={handleAddIngredient}
                className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold flex items-center gap-1 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1.5 border border-stone-200 rounded-xl bg-stone-50">
              {ingredients.map((ing, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-stone-300 text-xs text-stone-800 shadow-2xs"
                >
                  <span>{ing}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveIngredient(idx)}
                    className="text-stone-400 hover:text-rose-600 transition"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* Dietary Restrictions checkboxes */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
              Verified Dietary Classifications
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {AVAILABLE_DIETARY.map((diet) => {
                const checked = selectedDietary.includes(diet);
                return (
                  <label
                    key={diet}
                    className={`flex items-center gap-2 p-2 rounded-xl border text-xs cursor-pointer transition ${
                      checked
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-medium'
                        : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDietary(diet)}
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>{diet}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Declared Allergens */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
              Declared Allergens Present
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {AVAILABLE_ALLERGENS.map((alg) => {
                const checked = selectedAllergens.includes(alg);
                return (
                  <label
                    key={alg}
                    className={`flex items-center gap-2 p-2 rounded-xl border text-xs cursor-pointer transition ${
                      checked
                        ? 'bg-amber-50 border-amber-300 text-amber-900 font-medium'
                        : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAllergen(alg)}
                      className="rounded text-amber-600 focus:ring-amber-500"
                    />
                    <span>{alg}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Verification Notes */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
              Verification Notes (Vendor Audit Record)
            </label>
            <input
              type="text"
              value={verificationNotes}
              onChange={(e) => setVerificationNotes(e.target.value)}
              placeholder="e.g. In-person recipe checked with Aling Nena; vegetable pot isolated"
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Safety Notes */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
              Safety / Cross-Contact Guidance
            </label>
            <input
              type="text"
              value={safetyNotes}
              onChange={(e) => setSafetyNotes(e.target.value)}
              placeholder="e.g. Cooked on shared griddle; strictly allergen-free oil used"
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-stone-200 flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{loading ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Listing (DRAFT)'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

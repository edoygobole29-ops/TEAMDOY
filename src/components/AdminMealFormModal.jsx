import React, { useState, useEffect, useRef } from 'react';
import { X, AlertCircle, Upload, Image as ImageIcon, Trash2, Loader2 } from 'lucide-react';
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
  const [safetyNotes, setSafetyNotes] = useState(meal?.safetyNotes || '');
  const [verificationNotes, setVerificationNotes] = useState(
    meal?.verificationNotes || ''
  );
  const [showOptionalMedia, setShowOptionalMedia] = useState(Boolean(meal?.imageUrl));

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
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [previewError, setPreviewError] = useState(false);
  const fileInputRef = useRef(null);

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

  useEffect(() => {
    setPreviewError(false);
  }, [imageUrl]);

  const prepareImageForUpload = async (file) => {
    if (file.type === 'image/gif' || file.size <= 900 * 1024) {
      return { blob: file, contentType: file.type || 'application/octet-stream' };
    }

    try {
      const bitmapUrl = URL.createObjectURL(file);
      const img = await new Promise((resolve, reject) => {
        const imageEl = new window.Image();
        imageEl.onload = () => resolve(imageEl);
        imageEl.onerror = () => reject(new Error('Could not decode image file.'));
        imageEl.src = bitmapUrl;
      });
      URL.revokeObjectURL(bitmapUrl);

      const maxEdge = 1400;
      const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
      const targetWidth = Math.max(1, Math.round(img.width * scale));
      const targetHeight = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return { blob: file, contentType: file.type || 'application/octet-stream' };
      }

      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const compressedBlob = await new Promise((resolve) =>
        canvas.toBlob((b) => resolve(b), outputType, 0.86)
      );

      if (compressedBlob && compressedBlob.size > 0 && compressedBlob.size < file.size) {
        return { blob: compressedBlob, contentType: outputType };
      }
      return { blob: file, contentType: file.type || 'application/octet-stream' };
    } catch (_err) {
      return { blob: file, contentType: file.type || 'application/octet-stream' };
    }
  };

  const handlePhotoFileSelected = async (file) => {
    if (!file) return;
    setError(null);

    const allowedTypes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']);
    const hasValidExt = /\.(jpe?g|png|webp|gif)$/i.test(file.name || '');
    if ((file.type && !allowedTypes.has(file.type.toLowerCase())) || (!file.type && !hasValidExt)) {
      setError('Please select a JPG, PNG, WebP, or GIF image file.');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      setError('Image file is too large. Please select an image under 15 MB.');
      return;
    }

    setUploadingPhoto(true);
    try {
      const { blob, contentType } = await prepareImageForUpload(file);
      if (blob.size > 5 * 1024 * 1024) {
        throw new Error('Processed image exceeds the 5 MB upload limit. Please pick a smaller image.');
      }

      const res = await fetch('/api/admin/uploads/meal-photo', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': contentType,
        },
        body: blob,
      });

      const { data } = await parseJsonResponse(res);
      if (!res.ok || !data?.imageUrl) {
        throw new Error(data?.error || 'Failed to upload meal photo.');
      }

      setImageUrl(data.imageUrl);
      setUploadedFileName(file.name);
      setPreviewError(false);
    } catch (err) {
      setError(err.message || 'Could not upload the selected image.');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemovePhoto = () => {
    setImageUrl('');
    setUploadedFileName('');
    setPreviewError(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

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
        imageUrl: isEdit ? imageUrl.trim() || null : imageUrl.trim() || undefined,
        safetyNotes: isEdit ? safetyNotes.trim() || null : safetyNotes.trim() || undefined,
        verificationNotes: isEdit ? verificationNotes.trim() || null : verificationNotes.trim() || undefined,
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
        <div className="px-6 py-4 border-b border-stone-200 bg-white flex items-center justify-between shrink-0">
          <h3 className="font-extrabold text-lg text-stone-900">
            {isEdit ? 'Edit Campus Meal Listing' : 'Add New Campus Meal Listing'}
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

          {/* Dietary Classifications */}
          <div>
            <label className="block text-sm font-bold text-stone-800 mb-2">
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
                    aria-pressed={selected}
                    className={`min-h-[44px] px-4 py-2 rounded-xl border text-sm font-semibold transition ${
                      selected
                        ? 'bg-[#047857] border-[#047857] text-white'
                        : 'bg-white border-stone-300 text-stone-800 hover:bg-stone-50'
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
            <label className="block text-sm font-bold text-stone-800 mb-2">
              Declared Allergens (8 Checkboxes)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {AVAILABLE_ALLERGENS.map((alg) => {
                const checked = selectedAllergens.includes(alg);
                return (
                  <label
                    key={alg}
                    className={`min-h-[44px] flex items-center gap-2 px-3 py-2 rounded-xl border text-sm cursor-pointer transition ${
                      checked
                        ? 'bg-amber-100 border-amber-400 text-[#78350F] font-semibold'
                        : 'bg-amber-50/40 border-amber-300 text-[#78350F] hover:bg-amber-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAllergen(alg)}
                      className="w-4 h-4 rounded text-amber-700 focus:ring-amber-600"
                    />
                    <span className="truncate">{alg}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Safety Notes */}
          <div>
            <label
              htmlFor="meal-safety-notes"
              className="block text-[11px] font-bold uppercase tracking-wider text-stone-700 mb-1.5"
            >
              Safety Notes
            </label>
            <textarea
              id="meal-safety-notes"
              value={safetyNotes}
              onChange={(e) => setSafetyNotes(e.target.value)}
              rows={2}
              placeholder="e.g., Cooked on a dedicated vegetable stove. Fryer oil reserved for tofu and vegetable lumpia."
              className="w-full p-3.5 rounded-xl border border-stone-300 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <p className="mt-1 text-xs text-stone-500">
              Displayed as &ldquo;Safety Notice&rdquo; in the meal&apos;s Audit &amp; Verification Record.
            </p>
          </div>

          {/* Verification Notes */}
          <div>
            <label
              htmlFor="meal-verification-notes"
              className="block text-[11px] font-bold uppercase tracking-wider text-stone-700 mb-1.5"
            >
              Verification Notes
            </label>
            <textarea
              id="meal-verification-notes"
              value={verificationNotes}
              onChange={(e) => setVerificationNotes(e.target.value)}
              rows={3}
              placeholder="e.g., Vendor recipe reviewed in-person at School Canteen / Biglang Liko. Prepared in separate vegetable pot."
              className="w-full p-3.5 rounded-xl border border-stone-300 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Optional Description & Photo Upload disclosure */}
          <div>
            <button
              type="button"
              onClick={() => setShowOptionalMedia((v) => !v)}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline"
            >
              {showOptionalMedia
                ? 'Hide meal description & photo'
                : isEdit
                ? 'Edit meal description & photo (optional)'
                : 'Add meal description & photo (optional)'}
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
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-600 mb-1.5">
                    Meal Photo
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handlePhotoFileSelected(file);
                    }}
                    className="hidden"
                  />

                  {!imageUrl ? (
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => fileInputRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragActive(true);
                      }}
                      onDragLeave={() => setDragActive(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragActive(false);
                        const file = e.dataTransfer?.files?.[0];
                        if (file) handlePhotoFileSelected(file);
                      }}
                      className={`w-full rounded-xl border-2 border-dashed px-4 py-5 flex flex-col items-center justify-center gap-1.5 text-center transition cursor-pointer disabled:opacity-60 disabled:cursor-wait ${
                        dragActive
                          ? 'border-[#00895A] bg-emerald-50/70'
                          : 'border-stone-300 bg-white hover:border-[#00895A] hover:bg-emerald-50/30'
                      }`}
                    >
                      {uploadingPhoto ? (
                        <>
                          <Loader2 className="w-5 h-5 text-[#00895A] animate-spin" />
                          <span className="text-xs font-semibold text-stone-700">
                            Uploading meal photo...
                          </span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-5 h-5 text-[#00895A]" />
                          <span className="text-xs font-semibold text-stone-800">
                            Click or drop an image to upload
                          </span>
                          <span className="text-[11px] text-stone-500">
                            JPG, PNG, WebP, or GIF up to 5 MB
                          </span>
                        </>
                      )}
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3 p-2.5 rounded-xl border border-stone-200 bg-white">
                      <div className="w-16 h-16 rounded-lg overflow-hidden bg-stone-100 border border-stone-200 shrink-0 flex items-center justify-center">
                        {!previewError ? (
                          <img
                            src={imageUrl}
                            alt={name || 'Meal photo preview'}
                            referrerPolicy="no-referrer"
                            onError={() => setPreviewError(true)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-stone-400" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-stone-800 truncate">
                          {uploadedFileName || 'Meal photo attached'}
                        </p>
                        <p className="text-[11px] text-stone-500 mt-0.5">
                          Ready to save with listing
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-2">
                          <button
                            type="button"
                            disabled={uploadingPhoto}
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-[11px] font-semibold text-stone-700 transition disabled:opacity-50"
                          >
                            {uploadingPhoto ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Upload className="w-3 h-3" />
                            )}
                            <span>{uploadingPhoto ? 'Uploading...' : 'Replace Photo'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={uploadingPhoto}
                            onClick={handleRemovePhoto}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[11px] font-semibold text-rose-700 transition disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <p className="text-xs text-stone-500">
            Note: New listings start strictly in DRAFT state until verified.
          </p>

          {/* Footer Actions */}
          <div className="pt-2 flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm font-bold text-stone-800 hover:bg-stone-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || uploadingPhoto}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-sm font-bold shadow-xs transition disabled:opacity-50"
            >
              {loading ? 'Saving...' : uploadingPhoto ? 'Uploading Photo...' : isEdit ? 'Save Changes' : 'Save Draft Meal'}
            </button>

            {isEdit && onArchive && meal.status !== 'ARCHIVED' && (
              <button
                type="button"
                onClick={() => onArchive(meal)}
                className="ml-auto min-h-[44px] px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-[#78350F] text-sm font-bold transition"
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

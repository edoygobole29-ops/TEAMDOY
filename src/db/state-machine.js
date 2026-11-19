/**
 * Validates whether a state transition from `current` to `target` is legally permitted.
 * @param {string} current
 * @param {string} target
 * @returns {{ valid: boolean, error?: string }}
 */
export function canTransitionStatus(current, target) {
  if (current === target) {
    return { valid: true };
  }

  switch (current) {
    case 'DRAFT':
      if (target === 'VERIFIED') return { valid: true };
      if (target === 'ARCHIVED') return { valid: true };
      return {
        valid: false,
        error: `Cannot transition directly from DRAFT to ${target}. Must transition to VERIFIED or ARCHIVED.`,
      };

    case 'VERIFIED':
      if (target === 'FLAGGED') return { valid: true };
      if (target === 'ARCHIVED') return { valid: true };
      return {
        valid: false,
        error: `Cannot transition directly from VERIFIED to ${target}. A verified meal can only be FLAGGED or ARCHIVED.`,
      };

    case 'FLAGGED':
      if (target === 'VERIFIED') return { valid: true };
      if (target === 'ARCHIVED') return { valid: true };
      return {
        valid: false,
        error: `Cannot transition directly from FLAGGED to ${target}. A flagged meal must be re-VERIFIED or ARCHIVED.`,
      };

    case 'ARCHIVED':
      if (target === 'DRAFT') return { valid: true };
      return {
        valid: false,
        error: `Cannot transition directly from ARCHIVED to ${target}. An archived listing must first be reopened as DRAFT.`,
      };

    default:
      return {
        valid: false,
        error: `Unknown current status: ${current}`,
      };
  }
}

/**
 * Validates the strict prerequisites needed before a meal can become VERIFIED.
 * In accordance with Campus Meal Guide policy:
 * - Must have a non-empty name
 * - Must have a valid non-negative price (in Philippine Pesos)
 * - Must have an assigned vendor/stall
 * - Must have at least 1 verified ingredient
 * - Must have verified dietary classifications recorded
 * - Must record verifier admin identity
 * @param {object} req
 * @returns {{ valid: boolean, error?: string }}
 */
export function validateVerificationPrerequisites(req) {
  if (!req.name || req.name.trim().length === 0) {
    return { valid: false, error: 'Meal name is required for verification.' };
  }

  if (typeof req.price !== 'number' || isNaN(req.price) || req.price < 0) {
    return { valid: false, error: 'Price must be a non-negative number.' };
  }

  if (!req.vendorId || req.vendorId.trim().length === 0) {
    return { valid: false, error: 'A valid vendor/stall must be linked.' };
  }

  if (!req.ingredientsCount || req.ingredientsCount <= 0) {
    return {
      valid: false,
      error: 'At least one verified ingredient must be declared before verification.',
    };
  }

  if (typeof req.dietaryRestrictionsCount !== 'number') {
    return {
      valid: false,
      error: 'Dietary classification review must be completed.',
    };
  }

  if (!req.verifierAdminId || req.verifierAdminId.trim().length === 0) {
    return {
      valid: false,
      error: 'Verifier administrator ID must be recorded.',
    };
  }

  return { valid: true };
}

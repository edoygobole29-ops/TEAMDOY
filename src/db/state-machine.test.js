import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canTransitionStatus,
  validateVerificationPrerequisites,
} from './state-machine.js';

test('Meal Status State Machine - Legal Transitions', () => {
  // New listing starts as DRAFT -> VERIFIED
  assert.equal(canTransitionStatus('DRAFT', 'VERIFIED').valid, true);
  // DRAFT -> ARCHIVED
  assert.equal(canTransitionStatus('DRAFT', 'ARCHIVED').valid, true);

  // VERIFIED -> FLAGGED when issue detected
  assert.equal(canTransitionStatus('VERIFIED', 'FLAGGED').valid, true);
  // VERIFIED -> ARCHIVED when discontinued
  assert.equal(canTransitionStatus('VERIFIED', 'ARCHIVED').valid, true);

  // FLAGGED -> VERIFIED after review and reconfirmation
  assert.equal(canTransitionStatus('FLAGGED', 'VERIFIED').valid, true);
  // FLAGGED -> ARCHIVED if retired
  assert.equal(canTransitionStatus('FLAGGED', 'ARCHIVED').valid, true);

  // ARCHIVED -> DRAFT when reopening
  assert.equal(canTransitionStatus('ARCHIVED', 'DRAFT').valid, true);
});

test('Meal Status State Machine - Illegal Transitions Blocked', () => {
  // Cannot skip DRAFT directly to FLAGGED
  assert.equal(canTransitionStatus('DRAFT', 'FLAGGED').valid, false);

  // Cannot jump VERIFIED back directly to DRAFT without archiving/flagging
  assert.equal(canTransitionStatus('VERIFIED', 'DRAFT').valid, false);

  // Cannot jump ARCHIVED directly to VERIFIED without DRAFT review
  assert.equal(canTransitionStatus('ARCHIVED', 'VERIFIED').valid, false);
  assert.equal(canTransitionStatus('ARCHIVED', 'FLAGGED').valid, false);
});

test('Verification Prerequisites - Completeness Verification Gate', () => {
  // Valid prerequisite payload
  const valid = validateVerificationPrerequisites({
    name: 'Ginisang Monggo with Malunggay',
    price: 45.0,
    vendorId: 'vendor-1',
    ingredientsCount: 3,
    dietaryRestrictionsCount: 2,
    verifierAdminId: 'admin-1',
  });
  assert.equal(valid.valid, true);

  // Missing ingredients
  const noIngredients = validateVerificationPrerequisites({
    name: 'Ginisang Monggo',
    price: 45.0,
    vendorId: 'vendor-1',
    ingredientsCount: 0,
    dietaryRestrictionsCount: 1,
    verifierAdminId: 'admin-1',
  });
  assert.equal(noIngredients.valid, false);
  assert.match(noIngredients.error, /ingredient/i);

  // Negative price
  const negativePrice = validateVerificationPrerequisites({
    name: 'Lugaw',
    price: -10,
    vendorId: 'vendor-1',
    ingredientsCount: 2,
    dietaryRestrictionsCount: 1,
    verifierAdminId: 'admin-1',
  });
  assert.equal(negativePrice.valid, false);
  assert.match(negativePrice.error, /non-negative/i);

  // Missing verifier identity
  const noVerifier = validateVerificationPrerequisites({
    name: 'Lugaw',
    price: 25,
    vendorId: 'vendor-1',
    ingredientsCount: 2,
    dietaryRestrictionsCount: 1,
    verifierAdminId: '',
  });
  assert.equal(noVerifier.valid, false);
  assert.match(noVerifier.error, /administrator/i);
});

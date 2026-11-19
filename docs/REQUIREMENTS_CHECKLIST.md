# Requirements-to-Implementation Architectural Checklist
**Campus Meal Guide — Sorsogon State University (SSU) Bulan Campus**  
*Compiled Validation Report — Team DOY*

This document maps the architectural specifications, diagram models, and business logic from the Team DOY system specification into the implemented full-stack codebase.

---

## 1. Use-Case Diagram Mapping

| Actor | Stated Use Case | System Implementation | Code File / Endpoint |
|---|---|---|---|
| **Student / Guest** | Browse verified meals | Public directory querying only `status = 'VERIFIED'` | `GET /api/meals`, `BrowseMealsPage.tsx` |
| **Student / Guest** | Search & multi-filter by price & diet | Search by keyword, stall, ingredient; multi-select dietary tags; max price in ₱ | `BrowseMealsPage.tsx`, `routes-public.ts` |
| **Student / Guest** | View full meal details & ingredients | Detail modal showing complete ingredients, declared allergens, safety & cross-contact notes | `MealDetailModal.tsx`, `GET /api/meals/:id` |
| **Student / Guest** | Anonymous "I Chose This" action | Records meal-choice event, deduplicated per session, increments counter | `POST /api/meals/:id/choices`, `MealCard.tsx` |
| **Student / Guest** | Report incorrect information | Simple form (no login), category picker, unique `RPT-2026-XXXX` code | `POST /api/meals/:id/reports`, `ReportModal.tsx` |
| **Administrator / Verifier** | Server-side allowlist auth | Rejects any non-allowlisted identity on server side | `auth.ts`, `ADMIN_ALLOWLIST` |
| **Administrator / Verifier** | Manage meals (CRUD) | Add listing (DRAFT), edit details, review ingredients | `routes-admin.ts`, `AdminMealFormModal.tsx` |
| **Administrator / Verifier** | Verify meal listing | Strict prerequisite gate: name, price >= 0, ingredients >= 1, verifier identity | `POST /api/admin/meals/:id/verify`, `state-machine.ts` |
| **Administrator / Verifier** | Flag meal listing | Moves VERIFIED -> FLAGGED, immediately delists from public directory | `POST /api/admin/meals/:id/flag` |
| **Administrator / Verifier** | Archive / Reopen meal | Retires or reopens listings according to state machine | `POST /api/admin/meals/:id/archive`, `reopen` |
| **Administrator / Verifier** | Review & resolve reports | Review student issues, add admin notes, update status, auto-flag meal | `PATCH /api/admin/reports/:id`, `AdminReportModal.tsx` |
| **Administrator / Verifier** | View live database stats | Recharts charts for dietary distribution and meal choices | `GET /api/admin/dashboard`, `AdminPage.tsx` |

---

## 2. State-Machine Diagram Mapping

The application strictly implements the 4 meal states with server-side validation in `src/db/state-machine.ts`:

```
          [Create New Meal]
                 ↓
             +-------+
             | DRAFT | <-------------------+
             +-------+                     |
              |     \                      |
   (Admin     |      \ (Discontinued)      | (Reopen for
   Verifies)  |       \                    |  Audit)
              ↓        ↓                   |
        +----------+   +----------+        |
        | VERIFIED |-->| ARCHIVED |--------+
        +----------+   +----------+
           |     ↑         ↑
    (Issue |     | (Review | (Retire
  Reported)|     | Re-eval)|  Flagged)
           ↓     |         |
        +----------+       |
        | FLAGGED  |-------+
        +----------+
```

### Transition Rule Enforcement:
1. `New Listing -> DRAFT`: Set upon creation in `POST /api/admin/meals`.
2. `DRAFT -> VERIFIED`: Permitted only via `POST /api/admin/meals/:id/verify` after `validateVerificationPrerequisites()` passes.
3. `VERIFIED -> FLAGGED`: Invoked when an issue is reported or admin flags via `POST /api/admin/meals/:id/flag`. Instantly disappears from `GET /api/meals`.
4. `FLAGGED -> VERIFIED`: Explicit reconfirmation only.
5. `DRAFT -> ARCHIVED`, `VERIFIED -> ARCHIVED`, `FLAGGED -> ARCHIVED`: Standard archival.
6. `ARCHIVED -> DRAFT`: Reopened for review cycle.
7. **Direct bypass prevention**: `canTransitionStatus()` validates all transitions; invalid transitions return HTTP 400.

---

## 3. Entity-Relationship Diagram (ERD) & Class Diagram Mapping

| Entity | DB Table | Relations | Key Constraints & Attributes |
|---|---|---|---|
| **Admin** | `admins` | 1-to-many with Meals (`verifiedByAdminId`), 1-to-many with Reports | `email` UNIQUE, allowlist verified |
| **Vendor** | `vendors` | 1-to-many with Meals | Campus stall location, description |
| **Meal** | `meals` | Many-to-1 with Vendor, Many-to-Many with Ingredients, Allergens, Dietary | `price >= 0`, `status IN ('DRAFT', 'VERIFIED', 'FLAGGED', 'ARCHIVED')` |
| **Ingredient** | `ingredients` | Many-to-Many via `meal_ingredients` | Unique normalized ingredient dictionary |
| **Allergen** | `allergens` | Many-to-Many via `meal_allergens` | Severity tags: `CONTAINS`, `MAY_CONTAIN` |
| **DietaryRestriction** | `dietary_restrictions` | Many-to-Many via `meal_dietary_restrictions` | Verified by admin id, review notes |
| **MealReport** | `meal_reports` | Many-to-1 with Meal | `referenceCode` UNIQUE (`RPT-2026-XXXX`), `status IN ('PENDING', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED')` |
| **MealChoice** | `meal_choices` | Many-to-1 with Meal | `dedupToken` for 2-hour sliding window deduplication |
| **AdminAuditLog** | `admin_audit_logs` | Immutable audit trail | `adminId`, `adminEmail`, `action`, `entityType`, `entityId`, `changeDetails` |

---

## 4. Sequence Diagrams & Activity Workflows

1. **Browse & Filter Sequence**:
   `Student UI` -> `GET /api/meals?dietary=Halal&maxPrice=50` -> Server verifies query params, applies `status = 'VERIFIED'`, executes indexed SQL query -> Returns sanitized JSON -> UI renders responsive meal cards with ₱ prices.
2. **"I Chose This" Choice Event**:
   `Student UI` -> `POST /api/meals/:id/choices { dedupToken }` -> Server checks meal is `VERIFIED` -> Checks deduplication record -> Inserts into `meal_choices` -> Returns updated count -> UI updates pill without page reload.
3. **Report Incorrect Information Sequence**:
   `Student UI` -> `POST /api/meals/:id/reports` -> Server validates required fields and length -> Generates `RPT-2026-XXXX` -> Stores in `meal_reports` with status `PENDING` -> Returns confirmation screen with reference code.
4. **Verification & Flagging Sequence**:
   `Admin UI` -> `POST /api/admin/meals/:id/flag { reason }` -> Server checks allowlist auth -> Executes status update to `FLAGGED` -> Creates `admin_audit_logs` record -> Listing is removed from public directory immediately.

---

## 5. Security & Verification Guardrails

- **Zero Unverified Claims**: Never infer that a dish is Vegan, Halal, or Gluten-Free from title or description. Only administrator-verified classifications are published.
- **Medical Disclaimer**: Clear disclaimer that verification certifies vendor audit, not an absolute guarantee against shared kitchen cross-contact.
- **No Private Data Exposure**: Student reports and optional contact fields are accessible only to authenticated administrators.
- **Input Sanitization**: Length caps on inputs, numeric validations on prices, and safe parameterized SQL statements throughout.

---

## 6. Updated Deployment Diagram Mapping: Supabase + Render Architecture

**Reference Diagram Asset**: `public/assets/aistudio/deployment-diagram-supabase_0225f294.svg`

| Node in Diagram | Architectural Role | Implementation & Code Binding |
|---|---|---|
| **Admin's computer** (Rendered admin pages in browser) | Administrative UI | `src/components/AdminPage.tsx`, HTTPS to Render, sign-in redirect to Google Identity |
| **Student's phone or computer** (Rendered guide pages in browser) | Public directory UI | `src/components/HomePage.tsx`, `BrowseMealsPage.tsx`, HTTPS to Render |
| **Application host (Render)** | Web app & REST API | Express server (`server.ts`) mounting Next.js/Vite frontend and REST API routes (`src/api/*`) |
| **Database host (Supabase)** | PostgreSQL server (Meal Guide schema & data) | Supabase client (`src/db/supabase.ts`), connection pooler via `pg.Pool`, schema DDL with RLS in `docs/supabase_setup.sql` |
| **Google Identity** («external system») | Verifier authentication | OpenID Connect over HTTPS, enforced with server-side allowlist (`auth.ts`) |
| **SQL over TCP (pooled connection)** | Database connectivity | Connection pooler to Supabase port 6543 / 5432 using `DATABASE_URL` / `SUPABASE_DB_URL` |


# Campus Meal Guide (CMG)
**Sorsogon State University — Bulan Campus, Sorsogon, Philippines**  
*College of Information and Communications Technology (CICT) — Team DOY*

A mobile-friendly, database-backed web directory that helps university students discover affordable meals suited to their dietary restrictions and allergies.

---

## Key Features

1. **Public Student Directory (No Account Required)**:
   - Browse only **VERIFIED** meals served at SSU Bulan Campus canteens and carinderias.
   - Filter by strict dietary requirements: **Vegan, Vegetarian, Gluten-Free, Lactose-Free, Halal, Nut-Free**.
   - Filter by maximum budget in Philippine Pesos (₱25 to ₱100+).
   - Fast full-text search across meal titles, stalls, and ingredients.
   - Sort by price, newest verification, student popularity, or alphabetically.

2. **Complete Meal Details & Transparent Ingredients**:
   - Complete ingredient breakdowns and declared allergens.
   - Verified on-site audit notes, verifier identity, and verification date.
   - Transparent cross-contact and kitchen safety guidance.

3. **Anonymous "I Chose This" Metric**:
   - Lightweight choice-intent tracking with session deduplication to test whether verified dietary data influences student meal selections.

4. **Student Issue Reporting**:
   - Anonymous reporting of altered recipes, undeclared toppings, or price changes.
   - Automated `RPT-2026-XXXX` reference code generation.

5. **Protected Administrator & Verifier Dashboard**:
   - Server-side allowlist authorization (`edoygobole29@gmail.com`, `verifier.bulan@sorsu.edu.ph`, etc.).
   - Live database statistics & Recharts analytics for dietary distribution and student choices.
   - Full meal management table with state-machine actions: **Add (DRAFT), Edit, Verify, Flag, Archive, Reopen**.
   - Student report triage and one-click meal flagging.
   - Immutable administrative audit logs.

---

## System Deployment Architecture

Per the updated system deployment specification:
- **Application Host**: **Render** (Next.js / Express REST API)
- **Database Host**: **Supabase** (Managed PostgreSQL server with connection pooling)
- **Identity Provider**: **Google Identity** (OpenID Connect over HTTPS with server-side allowlisting)
- **Network Protocol**: **SQL over TCP (pooled connection, port 6543)** between Render and Supabase, and **HTTPS** to Student and Admin web browsers.
- Diagram Asset: `public/assets/aistudio/deployment-diagram-supabase_0225f294.svg`

## Technology Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS, Lucide React, Recharts
- **Backend**: Express REST API, Node.js, `tsx`
- **Database**:
  - **Cloud Hosting**: **Supabase PostgreSQL** via `@supabase/supabase-js` and `pg` connection pooling (`SQL over TCP`)
  - **Local Development**: Embedded SQLite (via `better-sqlite3` with WAL mode) for zero-setup offline operation
  - **SQL Migration**: `docs/supabase_setup.sql` (with Row Level Security policies) and `docs/postgresql_schema.sql`
- **Testing**: `node:test` + `tsx --test`
- **Build / Dev**: Vite 8

---

## Installation & Running Locally

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Run dev server**:
   ```bash
   npm run dev
   ```
   The application will be live at `http://localhost:3000`. The SQLite database will automatically initialize and load demonstration seed records on first launch.

3. **Run unit tests**:
   ```bash
   npm test
   ```

4. **Build for production**:
   ```bash
   npm run build
   ```

---

## Configuration & Environment Variables

Create or configure `.env` based on `.env.example`:

```env
PORT=3000
NODE_ENV=development
```

---

## Administrator Allowlist & Roles

Administrator operations (verifying, flagging, editing meals, and resolving reports) are enforced on the server. Access is restricted to approved email identities:

- `edoygobole29@gmail.com` (Lead Verifier)
- `verifier.bulan@sorsu.edu.ph` (CICT Food Committee Verifier)
- `admin@sorsu.edu.ph`

---

## Architectural State Machine Rules

Meals progress through 4 discrete states validated by `src/db/state-machine.ts`:
- `New Listing -> DRAFT`
- `DRAFT -> VERIFIED` (requires verification prerequisites: valid name, non-negative price, >= 1 ingredient, dietary review, verifier ID)
- `VERIFIED -> FLAGGED` (delists immediately from public directory)
- `FLAGGED -> VERIFIED` (requires explicit re-audit notes)
- `DRAFT / VERIFIED / FLAGGED -> ARCHIVED`
- `ARCHIVED -> DRAFT` (reopens listing for a new review cycle)

---

## License

Developed for Sorsogon State University Bulan Campus under academic research guidelines.
© 2026 Team DOY.

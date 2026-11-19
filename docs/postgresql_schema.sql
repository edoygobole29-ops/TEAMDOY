-- ==============================================================================
-- CAMPUS MEAL GUIDE - POSTGRESQL PRODUCTION DATABASE SCHEMA & MIGRATIONS
-- Sorsogon State University, College of ICT, Bulan Campus
-- Architecture Reference: ERD, Class Diagram, and MVP Specifications
-- ==============================================================================

-- 1. ENUMS
CREATE TYPE meal_status AS ENUM ('DRAFT', 'VERIFIED', 'FLAGGED', 'ARCHIVED');
CREATE TYPE report_status AS ENUM ('PENDING', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED');
CREATE TYPE allergen_severity AS ENUM ('CONTAINS', 'MAY_CONTAIN_CROSS_CONTACT');

-- 2. ADMINS TABLE
-- Stores authorized verifier identities restricted via server-side allowlist
CREATE TABLE admins (
    id VARCHAR(64) PRIMARY KEY,
    google_subject_id VARCHAR(128) UNIQUE,
    email VARCHAR(255) UNIQUE NOT NULL,
    display_name VARCHAR(128) NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'verifier',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- 3. VENDORS / STALLS TABLE
-- Represents campus canteens and carinderias around Bulan Campus
CREATE TABLE vendors (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    location VARCHAR(255) NOT NULL,
    description TEXT,
    contact_phone VARCHAR(32),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- 4. MEALS TABLE
-- Core meal catalog enforcing state machine and verification audit fields
CREATE TABLE meals (
    id VARCHAR(64) PRIMARY KEY,
    vendor_id VARCHAR(64) NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
    name VARCHAR(128) NOT NULL,
    description TEXT NOT NULL,
    price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    image_url TEXT,
    status meal_status NOT NULL DEFAULT 'DRAFT',
    verification_notes TEXT,
    verified_by_admin_id VARCHAR(64) REFERENCES admins(id) ON DELETE SET NULL,
    verified_at TIMESTAMP WITH TIME ZONE,
    safety_notes TEXT,
    is_sample_seed SMALLINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    archived_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_meals_status ON meals(status);
CREATE INDEX idx_meals_vendor_id ON meals(vendor_id);
CREATE INDEX idx_meals_price ON meals(price);

-- 5. INGREDIENTS TABLE
CREATE TABLE ingredients (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) UNIQUE NOT NULL
);

-- 6. MEAL_INGREDIENTS JOIN TABLE
CREATE TABLE meal_ingredients (
    meal_id VARCHAR(64) NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
    ingredient_id VARCHAR(64) NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
    is_key_ingredient SMALLINT DEFAULT 0,
    PRIMARY KEY (meal_id, ingredient_id)
);

-- 7. ALLERGENS TABLE
CREATE TABLE allergens (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(64) UNIQUE NOT NULL,
    description TEXT
);

-- 8. MEAL_ALLERGENS JOIN TABLE
CREATE TABLE meal_allergens (
    meal_id VARCHAR(64) NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
    allergen_id VARCHAR(64) NOT NULL REFERENCES allergens(id) ON DELETE CASCADE,
    severity allergen_severity DEFAULT 'CONTAINS',
    PRIMARY KEY (meal_id, allergen_id)
);

-- 9. DIETARY_RESTRICTIONS TABLE
CREATE TABLE dietary_restrictions (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(64) UNIQUE NOT NULL,
    description TEXT
);

-- 10. MEAL_DIETARY_RESTRICTIONS JOIN TABLE
CREATE TABLE meal_dietary_restrictions (
    meal_id VARCHAR(64) NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
    dietary_id VARCHAR(64) NOT NULL REFERENCES dietary_restrictions(id) ON DELETE CASCADE,
    verified_by_admin_id VARCHAR(64) REFERENCES admins(id) ON DELETE SET NULL,
    review_notes TEXT,
    is_verified SMALLINT NOT NULL DEFAULT 1,
    PRIMARY KEY (meal_id, dietary_id)
);

-- 11. MEAL_REPORTS TABLE
-- Captures anonymous student submissions regarding ingredient or price changes
CREATE TABLE meal_reports (
    id VARCHAR(64) PRIMARY KEY,
    reference_code VARCHAR(32) UNIQUE NOT NULL,
    meal_id VARCHAR(64) NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
    category VARCHAR(64) NOT NULL,
    description TEXT NOT NULL,
    optional_contact VARCHAR(128),
    status report_status NOT NULL DEFAULT 'PENDING',
    admin_notes TEXT,
    resolved_by_admin_id VARCHAR(64) REFERENCES admins(id) ON DELETE SET NULL,
    resolved_at TIMESTAMP WITH TIME ZONE,
    submitted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX idx_reports_status ON meal_reports(status);
CREATE INDEX idx_reports_meal_id ON meal_reports(meal_id);

-- 12. MEAL_CHOICES TABLE
-- Tracks anonymous "I Chose This" intent actions without requiring accounts
CREATE TABLE meal_choices (
    id VARCHAR(64) PRIMARY KEY,
    meal_id VARCHAR(64) NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
    dedup_token VARCHAR(128),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX idx_meal_choices_meal_id ON meal_choices(meal_id);

-- 13. ADMIN_AUDIT_LOGS TABLE
-- Immutable administrative record of all creates, updates, verifications, and flags
CREATE TABLE admin_audit_logs (
    id VARCHAR(64) PRIMARY KEY,
    admin_id VARCHAR(64) NOT NULL,
    admin_email VARCHAR(255) NOT NULL,
    action VARCHAR(64) NOT NULL,
    entity_type VARCHAR(32) NOT NULL,
    entity_id VARCHAR(64) NOT NULL,
    change_details JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX idx_audit_logs_created_at ON admin_audit_logs(created_at DESC);

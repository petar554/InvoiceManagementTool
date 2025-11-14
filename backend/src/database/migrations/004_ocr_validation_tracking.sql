-- =====================================================
-- MIGRATION 004: OCR Validation & Manual Review Tracking
-- =====================================================
-- 
-- Purpose: Database schema for OCR processing pipeline with Google Vision + AI Fallback
-- 
-- New Features:
-- 1. OCR Processing Logs - Track Google Vision, GPT-4o mini, Tesseract usage
-- 2. Document Validation Results - OCRValidationService output storage
-- 3. Manual Review Queue - Prioritized queue for failed OCR documents
-- 4. Client OCR Routing - Account numbers and email domains for auto-assignment
-- 
-- Dependencies:
-- - Migration 003 (Multi-Tenant Foundation) must be applied first
-- - OCRExtractionService.js (Google Vision + AI Fallback)
-- - OCRValidationService.js (Manual Review decision logic)
-- 
-- Author: Petar Burić
-- Date: November 2025
-- Version: 1.0
-- =====================================================

-- Ensure migration 003 is applied
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'documents') THEN
        RAISE EXCEPTION 'Migration 003 must be applied first. Table "documents" not found.';
    END IF;
END $$;

-- =====================================================
-- PART 1: UPDATE EXISTING TABLES
-- =====================================================

-- -----------------------------------------------------
-- 1.1 UPDATE clients TABLE - OCR Routing + Cleanup
-- -----------------------------------------------------

-- PART A: ADD OCR ROUTING FIELDS
-- Add account numbers for IZVOD auto-assignment
ALTER TABLE clients ADD COLUMN IF NOT EXISTS account_numbers TEXT[] DEFAULT '{}';
COMMENT ON COLUMN clients.account_numbers IS 'Bank account numbers (local + IBAN format) for IZVOD auto-assignment. Example: [''540-000000000787106'', ''ME25520042000000529729'']';

-- Add email domains for fallback identification
ALTER TABLE clients ADD COLUMN IF NOT EXISTS email_domains TEXT[] DEFAULT '{}';
COMMENT ON COLUMN clients.email_domains IS 'Email domains for fallback identification when PIB not found. Example: [''company.me'', ''company.com'']';

-- Add audit trail columns (if not exist from migration 003)
ALTER TABLE clients ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
COMMENT ON COLUMN clients.updated_at IS 'Last update timestamp - auto-updated via trigger for audit trail';

ALTER TABLE clients ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
COMMENT ON COLUMN clients.created_by IS 'User who created this client - for accountability and team collaboration';

-- PART B: CLEANUP - Remove non-essential columns (15 columns total after cleanup)
-- Removed from original 18 columns to streamline MVP

-- Drop RLS policies that depend on portal_user_id before dropping the column
DROP POLICY IF EXISTS "documents_select" ON documents;

-- Now safe to drop columns
ALTER TABLE clients DROP COLUMN IF EXISTS alternative_names;
ALTER TABLE clients DROP COLUMN IF EXISTS industry;
ALTER TABLE clients DROP COLUMN IF EXISTS company_size;
ALTER TABLE clients DROP COLUMN IF EXISTS portal_enabled;
ALTER TABLE clients DROP COLUMN IF EXISTS portal_user_id;
ALTER TABLE clients DROP COLUMN IF EXISTS notification_preferences;
ALTER TABLE clients DROP COLUMN IF EXISTS custom_fields;

-- Recreate documents_select policy WITHOUT portal_user_id dependency
CREATE POLICY "documents_select" ON documents
    FOR SELECT
    USING (
        organization_id IN (
            SELECT organization_id FROM organization_members
            WHERE user_id = auth.uid()
        )
    );

-- Add indexes for OCR routing performance
CREATE INDEX IF NOT EXISTS idx_clients_account_numbers ON clients USING GIN(account_numbers);
CREATE INDEX IF NOT EXISTS idx_clients_email_domains ON clients USING GIN(email_domains);
CREATE INDEX IF NOT EXISTS idx_clients_updated_at ON clients(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_clients_created_by ON clients(created_by);

-- Add constraint for account numbers validation
ALTER TABLE clients DROP CONSTRAINT IF EXISTS valid_account_numbers;
ALTER TABLE clients ADD CONSTRAINT valid_account_numbers 
    CHECK (array_length(account_numbers, 1) IS NULL OR array_length(account_numbers, 1) >= 1);

-- Trigger for auto-updating updated_at
CREATE OR REPLACE FUNCTION update_clients_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS clients_updated_at_trigger ON clients;
CREATE TRIGGER clients_updated_at_trigger
    BEFORE UPDATE ON clients
    FOR EACH ROW
    EXECUTE FUNCTION update_clients_updated_at();

-- Trigger for auto-extracting email domain from primary email
CREATE OR REPLACE FUNCTION auto_extract_email_domain()
RETURNS TRIGGER AS $$
BEGIN
    -- Extract domain from email and add to email_domains array if not already present
    IF NEW.email IS NOT NULL AND NEW.email != '' THEN
        DECLARE
            extracted_domain TEXT;
        BEGIN
            extracted_domain := substring(NEW.email from '@(.*)$');
            
            -- Initialize array if null
            IF NEW.email_domains IS NULL THEN
                NEW.email_domains := '{}';
            END IF;
            
            -- Add domain if not already in array
            IF NOT (extracted_domain = ANY(NEW.email_domains)) THEN
                NEW.email_domains := array_append(NEW.email_domains, extracted_domain);
            END IF;
        END;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS clients_auto_email_domain ON clients;
CREATE TRIGGER clients_auto_email_domain
    BEFORE INSERT OR UPDATE OF email ON clients
    FOR EACH ROW
    EXECUTE FUNCTION auto_extract_email_domain();

-- -----------------------------------------------------
-- 1.2 CLEANUP documents TABLE - Remove obsolete columns
-- -----------------------------------------------------

-- Drop columns that moved to ocr_processing_logs
ALTER TABLE documents DROP COLUMN IF EXISTS processing_errors;
ALTER TABLE documents DROP COLUMN IF EXISTS processing_attempts;
ALTER TABLE documents DROP COLUMN IF EXISTS last_processed_at;

-- Drop columns that are not critical for MVP
ALTER TABLE documents DROP COLUMN IF EXISTS file_size;
ALTER TABLE documents DROP COLUMN IF EXISTS mime_type;
ALTER TABLE documents DROP COLUMN IF EXISTS document_status;
ALTER TABLE documents DROP COLUMN IF EXISTS assignment_method;
ALTER TABLE documents DROP COLUMN IF EXISTS email_config_id;
ALTER TABLE documents DROP COLUMN IF EXISTS created_by;
ALTER TABLE documents DROP COLUMN IF EXISTS updated_at;
ALTER TABLE documents DROP COLUMN IF EXISTS tags;
ALTER TABLE documents DROP COLUMN IF EXISTS notes;

-- -----------------------------------------------------
-- 1.3 CLEANUP organizations TABLE - Remove non-essential columns
-- -----------------------------------------------------

-- Drop columns that are not critical for MVP (13 columns total after cleanup)
-- Storage tracking can be done real-time via Supabase Storage API
ALTER TABLE organizations DROP COLUMN IF EXISTS max_storage_gb;

-- Generic JSONB that can grow uncontrolled - use specific columns when needed
ALTER TABLE organizations DROP COLUMN IF EXISTS settings;

COMMENT ON TABLE organizations IS 'Accounting firms using the SaaS platform - streamlined for MVP (13 columns)';

-- -----------------------------------------------------
-- 1.4 CLEANUP organization_members TABLE - Remove non-essential columns
-- -----------------------------------------------------

-- Drop columns that are not critical for MVP (6 columns total after cleanup)
-- Audit trail features can be added in later phases
ALTER TABLE organization_members DROP COLUMN IF EXISTS invited_by;
ALTER TABLE organization_members DROP COLUMN IF EXISTS joined_at;
ALTER TABLE organization_members DROP COLUMN IF EXISTS last_active_at;

COMMENT ON TABLE organization_members IS 'Users belonging to organizations with role-based permissions - streamlined for MVP (6 columns)';

-- -----------------------------------------------------
-- 1.5 CLEANUP email_configurations TABLE - Remove non-essential columns
-- -----------------------------------------------------

-- Drop columns that are not critical for MVP (14 columns total after cleanup)

-- Process interval is set globally in cron job, not per-config
ALTER TABLE email_configurations DROP COLUMN IF EXISTS process_interval_minutes;

-- Error tracking moved to email_processing_logs table (better for error history)
ALTER TABLE email_configurations DROP COLUMN IF EXISTS last_error_message;

-- Updated_at is redundant - last_sync_at serves as modification timestamp
ALTER TABLE email_configurations DROP COLUMN IF EXISTS updated_at;

-- Created_by can be obtained from organization_members when needed
ALTER TABLE email_configurations DROP COLUMN IF EXISTS created_by;

COMMENT ON TABLE email_configurations IS 'Email IMAP configurations per organization - streamlined for MVP (14 columns)';
COMMENT ON COLUMN email_configurations.last_sync_at IS 'Timestamp of last email scan - CRITICAL for incremental fetch (SINCE last_sync_at) to avoid duplicate processing';

-- -----------------------------------------------------
-- 1.6 OPTIMIZE email_processing_logs TABLE
-- -----------------------------------------------------

-- Add error_occurred boolean flag for faster filtering
ALTER TABLE email_processing_logs ADD COLUMN IF NOT EXISTS error_occurred BOOLEAN DEFAULT false;

-- Drop retry_count - BullMQ queue system handles retry logic
ALTER TABLE email_processing_logs DROP COLUMN IF EXISTS retry_count;

-- Add index for error filtering
CREATE INDEX IF NOT EXISTS idx_email_logs_error ON email_processing_logs(error_occurred) WHERE error_occurred = true;

COMMENT ON TABLE email_processing_logs IS 'Email processing history with progress tracking - optimized for MVP (16 columns)';
COMMENT ON COLUMN email_processing_logs.email_uid IS 'IMAP unique ID - CRITICAL for deduplication (unique constraint prevents duplicate processing)';
COMMENT ON COLUMN email_processing_logs.email_from IS 'Sender email address - CRITICAL for fallback identification (KORAK 3 in CLASSIFICATION_SYSTEM_v1.md)';
COMMENT ON COLUMN email_processing_logs.error_occurred IS 'Boolean flag for fast error filtering - use WHERE error_occurred = true instead of WHERE error_message IS NOT NULL';
COMMENT ON COLUMN email_processing_logs.documents_auto_assigned IS 'Number of documents auto-assigned via OCR routing - for success rate analytics';

-- =====================================================
-- PART 2: CREATE NEW TABLES
-- =====================================================

-- -----------------------------------------------------
-- 2.1 ocr_processing_logs - OCR Pipeline Tracking
-- -----------------------------------------------------

CREATE TABLE ocr_processing_logs (
    -- Primary Key
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Foreign Key
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    
    -- OCR Method & Results
    ocr_method VARCHAR(50) NOT NULL,
    -- Values: 'google-vision', 'gpt4-mini-vision', 'tesseract'
    -- Which OCR engine was used for processing
    
    confidence DECIMAL(5,4),
    -- Range: 0.0000 - 1.0000 (e.g., 0.8540)
    -- OCR confidence score - used for manual review decision
    
    -- AI Fallback Tracking
    fallback_triggered BOOLEAN DEFAULT false,
    -- true if Google Vision was insufficient → GPT-4o mini activated
    
    fallback_reason TEXT,
    -- Examples: 'low_confidence', 'insufficient_pibs', 'rate_limit_exceeded'
    -- Why AI fallback was triggered - for analytics and optimization
    
    -- Performance & Cost Metrics
    processing_duration_ms INTEGER,
    -- Processing time in milliseconds - for SLA monitoring
    
    api_cost DECIMAL(10,4),
    -- API call cost in USD - for billing analytics
    -- Example: Google Vision $0.0015, GPT-4o mini $0.0045 per document
    
    -- Error Handling
    error_occurred BOOLEAN DEFAULT false,
    -- Whether an error occurred during OCR processing
    
    error_message TEXT,
    -- Error details: 'Rate limit exceeded', 'API timeout', 'Invalid PDF format'
    
    -- Metadata
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_ocr_logs_document ON ocr_processing_logs(document_id);
CREATE INDEX idx_ocr_logs_method ON ocr_processing_logs(ocr_method);
CREATE INDEX idx_ocr_logs_fallback ON ocr_processing_logs(fallback_triggered) WHERE fallback_triggered = true;
CREATE INDEX idx_ocr_logs_error ON ocr_processing_logs(error_occurred) WHERE error_occurred = true;
CREATE INDEX idx_ocr_logs_created ON ocr_processing_logs(created_at DESC);

-- Constraints
ALTER TABLE ocr_processing_logs ADD CONSTRAINT valid_ocr_confidence 
    CHECK (confidence IS NULL OR (confidence >= 0.0000 AND confidence <= 1.0000));

ALTER TABLE ocr_processing_logs ADD CONSTRAINT valid_ocr_method 
    CHECK (ocr_method IN ('google-vision', 'gpt4-mini-vision', 'tesseract'));

ALTER TABLE ocr_processing_logs ADD CONSTRAINT valid_api_cost 
    CHECK (api_cost IS NULL OR api_cost >= 0);

ALTER TABLE ocr_processing_logs ADD CONSTRAINT valid_processing_duration 
    CHECK (processing_duration_ms IS NULL OR processing_duration_ms >= 0);

-- Table comment
COMMENT ON TABLE ocr_processing_logs IS 'Logs all OCR processing attempts with performance, cost, and fallback tracking';
COMMENT ON COLUMN ocr_processing_logs.ocr_method IS 'OCR engine used: google-vision (primary), gpt4-mini-vision (AI fallback), tesseract (backup)';
COMMENT ON COLUMN ocr_processing_logs.confidence IS 'OCR confidence score (0.0000-1.0000) - determines manual review need';
COMMENT ON COLUMN ocr_processing_logs.fallback_triggered IS 'Whether AI fallback was activated (Google Vision → GPT-4o mini)';
COMMENT ON COLUMN ocr_processing_logs.fallback_reason IS 'Reason for fallback: low_confidence, insufficient_pibs, poor_quality_scan, rate_limit';
COMMENT ON COLUMN ocr_processing_logs.processing_duration_ms IS 'Processing time in ms - for performance monitoring and SLA tracking';
COMMENT ON COLUMN ocr_processing_logs.api_cost IS 'API call cost in USD - for budget tracking and ROI calculation';
COMMENT ON COLUMN ocr_processing_logs.error_occurred IS 'Whether an error occurred during processing';
COMMENT ON COLUMN ocr_processing_logs.error_message IS 'Detailed error message for debugging and admin notifications';

-- -----------------------------------------------------
-- 2.2 document_validation_results - OCRValidationService Output
-- -----------------------------------------------------

CREATE TABLE document_validation_results (
    -- Primary Key
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Foreign Key
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    
    -- Manual Review Decision
    needs_manual_review BOOLEAN NOT NULL,
    -- Whether document requires manual review
    
    -- Severity & Reason
    severity VARCHAR(20),
    -- Values: 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'
    -- Priority level for manual review queue sorting
    
    reason VARCHAR(100),
    -- Examples: 'OCR_POOR_QUALITY', 'MISSING_PIB', 'LOW_CLASSIFICATION_CONFIDENCE'
    -- Reason code for analytics (top failure reasons)
    
    -- User-Friendly Message
    message TEXT,
    -- Example: "OCR je izvukao premalo teksta (loš kvalitet skeniranja)"
    -- User-friendly message for UI display
    
    -- Metadata
    validated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_validation_document ON document_validation_results(document_id);
CREATE INDEX idx_validation_review ON document_validation_results(needs_manual_review) WHERE needs_manual_review = true;
CREATE INDEX idx_validation_severity ON document_validation_results(severity);
CREATE INDEX idx_validation_reason ON document_validation_results(reason);
CREATE INDEX idx_validation_created ON document_validation_results(validated_at DESC);

-- Constraints
ALTER TABLE document_validation_results ADD CONSTRAINT valid_severity 
    CHECK (severity IS NULL OR severity IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW'));

ALTER TABLE document_validation_results ADD CONSTRAINT valid_reason 
    CHECK (reason IS NULL OR reason IN (
        'OCR_NO_TEXT', 
        'OCR_POOR_QUALITY', 
        'OCR_LOW_CONFIDENCE',
        'MISSING_PIB', 
        'INSUFFICIENT_PIB_COUNT',
        'DOCUMENT_TYPE_UNKNOWN',
        'LOW_CLASSIFICATION_CONFIDENCE',
        'CLIENT_NOT_FOUND',
        'EMAIL_DOMAIN_UNKNOWN'
    ));

-- Table comment
COMMENT ON TABLE document_validation_results IS 'OCRValidationService results - manual review decision logic based on OCR quality and data extraction';
COMMENT ON COLUMN document_validation_results.needs_manual_review IS 'Whether document requires manual review (triggers manual_review_queue entry)';
COMMENT ON COLUMN document_validation_results.severity IS 'CRITICAL (red), HIGH (orange), MEDIUM (yellow), LOW (green) - for UI prioritization';
COMMENT ON COLUMN document_validation_results.reason IS 'Reason code for manual review - used for analytics (top failure reasons dashboard)';
COMMENT ON COLUMN document_validation_results.message IS 'User-friendly message for UI display and email notifications';

-- -----------------------------------------------------
-- 2.3 manual_review_queue - Prioritized Manual Review Queue
-- -----------------------------------------------------

CREATE TABLE manual_review_queue (
    -- Primary Key
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Foreign Key
    document_id UUID NOT NULL UNIQUE REFERENCES documents(id) ON DELETE CASCADE,
    -- UNIQUE constraint ensures one document can only be in queue once
    
    -- Review Status
    status VARCHAR(50) DEFAULT 'pending',
    -- Values: 'pending', 'resolved', 'rejected'
    -- Status of review process - for filtering (show only pending)
    
    -- Assignment
    assigned_to UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    -- Which accountant is assigned to resolve this document
    -- NULL = not yet assigned
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    -- When document was added to manual review queue
    
    resolved_at TIMESTAMPTZ
    -- When review was completed - for analytics (avg resolution time)
);

-- Indexes for performance
CREATE INDEX idx_review_queue_document ON manual_review_queue(document_id);
CREATE INDEX idx_review_queue_status ON manual_review_queue(status);
CREATE INDEX idx_review_queue_assigned ON manual_review_queue(assigned_to);
CREATE INDEX idx_review_queue_created ON manual_review_queue(created_at DESC);

-- Composite index for dashboard query (pending items sorted by creation)
CREATE INDEX idx_review_queue_pending ON manual_review_queue(status, created_at DESC) 
    WHERE status = 'pending';

-- Constraints
ALTER TABLE manual_review_queue ADD CONSTRAINT valid_status 
    CHECK (status IN ('pending', 'resolved', 'rejected'));

-- Table comment
COMMENT ON TABLE manual_review_queue IS 'Queue for documents requiring manual review - prioritized by severity from document_validation_results';
COMMENT ON COLUMN manual_review_queue.document_id IS 'UNIQUE reference to document - one document can only be in queue once';
COMMENT ON COLUMN manual_review_queue.status IS 'Review status: pending (in queue), resolved (completed), rejected (document invalid)';
COMMENT ON COLUMN manual_review_queue.assigned_to IS 'Accountant assigned to resolve this document - for workload distribution';
COMMENT ON COLUMN manual_review_queue.created_at IS 'Timestamp when added to queue - for age-based prioritization';
COMMENT ON COLUMN manual_review_queue.resolved_at IS 'Timestamp when resolved - for avg resolution time analytics';

-- =====================================================
-- PART 3: HELPER FUNCTIONS
-- =====================================================

-- -----------------------------------------------------
-- 3.1 Find client by account number (for IZVOD routing)
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION find_client_by_account_number(
    p_account_number TEXT,
    p_organization_id UUID
)
RETURNS TABLE (
    client_id UUID,
    client_name VARCHAR,
    confidence DECIMAL
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        c.id,
        c.name,
        1.00::DECIMAL AS confidence  -- 100% confidence for exact account match
    FROM clients c
    WHERE c.organization_id = p_organization_id
      AND p_account_number = ANY(c.account_numbers)  -- Array contains operator
      AND c.is_active = true
    LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION find_client_by_account_number IS 'OCR Routing for IZVOD: Find client by bank account number (local or IBAN format)';

-- -----------------------------------------------------
-- 3.2 Find client by email domain (fallback identification)
-- -----------------------------------------------------

CREATE OR REPLACE FUNCTION find_client_by_email_domain(
    p_email_domain TEXT,
    p_organization_id UUID
)
RETURNS TABLE (
    client_id UUID,
    client_name VARCHAR,
    confidence DECIMAL
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        c.id,
        c.name,
        0.75::DECIMAL AS confidence  -- 75% confidence for email domain fallback
    FROM clients c
    WHERE c.organization_id = p_organization_id
      AND p_email_domain = ANY(c.email_domains)  -- Array contains operator
      AND c.is_active = true
    LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION find_client_by_email_domain IS 'Fallback identification: Find client by email domain when PIB not available';

-- =====================================================
-- PART 4: ANALYTICS VIEWS
-- =====================================================

-- -----------------------------------------------------
-- 4.1 OCR Performance Statistics
-- -----------------------------------------------------

CREATE OR REPLACE VIEW ocr_performance_stats AS
SELECT 
    ocr_method,
    COUNT(*) as total_attempts,
    AVG(confidence) as avg_confidence,
    COUNT(*) FILTER (WHERE fallback_triggered) as fallback_count,
    COUNT(*) FILTER (WHERE error_occurred) as error_count,
    AVG(processing_duration_ms) as avg_duration_ms,
    SUM(api_cost) as total_cost,
    DATE_TRUNC('month', created_at) as month
FROM ocr_processing_logs
GROUP BY ocr_method, DATE_TRUNC('month', created_at)
ORDER BY month DESC, ocr_method;

COMMENT ON VIEW ocr_performance_stats IS 'OCR performance analytics: method comparison, fallback frequency, costs by month';

-- -----------------------------------------------------
-- 4.2 Manual Review Statistics by Organization
-- -----------------------------------------------------

CREATE OR REPLACE VIEW manual_review_stats AS
SELECT 
    o.id as organization_id,
    o.name as organization_name,
    COUNT(*) FILTER (WHERE mrq.status = 'pending') as pending_reviews,
    COUNT(*) FILTER (WHERE dvr.severity = 'CRITICAL') as critical_count,
    COUNT(*) FILTER (WHERE dvr.severity = 'HIGH') as high_count,
    COUNT(*) FILTER (WHERE dvr.severity = 'MEDIUM') as medium_count,
    COUNT(*) FILTER (WHERE dvr.severity = 'LOW') as low_count,
    AVG(
        CASE 
            WHEN mrq.resolved_at IS NOT NULL 
            THEN EXTRACT(EPOCH FROM (mrq.resolved_at - mrq.created_at)) / 3600 
        END
    ) as avg_resolution_hours
FROM organizations o
LEFT JOIN documents d ON o.id = d.organization_id
LEFT JOIN manual_review_queue mrq ON d.id = mrq.document_id
LEFT JOIN document_validation_results dvr ON d.id = dvr.document_id
GROUP BY o.id, o.name
ORDER BY pending_reviews DESC;

COMMENT ON VIEW manual_review_stats IS 'Manual review queue statistics per organization: pending count, severity breakdown, avg resolution time';

-- -----------------------------------------------------
-- 4.3 Top Failure Reasons
-- -----------------------------------------------------

CREATE OR REPLACE VIEW top_failure_reasons AS
SELECT 
    dvr.reason,
    COUNT(*) as occurrence_count,
    dvr.severity,
    dvr.message as typical_message,
    ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER (), 2) as percentage
FROM document_validation_results dvr
WHERE dvr.needs_manual_review = true
GROUP BY dvr.reason, dvr.severity, dvr.message
ORDER BY occurrence_count DESC;

COMMENT ON VIEW top_failure_reasons IS 'Top reasons for manual review - for identifying system improvement opportunities';

-- =====================================================
-- PART 5: ROW LEVEL SECURITY (RLS)
-- =====================================================

-- Enable RLS on new tables
ALTER TABLE ocr_processing_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_validation_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE manual_review_queue ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------
-- ocr_processing_logs Policies
-- -----------------------------------------------------

CREATE POLICY "ocr_logs_select" ON ocr_processing_logs
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM documents d
            JOIN organization_members om ON d.organization_id = om.organization_id
            WHERE d.id = ocr_processing_logs.document_id
            AND om.user_id = auth.uid()
        )
    );

CREATE POLICY "ocr_logs_insert" ON ocr_processing_logs
    FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM documents d
            JOIN organization_members om ON d.organization_id = om.organization_id
            WHERE d.id = ocr_processing_logs.document_id
            AND om.user_id = auth.uid()
        )
    );

-- -----------------------------------------------------
-- document_validation_results Policies
-- -----------------------------------------------------

CREATE POLICY "validation_results_select" ON document_validation_results
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM documents d
            JOIN organization_members om ON d.organization_id = om.organization_id
            WHERE d.id = document_validation_results.document_id
            AND om.user_id = auth.uid()
        )
    );

CREATE POLICY "validation_results_insert" ON document_validation_results
    FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM documents d
            JOIN organization_members om ON d.organization_id = om.organization_id
            WHERE d.id = document_validation_results.document_id
            AND om.user_id = auth.uid()
        )
    );

-- -----------------------------------------------------
-- manual_review_queue Policies
-- -----------------------------------------------------

CREATE POLICY "review_queue_select" ON manual_review_queue
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM documents d
            JOIN organization_members om ON d.organization_id = om.organization_id
            WHERE d.id = manual_review_queue.document_id
            AND om.user_id = auth.uid()
        )
    );

CREATE POLICY "review_queue_insert" ON manual_review_queue
    FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM documents d
            JOIN organization_members om ON d.organization_id = om.organization_id
            WHERE d.id = manual_review_queue.document_id
            AND om.user_id = auth.uid()
            AND om.role IN ('super_admin', 'org_admin', 'accountant')
        )
    );

CREATE POLICY "review_queue_update" ON manual_review_queue
    FOR UPDATE
    USING (
        EXISTS (
            SELECT 1 FROM documents d
            JOIN organization_members om ON d.organization_id = om.organization_id
            WHERE d.id = manual_review_queue.document_id
            AND om.user_id = auth.uid()
            AND (
                om.role IN ('super_admin', 'org_admin') OR
                manual_review_queue.assigned_to = auth.uid()
            )
        )
    );

-- =====================================================
-- PART 6: SAMPLE USAGE QUERIES
-- =====================================================

-- Example 1: Dashboard - Manual Review Queue with Priority
-- 
-- SELECT 
--     mrq.id,
--     d.original_filename,
--     dvr.severity as priority,
--     dvr.reason,
--     dvr.message,
--     mrq.status,
--     mrq.assigned_to,
--     mrq.created_at,
--     AGE(NOW(), mrq.created_at) as age
-- FROM manual_review_queue mrq
-- JOIN dokumenti d ON mrq.document_id = d.id
-- JOIN document_validation_results dvr ON mrq.document_id = dvr.document_id
-- WHERE mrq.status = 'pending'
--   AND d.organization_id = 'org-uuid'
-- ORDER BY 
--     CASE dvr.severity
--         WHEN 'CRITICAL' THEN 1
--         WHEN 'HIGH' THEN 2
--         WHEN 'MEDIUM' THEN 3
--         WHEN 'LOW' THEN 4
--     END,
--     mrq.created_at ASC;

-- Example 2: OCR Cost Analytics by Month
--
-- SELECT 
--     DATE_TRUNC('month', created_at) as month,
--     ocr_method,
--     COUNT(*) as documents_processed,
--     SUM(api_cost) as total_cost,
--     AVG(processing_duration_ms) as avg_duration_ms
-- FROM ocr_processing_logs
-- WHERE created_at >= '2025-01-01'
-- GROUP BY month, ocr_method
-- ORDER BY month DESC, total_cost DESC;

-- Example 3: Client Routing - Find by Account Number
--
-- SELECT * FROM find_client_by_account_number(
--     '540-000000000787106',  -- Account number from IZVOD
--     'org-uuid'              -- Organization ID
-- );

-- Example 4: Fallback Identification - Find by Email Domain
--
-- SELECT * FROM find_client_by_email_domain(
--     'restoran-montenegro.me',  -- Email domain from sender
--     'org-uuid'                 -- Organization ID
-- );

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================

-- Log migration success
DO $$
BEGIN
    RAISE NOTICE 'Migration 004 completed successfully';
    RAISE NOTICE 'New tables created: ocr_processing_logs, document_validation_results, manual_review_queue';
    RAISE NOTICE 'Updated tables: clients (account_numbers, email_domains), documents (cleanup)';
    RAISE NOTICE 'New functions: find_client_by_account_number, find_client_by_email_domain';
    RAISE NOTICE 'New views: ocr_performance_stats, manual_review_stats, top_failure_reasons';
END $$;

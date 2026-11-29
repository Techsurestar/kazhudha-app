-- Migration 012: Create feedback table, indexes, and RLS policies
CREATE TABLE IF NOT EXISTS public.feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- User Association (Supports authenticated players and guest players)
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    
    -- 1. Rating: 'poor' | 'fair' | 'okay' | 'good' | 'excellent'
    rating VARCHAR(20) NOT NULL 
        CHECK (rating IN ('poor', 'fair', 'okay', 'good', 'excellent')),
        
    -- Numeric score for easy analytical queries (AVG, distributions)
    rating_score SMALLINT NOT NULL 
        CHECK (rating_score BETWEEN 1 AND 5),
        
    -- 2. Category: 7 options matching the screen pills
    category VARCHAR(30) NOT NULL 
        CHECK (category IN (
            'gameplay',
            'design',
            'performance',
            'features',
            'bug',
            'suggestion',
            'other'
        )),
        
    -- 3. Comments (optional, max 500 characters)
    message VARCHAR(500),
    
    -- 4. Contact preference checkbox
    can_contact BOOLEAN NOT NULL DEFAULT true,
    contact_email VARCHAR(255),
    
    -- Operational / Triage Status
    status VARCHAR(20) NOT NULL DEFAULT 'NEW' 
        CHECK (status IN ('NEW', 'IN_REVIEW', 'RESOLVED', 'ARCHIVED')),
        
    -- Device & Environment Diagnostics (e.g. app version, browser, OS)
    client_meta JSONB DEFAULT '{}'::jsonb,
    
    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- Indexes for Dashboard & Reporting Queries
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_feedback_created_at 
    ON public.feedback(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_feedback_category 
    ON public.feedback(category);

CREATE INDEX IF NOT EXISTS idx_feedback_status 
    ON public.feedback(status);

CREATE INDEX IF NOT EXISTS idx_feedback_user_id 
    ON public.feedback(user_id) 
    WHERE user_id IS NOT NULL;

-- ============================================================================
-- Row Level Security (RLS) Policies
-- ============================================================================
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

-- 1. INSERT: Allow authenticated users to submit feedback
CREATE POLICY "Authenticated users can submit feedback"
ON public.feedback
FOR INSERT
TO authenticated
WITH CHECK (
    user_id IS NULL OR user_id = (SELECT auth.uid())
);

-- 2. INSERT: Allow anonymous / guest users to submit feedback
CREATE POLICY "Anonymous guest users can submit feedback"
ON public.feedback
FOR INSERT
TO anon
WITH CHECK (
    user_id IS NULL
);

-- 3. SELECT: Users can view their own feedback history
CREATE POLICY "Users can view their own feedback"
ON public.feedback
FOR SELECT
TO authenticated
USING (
    user_id = (SELECT auth.uid())
);

-- Note: Updates/Deletes are restricted to service_role (Admin dashboard)
-- Migration 016: Allow authenticated users to update their own username and avatar_url safely
-- Restricts column-level UPDATE privileges so protected stats (xp, coins, level, matches)
-- can only be modified by backend service_role or SECURITY DEFINER database functions.

REVOKE UPDATE ON public.profiles FROM authenticated, anon;
GRANT UPDATE (username, avatar_url, updated_at) ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
ON public.profiles
FOR UPDATE
TO authenticated
USING ((SELECT auth.uid()) = id)
WITH CHECK ((SELECT auth.uid()) = id);

CREATE TABLE IF NOT EXISTS app_23dc_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid() REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  plan TEXT NOT NULL DEFAULT 'free',
  subscription_status TEXT NOT NULL DEFAULT 'inactive',
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_23dc_billing_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  description TEXT,
  amount_cents INTEGER,
  currency TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_23dc_profiles_user_id ON app_23dc_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_app_23dc_billing_events_user_id ON app_23dc_billing_events(user_id);
CREATE INDEX IF NOT EXISTS idx_app_23dc_billing_events_created_at ON app_23dc_billing_events(created_at);

ALTER TABLE app_23dc_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_23dc_billing_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own profile" ON app_23dc_profiles;
CREATE POLICY "Users can view own profile" ON app_23dc_profiles
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON app_23dc_profiles;
CREATE POLICY "Users can update own profile" ON app_23dc_profiles
  FOR UPDATE USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can insert own profile" ON app_23dc_profiles;
CREATE POLICY "Users can insert own profile" ON app_23dc_profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can delete own profile" ON app_23dc_profiles;
CREATE POLICY "Users can delete own profile" ON app_23dc_profiles
  FOR DELETE USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can view own billing events" ON app_23dc_billing_events;
CREATE POLICY "Users can view own billing events" ON app_23dc_billing_events
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert billing events" ON app_23dc_billing_events;
CREATE POLICY "Users can insert billing events" ON app_23dc_billing_events
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own billing events" ON app_23dc_billing_events;
CREATE POLICY "Users can update own billing events" ON app_23dc_billing_events
  FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own billing events" ON app_23dc_billing_events;
CREATE POLICY "Users can delete own billing events" ON app_23dc_billing_events
  FOR DELETE USING (auth.uid() = user_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'app_23dc_profiles'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.app_23dc_profiles;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'app_23dc_billing_events'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.app_23dc_billing_events;
  END IF;
END $$;

-- Stripe webhook endpoint requires secure bucket for temporary state if needed, but not for file storage
-- No storage buckets required for core functionality
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS preferences jsonb NOT NULL
  DEFAULT '{"whatsapp": true, "email": false, "reminder": true, "weekly": true}'::jsonb;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_preferences_object_check
  CHECK (jsonb_typeof(preferences) = 'object');

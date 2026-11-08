-- D503: one shared "about me" profile per person, read by every role.
-- Table only; the one-time fill from role profiles ran in platform migration 0064.
CREATE TABLE IF NOT EXISTS public.user_profiles (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  display_name text,
  country char(2),
  city text,
  timezone text,
  languages jsonb NOT NULL DEFAULT '[]'::jsonb,
  about text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_profiles_display_name_check
    CHECK (display_name IS NULL OR char_length(display_name) BETWEEN 1 AND 120),
  CONSTRAINT user_profiles_country_check
    CHECK (country IS NULL OR country ~ '^[A-Z]{2}$'),
  CONSTRAINT user_profiles_city_check
    CHECK (city IS NULL OR char_length(city) BETWEEN 1 AND 120),
  CONSTRAINT user_profiles_timezone_check
    CHECK (timezone IS NULL OR char_length(timezone) BETWEEN 1 AND 64),
  CONSTRAINT user_profiles_languages_check
    CHECK (jsonb_typeof(languages) = 'array'),
  CONSTRAINT user_profiles_about_check
    CHECK (about IS NULL OR char_length(about) <= 1000)
);

SELECT public.enable_rls_deny_all('public.user_profiles');
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_profiles TO app_rw;

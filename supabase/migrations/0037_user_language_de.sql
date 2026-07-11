-- Extend allowed user languages to include German ('de').
ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_language_check;

ALTER TABLE public.users
  ADD CONSTRAINT users_language_check
  CHECK (language IN ('en', 'de', 'ru', 'uk'));

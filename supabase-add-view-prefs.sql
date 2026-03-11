-- Run this in Supabase SQL editor
ALTER TABLE user_ui_prefs
  ADD COLUMN IF NOT EXISTS view_prefs jsonb NOT NULL DEFAULT '{}'::jsonb;

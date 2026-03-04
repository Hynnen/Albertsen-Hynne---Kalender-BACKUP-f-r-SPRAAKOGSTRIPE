-- Run this in Supabase SQL editor
ALTER TABLE user_ui_prefs
  ADD COLUMN IF NOT EXISTS notification_prefs jsonb NOT NULL DEFAULT '{}'::jsonb;

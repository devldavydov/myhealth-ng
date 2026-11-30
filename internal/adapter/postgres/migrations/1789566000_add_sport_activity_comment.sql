-- +goose Up
ALTER TABLE sport_activity
ADD COLUMN IF NOT EXISTS comment TEXT NOT NULL DEFAULT '';

-- +goose Down
ALTER TABLE sport_activity
DROP COLUMN IF EXISTS comment;

-- +goose Up
ALTER TABLE user_settings
    ADD COLUMN basketball_time_of_day TEXT NOT NULL DEFAULT 'random'
    CHECK (basketball_time_of_day IN ('day', 'evening', 'night', 'random'));

-- +goose Down
ALTER TABLE user_settings
    DROP COLUMN basketball_time_of_day;

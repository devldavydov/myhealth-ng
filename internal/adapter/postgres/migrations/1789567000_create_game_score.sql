-- +goose Up
CREATE TABLE IF NOT EXISTS game_score (
    user_id   TEXT        NOT NULL,
    game      TEXT        NOT NULL,
    best_score INTEGER    NOT NULL CHECK (best_score BETWEEN 0 AND 1000000),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, game)
);

-- +goose Down
DROP TABLE IF EXISTS game_score;

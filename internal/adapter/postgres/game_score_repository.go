package postgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/devldavydov/myhealth-ng/internal/entity"
)

type GameScoreRepository struct {
	db *sql.DB
}

func NewGameScoreRepository(db *sql.DB) *GameScoreRepository {
	return &GameScoreRepository{db: db}
}

func (repository *GameScoreRepository) Get(ctx context.Context, userID, game string) (*entity.GameScore, error) {
	item, err := scanGameScore(repository.db.QueryRowContext(ctx, `
SELECT game, best_score, updated_at
FROM game_score
WHERE user_id = $1 AND game = $2`, userID, game))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("get game score: %w", err)
	}
	return &item, nil
}

func (repository *GameScoreRepository) SaveBest(ctx context.Context, userID string, score entity.GameScore) (entity.GameScore, error) {
	item, err := scanGameScore(repository.db.QueryRowContext(ctx, `
INSERT INTO game_score (user_id, game, best_score)
VALUES ($1, $2, $3)
ON CONFLICT (user_id, game) DO UPDATE SET
    best_score = GREATEST(game_score.best_score, EXCLUDED.best_score),
    updated_at = CASE
        WHEN EXCLUDED.best_score > game_score.best_score THEN CURRENT_TIMESTAMP
        ELSE game_score.updated_at
    END
RETURNING game, best_score, updated_at`, userID, score.Game, score.BestScore))
	if err != nil {
		return entity.GameScore{}, fmt.Errorf("save game score: %w", err)
	}
	return item, nil
}

func (repository *GameScoreRepository) Delete(ctx context.Context, userID, game string) error {
	if _, err := repository.db.ExecContext(ctx, `DELETE FROM game_score WHERE user_id = $1 AND game = $2`, userID, game); err != nil {
		return fmt.Errorf("delete game score: %w", err)
	}
	return nil
}

func scanGameScore(row scanner) (entity.GameScore, error) {
	var item entity.GameScore
	err := row.Scan(&item.Game, &item.BestScore, &item.UpdatedAt)
	return item, err
}

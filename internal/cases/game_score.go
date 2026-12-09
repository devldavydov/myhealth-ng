package cases

import (
	"context"
	"strings"

	"github.com/devldavydov/myhealth-ng/internal/entity"
	"github.com/devldavydov/myhealth-ng/internal/port"
)

const maxGameScore = 1_000_000

type GameScore struct {
	repository port.GameScoreRepository
}

func NewGameScore(repository port.GameScoreRepository) *GameScore {
	return &GameScore{repository: repository}
}

func (gameScore *GameScore) Get(ctx context.Context, userID, game string) (*entity.GameScore, error) {
	userID, game, err := validateGameScore(userID, game, 0, false)
	if err != nil {
		return nil, err
	}
	return gameScore.repository.Get(ctx, userID, game)
}

func (gameScore *GameScore) SaveBest(ctx context.Context, userID string, score entity.GameScore) (entity.GameScore, error) {
	userID, game, err := validateGameScore(userID, score.Game, score.BestScore, true)
	if err != nil {
		return entity.GameScore{}, err
	}
	score.Game = game
	return gameScore.repository.SaveBest(ctx, userID, score)
}

func (gameScore *GameScore) Delete(ctx context.Context, userID, game string) error {
	userID, game, err := validateGameScore(userID, game, 0, false)
	if err != nil {
		return err
	}
	return gameScore.repository.Delete(ctx, userID, game)
}

func validateGameScore(userID, game string, score int, validateScore bool) (string, string, error) {
	userID = strings.TrimSpace(userID)
	game = strings.TrimSpace(game)
	details := make(map[string][]string)
	validateUserID(details, userID)
	if game != entity.GameBasketball {
		details["game"] = []string{"Неизвестная игра"}
	}
	if validateScore && (score < 0 || score > maxGameScore) {
		details["score"] = []string{"Очки должны быть целым числом от 0 до 1000000"}
	}
	if len(details) > 0 {
		return "", "", &entity.ValidationError{Fields: details}
	}
	return userID, game, nil
}

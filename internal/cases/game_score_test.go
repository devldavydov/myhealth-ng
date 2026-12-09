package cases

import (
	"context"
	"testing"

	"github.com/devldavydov/myhealth-ng/internal/entity"
)

type gameScoreRepositoryStub struct {
	userID string
	game   string
	saved  entity.GameScore
}

func (stub *gameScoreRepositoryStub) Delete(_ context.Context, userID, game string) error {
	stub.userID, stub.game = userID, game
	return nil
}

func (stub *gameScoreRepositoryStub) Get(_ context.Context, userID, game string) (*entity.GameScore, error) {
	stub.userID, stub.game = userID, game
	return nil, nil
}

func (stub *gameScoreRepositoryStub) SaveBest(_ context.Context, userID string, score entity.GameScore) (entity.GameScore, error) {
	stub.userID, stub.saved = userID, score
	return score, nil
}

func TestGameScoreValidatesAndNormalizes(t *testing.T) {
	repository := &gameScoreRepositoryStub{}
	useCases := NewGameScore(repository)
	if _, err := useCases.Get(context.Background(), " user-1 ", " basketball "); err != nil {
		t.Fatal(err)
	}
	if repository.userID != "user-1" || repository.game != entity.GameBasketball {
		t.Fatalf("user=%q game=%q", repository.userID, repository.game)
	}
	if _, err := useCases.SaveBest(context.Background(), "user-1", entity.GameScore{Game: entity.GameBasketball, BestScore: 42}); err != nil {
		t.Fatal(err)
	}
	if repository.saved.BestScore != 42 {
		t.Fatalf("saved=%+v", repository.saved)
	}
	if err := useCases.Delete(context.Background(), " user-1 ", " basketball "); err != nil {
		t.Fatal(err)
	}
	if repository.userID != "user-1" || repository.game != entity.GameBasketball {
		t.Fatalf("delete user=%q game=%q", repository.userID, repository.game)
	}
}

func TestGameScoreRejectsInvalidData(t *testing.T) {
	useCases := NewGameScore(&gameScoreRepositoryStub{})
	for _, score := range []entity.GameScore{
		{Game: "unknown", BestScore: 1},
		{Game: entity.GameBasketball, BestScore: -1},
		{Game: entity.GameBasketball, BestScore: maxGameScore + 1},
	} {
		if _, err := useCases.SaveBest(context.Background(), "user-1", score); err == nil {
			t.Fatalf("score=%+v must be rejected", score)
		}
	}
	if _, err := useCases.Get(context.Background(), " ", entity.GameBasketball); err == nil {
		t.Fatal("missing user must be rejected")
	}
}

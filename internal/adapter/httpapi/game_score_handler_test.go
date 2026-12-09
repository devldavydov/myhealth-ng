package httpapi_test

import (
	"context"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/devldavydov/myhealth-ng/internal/adapter/httpapi"
	"github.com/devldavydov/myhealth-ng/internal/entity"
)

type gameScoreUseCasesStub struct {
	userID string
	game   string
	item   *entity.GameScore
	saved  entity.GameScore
	err    error
}

func (stub *gameScoreUseCasesStub) Delete(_ context.Context, userID, game string) error {
	stub.userID, stub.game = userID, game
	return stub.err
}

func (stub *gameScoreUseCasesStub) Get(_ context.Context, userID, game string) (*entity.GameScore, error) {
	stub.userID, stub.game = userID, game
	return stub.item, stub.err
}

func (stub *gameScoreUseCasesStub) SaveBest(_ context.Context, userID string, score entity.GameScore) (entity.GameScore, error) {
	stub.userID, stub.saved = userID, score
	if stub.item != nil {
		return *stub.item, stub.err
	}
	return score, stub.err
}

func gameScoreRouter(stub *gameScoreUseCasesStub) http.Handler {
	return httpapi.NewRouterWithSportDashboardAndGames(
		&foodUseCasesStub{}, &weightUseCasesStub{}, &bundleUseCasesStub{}, &settingsUseCasesStub{},
		&journalUseCasesStub{}, &activeCaloriesUseCasesStub{}, nil, nil, nil, stub, httpapi.Options{},
	)
}

func TestGameScoreRoutesUseCurrentUser(t *testing.T) {
	updatedAt := time.Date(2026, time.December, 9, 12, 0, 0, 0, time.UTC)
	stub := &gameScoreUseCasesStub{item: &entity.GameScore{Game: entity.GameBasketball, BestScore: 24, UpdatedAt: updatedAt}}
	router := gameScoreRouter(stub)

	loaded := request(router, http.MethodGet, "/api/game-score/basketball", "")
	if loaded.Code != http.StatusOK || stub.userID != "00000000-0000-4000-8000-000000000000" || stub.game != entity.GameBasketball || !strings.Contains(loaded.Body.String(), `"bestScore":24`) {
		t.Fatalf("get status=%d stub=%+v body=%s", loaded.Code, stub, loaded.Body)
	}
	saved := request(router, http.MethodPut, "/api/game-score/basketball", `{"score":18}`)
	if saved.Code != http.StatusOK || stub.saved.Game != entity.GameBasketball || stub.saved.BestScore != 18 {
		t.Fatalf("save status=%d stub=%+v body=%s", saved.Code, stub, saved.Body)
	}
	deleted := request(router, http.MethodDelete, "/api/game-score/basketball", "")
	if deleted.Code != http.StatusNoContent || stub.userID != "00000000-0000-4000-8000-000000000000" || stub.game != entity.GameBasketball {
		t.Fatalf("delete status=%d stub=%+v body=%s", deleted.Code, stub, deleted.Body)
	}
}

func TestGameScoreRouteValidatesBodyAndAllowsEmptyScore(t *testing.T) {
	empty := request(gameScoreRouter(&gameScoreUseCasesStub{}), http.MethodGet, "/api/game-score/basketball", "")
	if empty.Code != http.StatusOK || !strings.Contains(empty.Body.String(), `"data":null`) {
		t.Fatalf("empty status=%d body=%s", empty.Code, empty.Body)
	}
	for _, body := range []string{`{}`, `{"score":null}`, `{"score":"wrong"}`, `{"score":1,"extra":true}`} {
		response := request(gameScoreRouter(&gameScoreUseCasesStub{}), http.MethodPut, "/api/game-score/basketball", body)
		if response.Code != http.StatusBadRequest {
			t.Fatalf("body=%s status=%d response=%s", body, response.Code, response.Body)
		}
	}
}

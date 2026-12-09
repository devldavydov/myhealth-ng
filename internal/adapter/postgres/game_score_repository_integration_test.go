package postgres

import (
	"context"
	"database/sql"
	"os"
	"testing"

	_ "github.com/jackc/pgx/v5/stdlib"

	"github.com/devldavydov/myhealth-ng/internal/entity"
)

func TestGameScoreRepositoryWithPostgres(t *testing.T) {
	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("set TEST_DATABASE_URL to run PostgreSQL integration tests")
	}
	db, err := sql.Open("pgx", databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	if err := db.PingContext(ctx); err != nil {
		_ = db.Close()
		t.Fatal(err)
	}
	if err := Migrate(ctx, db); err != nil {
		_ = db.Close()
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = db.ExecContext(context.Background(), "TRUNCATE game_score")
		_ = db.Close()
	})
	if _, err := db.ExecContext(ctx, "TRUNCATE game_score"); err != nil {
		t.Fatal(err)
	}

	repository := NewGameScoreRepository(db)
	if missing, err := repository.Get(ctx, "user-a", entity.GameBasketball); err != nil || missing != nil {
		t.Fatalf("missing=%+v err=%v", missing, err)
	}
	first, err := repository.SaveBest(ctx, "user-a", entity.GameScore{Game: entity.GameBasketball, BestScore: 12})
	if err != nil || first.BestScore != 12 {
		t.Fatalf("first=%+v err=%v", first, err)
	}
	lower, err := repository.SaveBest(ctx, "user-a", entity.GameScore{Game: entity.GameBasketball, BestScore: 8})
	if err != nil || lower.BestScore != 12 {
		t.Fatalf("lower score replaced record: score=%+v err=%v", lower, err)
	}
	higher, err := repository.SaveBest(ctx, "user-a", entity.GameScore{Game: entity.GameBasketball, BestScore: 21})
	if err != nil || higher.BestScore != 21 {
		t.Fatalf("higher=%+v err=%v", higher, err)
	}
	if _, err := repository.SaveBest(ctx, "user-b", entity.GameScore{Game: entity.GameBasketball, BestScore: 5}); err != nil {
		t.Fatal(err)
	}
	userB, err := repository.Get(ctx, "user-b", entity.GameBasketball)
	if err != nil || userB == nil || userB.BestScore != 5 {
		t.Fatalf("user B=%+v err=%v", userB, err)
	}
	if err := repository.Delete(ctx, "user-a", entity.GameBasketball); err != nil {
		t.Fatal(err)
	}
	if deleted, err := repository.Get(ctx, "user-a", entity.GameBasketball); err != nil || deleted != nil {
		t.Fatalf("deleted=%+v err=%v", deleted, err)
	}
	userB, err = repository.Get(ctx, "user-b", entity.GameBasketball)
	if err != nil || userB == nil {
		t.Fatalf("deleting user A affected user B: item=%+v err=%v", userB, err)
	}
}

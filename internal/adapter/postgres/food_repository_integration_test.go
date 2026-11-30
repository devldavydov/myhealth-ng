package postgres

import (
	"context"
	"database/sql"
	"errors"
	"math"
	"os"
	"testing"

	_ "github.com/jackc/pgx/v5/stdlib"

	"github.com/devldavydov/myhealth-ng/internal/entity"
	"github.com/devldavydov/myhealth-ng/internal/port"
)

func TestFoodRepositoryWithPostgres(t *testing.T) {
	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("set TEST_DATABASE_URL to run PostgreSQL integration tests")
	}
	db, err := sql.Open("pgx", databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = db.ExecContext(context.Background(), "TRUNCATE journal, bundle_item, bundle, food")
		_ = db.Close()
	})
	ctx := context.Background()
	if err := db.PingContext(ctx); err != nil {
		t.Fatal(err)
	}
	if err := Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	if err := Migrate(ctx, db); err != nil {
		t.Fatalf("second migration run must be idempotent: %v", err)
	}
	if _, err := db.ExecContext(ctx, "TRUNCATE journal, bundle_item, bundle, food"); err != nil {
		t.Fatal(err)
	}
	repository := NewFoodRepository(db)
	banana := entity.Food{
		Key: "3f67c05f-7c9e-4cb5-b26a-f9ce5b065865", Name: "Банан", Brand: "Фрукты 100%",
		Cal100: 89, Prot100: 1.1, Fat100: .3, Carb100: 22.8, Comment: "Спелый",
	}
	apple := entity.Food{
		Key: "c39dbf56-73ce-4630-b86c-a08c313eab75", Name: "яблоко", Brand: "Сад_1",
		Cal100: 52, Prot100: .3, Fat100: .2, Carb100: 14,
	}
	for _, item := range []entity.Food{banana, apple} {
		if _, err := repository.Create(ctx, item); err != nil {
			t.Fatal(err)
		}
	}

	items, err := repository.List(ctx, entity.PageRequest{Page: 1, PageSize: 10})
	if err != nil {
		t.Fatal(err)
	}
	if len(items.Items) != 2 || items.Items[0].Name != "Банан" || items.Items[1].Name != "яблоко" || items.Total != 2 || items.TotalPages != 1 {
		t.Fatalf("unexpected order: %+v", items)
	}
	outOfRange, err := repository.List(ctx, entity.PageRequest{Page: 2, PageSize: 10})
	if err != nil || len(outOfRange.Items) != 0 || outOfRange.Page != 2 || outOfRange.Total != 2 || outOfRange.TotalPages != 1 {
		t.Fatalf("out-of-range page = %+v, err=%v", outOfRange, err)
	}
	percentMatches, err := repository.List(ctx, entity.PageRequest{Query: "100%", Page: 1, PageSize: 10})
	if err != nil || len(percentMatches.Items) != 1 || percentMatches.Items[0].Key != banana.Key || percentMatches.Total != 1 {
		t.Fatalf("literal percent search = %+v, err=%v", percentMatches, err)
	}
	underscoreMatches, err := repository.List(ctx, entity.PageRequest{Query: "_1", Page: 1, PageSize: 10})
	if err != nil || len(underscoreMatches.Items) != 1 || underscoreMatches.Items[0].Key != apple.Key {
		t.Fatalf("literal underscore search = %+v, err=%v", underscoreMatches, err)
	}
	keyMatches, err := repository.List(ctx, entity.PageRequest{Query: "3f67c05f", Page: 1, PageSize: 10})
	if err != nil || len(keyMatches.Items) != 0 {
		t.Fatalf("key search = %+v, err=%v", keyMatches, err)
	}
	injectionMatches, err := repository.List(ctx, entity.PageRequest{Query: "%' OR true --", Page: 1, PageSize: 10})
	if err != nil || len(injectionMatches.Items) != 0 {
		t.Fatalf("injection-like search = %+v, err=%v", injectionMatches, err)
	}

	updated, err := repository.Update(ctx, banana.Key, entity.FoodData{
		Name: "Банан мини", Brand: banana.Brand, Cal100: 90,
		Prot100: 1.2, Fat100: .4, Carb100: 23, Comment: banana.Comment,
	})
	if err != nil || updated.Name != "Банан мини" || math.Abs(updated.Prot100-1.2) > .0001 {
		t.Fatalf("updated=%+v err=%v", updated, err)
	}
	loaded, err := repository.Get(ctx, "user-a", banana.Key)
	if err != nil || loaded.Food.Name != updated.Name || loaded.Statistics == nil || loaded.Statistics.TotalWeight != 0 || loaded.Statistics.AveragePortionWeight != nil || len(loaded.Statistics.RecentConsumptions) != 0 {
		t.Fatalf("loaded=%+v err=%v", loaded, err)
	}
	if _, err := db.ExecContext(ctx, `INSERT INTO journal (user_id, dt, meal, food_key, food_weight) VALUES
        ('user-a', '2026-01-02', 'завтрак', $1, 200),
        ('user-a', '2026-01-04', 'ужин', $1, 300),
		('user-a', '2026-01-05', 'завтрак', $1, 100),
		('user-a', '2026-01-05', 'обед', $1, 150),
		('user-a', '2026-01-06', 'полдник', $1, 250),
		('user-a', '2026-01-07', 'ужин', $1, 400),
        ('user-b', '2026-01-01', 'обед', $1, 9000)`, banana.Key); err != nil {
		t.Fatal(err)
	}
	loaded, err = repository.Get(ctx, "user-a", banana.Key)
	if err != nil || loaded.Statistics == nil || loaded.Statistics.TotalWeight != 1400 || loaded.Statistics.AveragePortionWeight == nil || math.Abs(*loaded.Statistics.AveragePortionWeight-233.333333) > .0001 {
		t.Fatalf("statistics=%+v err=%v", loaded.Statistics, err)
	}
	recent := loaded.Statistics.RecentConsumptions
	if len(recent) != 5 || recent[0].DT.Day() != 7 || recent[0].Weight != 400 || recent[2].DT.Day() != 5 || recent[2].Weight != 150 || recent[3].DT.Day() != 5 || recent[3].Weight != 100 || recent[4].DT.Day() != 4 {
		t.Fatalf("recent consumptions=%+v", recent)
	}
	special := entity.Food{Key: "00000000-0000-4000-8000-000000000001", Name: entity.FoodStatisticsExcludedName}
	if _, err := repository.Create(ctx, special); err != nil {
		t.Fatal(err)
	}
	if _, err := db.ExecContext(ctx, `INSERT INTO journal (user_id, dt, meal, food_key, food_weight) VALUES ('user-a', '2026-01-03', 'обед', $1, 1000)`, special.Key); err != nil {
		t.Fatal(err)
	}
	specialDetails, err := repository.Get(ctx, "user-a", special.Key)
	if err != nil || specialDetails.Statistics != nil {
		t.Fatalf("special food statistics=%+v err=%v", specialDetails.Statistics, err)
	}
	if _, err := db.ExecContext(ctx, `DELETE FROM journal WHERE food_key = $1`, banana.Key); err != nil {
		t.Fatal(err)
	}
	if err := repository.Delete(ctx, banana.Key); err != nil {
		t.Fatal(err)
	}
	if _, err := repository.Get(ctx, "user-a", banana.Key); !errors.Is(err, port.ErrFoodNotFound) {
		t.Fatalf("get deleted error=%v", err)
	}
	if err := repository.Delete(ctx, banana.Key); !errors.Is(err, port.ErrFoodNotFound) {
		t.Fatalf("delete missing error=%v", err)
	}
	if _, err := repository.Create(ctx, apple); !errors.Is(err, port.ErrFoodConflict) {
		t.Fatalf("duplicate error=%v", err)
	}
}

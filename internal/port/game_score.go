package port

import (
	"context"

	"github.com/devldavydov/myhealth-ng/internal/entity"
)

type GameScoreRepository interface {
	Get(context.Context, string, string) (*entity.GameScore, error)
	SaveBest(context.Context, string, entity.GameScore) (entity.GameScore, error)
	Delete(context.Context, string, string) error
}

type GameScoreUseCases interface {
	Get(context.Context, string, string) (*entity.GameScore, error)
	SaveBest(context.Context, string, entity.GameScore) (entity.GameScore, error)
	Delete(context.Context, string, string) error
}

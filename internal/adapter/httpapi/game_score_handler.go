package httpapi

import (
	"errors"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/devldavydov/myhealth-ng/internal/entity"
	"github.com/devldavydov/myhealth-ng/internal/port"
)

type gameScoreHandler struct {
	gameScore port.GameScoreUseCases
}

type gameScoreRequest struct {
	Score *int `json:"score"`
}

type gameScoreResponse struct {
	Game      string `json:"game"`
	BestScore int    `json:"bestScore"`
	UpdatedAt string `json:"updatedAt"`
}

func newGameScoreHandler(gameScore port.GameScoreUseCases) *gameScoreHandler {
	return &gameScoreHandler{gameScore: gameScore}
}

func (handler *gameScoreHandler) get(ctx *gin.Context) {
	item, err := handler.gameScore.Get(ctx.Request.Context(), currentUserID(ctx), ctx.Param("game"))
	if err != nil {
		respondGameScoreError(ctx, err)
		return
	}
	if item == nil {
		ctx.JSON(http.StatusOK, gin.H{"data": nil})
		return
	}
	ctx.JSON(http.StatusOK, gin.H{"data": toGameScoreResponse(*item)})
}

func (handler *gameScoreHandler) save(ctx *gin.Context) {
	var payload gameScoreRequest
	if err := decodeJSON(ctx, &payload); err != nil {
		respondGameScoreError(ctx, err)
		return
	}
	if payload.Score == nil {
		respondGameScoreError(ctx, &entity.ValidationError{Fields: map[string][]string{
			"score": {"Поле обязательно"},
		}})
		return
	}
	item, err := handler.gameScore.SaveBest(ctx.Request.Context(), currentUserID(ctx), entity.GameScore{
		Game: ctx.Param("game"), BestScore: *payload.Score,
	})
	if err != nil {
		respondGameScoreError(ctx, err)
		return
	}
	ctx.JSON(http.StatusOK, gin.H{"data": toGameScoreResponse(item)})
}

func (handler *gameScoreHandler) delete(ctx *gin.Context) {
	if err := handler.gameScore.Delete(ctx.Request.Context(), currentUserID(ctx), ctx.Param("game")); err != nil {
		respondGameScoreError(ctx, err)
		return
	}
	ctx.Status(http.StatusNoContent)
}

func respondGameScoreError(ctx *gin.Context, err error) {
	var validationError *entity.ValidationError
	if errors.As(err, &validationError) {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Некорректный результат игры", "details": validationError.Fields})
		return
	}
	_ = ctx.Error(err)
	ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Внутренняя ошибка сервера"})
}

func toGameScoreResponse(item entity.GameScore) gameScoreResponse {
	return gameScoreResponse{
		Game: item.Game, BestScore: item.BestScore, UpdatedAt: item.UpdatedAt.UTC().Format(time.RFC3339),
	}
}

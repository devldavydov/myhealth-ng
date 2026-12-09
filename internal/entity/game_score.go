package entity

import "time"

const GameBasketball = "basketball"

type GameScore struct {
	Game      string
	BestScore int
	UpdatedAt time.Time
}

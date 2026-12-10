package entity

type BasketballTimeOfDay string

const (
	BasketballTimeDay     BasketballTimeOfDay = "day"
	BasketballTimeEvening BasketballTimeOfDay = "evening"
	BasketballTimeNight   BasketballTimeOfDay = "night"
	BasketballTimeRandom  BasketballTimeOfDay = "random"
)

type UserSettings struct {
	DefaultDailyCalorieLimit int
	BasketballTimeOfDay      BasketballTimeOfDay
}

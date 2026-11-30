package httpapi

import (
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/devldavydov/myhealth-ng/internal/entity"
)

func TestDecodeSportActivityComment(t *testing.T) {
	for _, test := range []struct {
		name    string
		body    string
		comment string
	}{
		{name: "provided", body: `{"dt":"2026-09-18","sportKey":"run","sets":[5],"comment":"Тяжело"}`, comment: "Тяжело"},
		{name: "omitted", body: `{"dt":"2026-09-18","sportKey":"run","sets":[5]}`, comment: ""},
	} {
		t.Run(test.name, func(t *testing.T) {
			ctx, _ := gin.CreateTestContext(httptest.NewRecorder())
			ctx.Request = httptest.NewRequest("POST", "/api/sport-activity", strings.NewReader(test.body))
			ctx.Request.Header.Set("Content-Type", "application/json")
			data, err := decodeSportActivity(ctx)
			if err != nil || data.Comment != test.comment {
				t.Fatalf("data=%+v err=%v", data, err)
			}
		})
	}
}

func TestSportActivityResponseIncludesComment(t *testing.T) {
	response := toSportActivityResponse(entity.SportActivity{
		DT: time.Date(2026, time.September, 18, 0, 0, 0, 0, time.UTC), Comment: "Тяжело",
	})
	if response.Comment != "Тяжело" || response.DT != "2026-09-18" {
		t.Fatalf("response=%+v", response)
	}
}

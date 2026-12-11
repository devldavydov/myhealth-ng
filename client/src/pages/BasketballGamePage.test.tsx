import { StrictMode } from "react";
import { act, cleanup, createEvent, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BasketballGamePage, basketballFlightTop, basketballSceneForTimeOfDay, basketballSceneFromRandom, basketballShotOutcome, calculateBasketballShot, formatBasketballPoints } from "./BasketballGamePage";

function response(body: unknown) {
  return { ok: true, json: async () => body };
}

afterEach(() => {
  cleanup();
  window.localStorage.removeItem("myhealth:basketball-sound");
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Баскетбольные броски", () => {
  it("оценивает направление и силу броска", () => {
    expect(calculateBasketballShot(50, 70, 50)).toEqual({ made: true, points: 3 });
    expect(calculateBasketballShot(55, 78, 50)).toEqual({ made: true, points: 2 });
    expect(calculateBasketballShot(70, 70, 50)).toEqual({ made: false, points: 0 });
    expect(calculateBasketballShot(50, 30, 50)).toEqual({ made: false, points: 0 });
    expect(basketballFlightTop(70, true)).toBe(16.5);
    expect(basketballFlightTop(58, false)).toBe(16.5);
    expect(basketballFlightTop(82, false)).toBe(16.5);
    expect(basketballFlightTop(30, false)).toBeGreaterThan(16.5);
    expect(basketballFlightTop(100, false)).toBeLessThan(16.5);
    expect(basketballShotOutcome(50, 70, 50, true)).toBe("made");
    expect(basketballShotOutcome(59, 70, 50, false)).toBe("rim");
    expect(basketballShotOutcome(57, 90, 50, false)).toBe("backboard");
    expect(basketballShotOutcome(50, 40, 50, false)).toBe("short");
    expect(basketballShotOutcome(75, 70, 50, false)).toBe("wide");
    expect(formatBasketballPoints(0)).toBe("0 очков");
    expect(formatBasketballPoints(1)).toBe("1 очко");
    expect(formatBasketballPoints(2)).toBe("2 очка");
    expect(formatBasketballPoints(4)).toBe("4 очка");
    expect(formatBasketballPoints(5)).toBe("5 очков");
    expect(formatBasketballPoints(11)).toBe("11 очков");
    expect(formatBasketballPoints(14)).toBe("14 очков");
    expect(formatBasketballPoints(21)).toBe("21 очко");
    expect(formatBasketballPoints(42)).toBe("42 очка");
    expect(basketballSceneFromRandom(0)).toBe("sunset");
    expect(basketballSceneFromRandom(0.34)).toBe("day");
    expect(basketballSceneFromRandom(0.67)).toBe("night");
    expect(basketballSceneForTimeOfDay("day", 0.99)).toBe("day");
    expect(basketballSceneForTimeOfDay("evening", 0.99)).toBe("sunset");
    expect(basketballSceneForTimeOfDay("night", 0)).toBe("night");
    expect(basketballSceneForTimeOfDay("random", 0.99)).toBe("night");
  });

  it("разворачивает игрока к кольцу и держит мяч у поднятой руки", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ data: null })));
    vi.spyOn(Math, "random").mockReturnValue(0);
    render(<BasketballGamePage />);

    await screen.findByRole("button", { name: "Начать игру" });
    expect(document.querySelector(".basketball-player")).toHaveClass("facing-right");
    expect(document.querySelector(".basketball-player img")).toHaveAttribute("src", "/game-assets/player-23.webp");
    fireEvent.click(screen.getByRole("button", { name: "Начать игру" }));

    expect(document.querySelector(".basketball-player")).toHaveClass("facing-left");
    expect(document.querySelector(".basketball-player img")).toHaveAttribute("src", "/game-assets/player-23-left.webp");
    expect(document.querySelector<HTMLElement>(".basketball-ball")?.style.getPropertyValue("--shot-start-x")).toBe("44%");
  });

  it("случайно выбирает окружение при старте матча", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ data: null })));
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    render(<BasketballGamePage />);

    fireEvent.click(await screen.findByRole("button", { name: "Начать игру" }));
    expect(screen.getByLabelText("Игровая площадка")).toHaveClass("scene-night");
    expect(document.querySelectorAll(".court-lamp")).toHaveLength(2);
    expect(document.querySelector(".court-atmosphere")).toBeInTheDocument();
    expect(document.querySelector(".court-scenery-foreground")).toBeInTheDocument();
    expect(document.querySelectorAll(".court-stars i")).toHaveLength(8);
    expect(document.querySelectorAll(".court-night-motes i")).toHaveLength(5);
  });

  it("сохраняет настройку звука на устройстве", async () => {
    window.localStorage.setItem("myhealth:basketball-sound", "off");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ data: null })));
    render(<BasketballGamePage />);

    const sound = await screen.findByRole("button", { name: "Включить звук игры" });
    expect(sound).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(sound);
    expect(screen.getByRole("button", { name: "Выключить звук игры" })).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem("myhealth:basketball-sound")).toBe("on");
  });

  it("использует выбранное в настройках время суток", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (input: string) => {
      if (input === "/api/settings") return response({ data: { defaultDailyCalorieLimit: 2000, basketballTimeOfDay: "day" } });
      return response({ data: null });
    }));
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    render(<BasketballGamePage />);

    await waitFor(() => expect(screen.getByLabelText("Игровая площадка")).toHaveClass("scene-day"));
    fireEvent.click(screen.getByRole("button", { name: "Начать игру" }));
    expect(screen.getByLabelText("Игровая площадка")).toHaveClass("scene-day");
  });

  it("играет одной кнопкой и сохраняет результат после 60 секунд", async () => {
    let savedScore: number | undefined;
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (input: string, init?: RequestInit) => {
      if (input === "/api/game-score/basketball" && init?.method === "PUT") {
        savedScore = (JSON.parse(String(init.body)) as { score: number }).score;
        return response({ data: { game: "basketball", bestScore: savedScore, updatedAt: "2026-12-09T12:00:00Z" } });
      }
      return response({ data: { game: "basketball", bestScore: 0, updatedAt: "2026-12-09T12:00:00Z" } });
    }));
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    render(<StrictMode><BasketballGamePage /></StrictMode>);

    await waitFor(() => expect(screen.getByText("Рекорд").nextElementSibling).toHaveTextContent("0"));
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: "Начать игру" }));
    const control = screen.getByRole("button", { name: "Зафиксировать направление" });
    control.focus();
    const repeatedButtonSpace = createEvent.keyDown(control, { code: "Space", repeat: true });
    fireEvent(control, repeatedButtonSpace);
    expect(repeatedButtonSpace.defaultPrevented).toBe(true);
    fireEvent.click(control);
    fireEvent.keyDown(window, { code: "Space", repeat: true });
    fireEvent.keyDown(window, { code: "Space", repeat: true });
    expect(screen.getByText("Броски").nextElementSibling).toHaveTextContent("0");
    await act(async () => { vi.advanceTimersByTime(690); });
    fireEvent.click(screen.getByRole("button", { name: "Бросить" }));
    fireEvent.keyDown(window, { code: "Space", repeat: true });
    fireEvent.keyDown(window, { code: "Space", repeat: true });

    expect(document.querySelector(".basketball-message")).toHaveTextContent("Мяч летит…");
    expect(screen.getByText("Броски").nextElementSibling).toHaveTextContent("1");
    expect(screen.getByText("Очки").nextElementSibling).toHaveTextContent("0");
    await act(async () => { vi.advanceTimersByTime(959); });
    expect(screen.getByText("Очки").nextElementSibling).toHaveTextContent("0");
    await act(async () => { vi.advanceTimersByTime(1); });
    expect(screen.getByText("Попадание! +3")).toBeInTheDocument();
    expect(within(screen.getByLabelText("Результат игры")).getByText("3")).toBeInTheDocument();
    await act(async () => { vi.advanceTimersByTime(2_000); });
    expect(screen.getByText("Очки").nextElementSibling).toHaveTextContent("3");
    fireEvent.click(screen.getByRole("button", { name: "Отладка" }));
    const debugDialog = screen.getByRole("dialog", { name: "Баскетбольные броски" });
    const debugContents = within(debugDialog).getByLabelText("Журнал отладки игры").textContent ?? "";
    expect(debugContents.match(/score credited/g)).toHaveLength(1);
    fireEvent.click(within(debugDialog).getByRole("button", { name: "Закрыть" }));
    await act(async () => {
      vi.advanceTimersByTime(60_000);
      await Promise.resolve();
    });
    expect(savedScore).toBe(3);
    expect(screen.getByRole("button", { name: "Играть ещё" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Новый рекорд!");
    expect(document.querySelector(".basketball-message")).toHaveTextContent("Матч окончен: 3 очка");
  });

  it("сбрасывает сохранённый рекорд после подтверждения", async () => {
    const fetchMock = vi.fn().mockImplementation(async (_input: string, init?: RequestInit) => {
      if (init?.method === "DELETE") return response(null);
      return response({ data: { game: "basketball", bestScore: 14, updatedAt: "2026-12-09T12:00:00Z" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<BasketballGamePage />);

    expect(await screen.findByText("14")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Сбросить рекорд" }));
    const dialog = screen.getByRole("dialog", { name: "Сбросить рекорд?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Сбросить" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/game-score/basketball", { method: "DELETE" }));
    expect(screen.getByText("Рекорд").nextElementSibling).toHaveTextContent("0");
    expect(screen.queryByRole("dialog", { name: "Сбросить рекорд?" })).not.toBeInTheDocument();
  });
});

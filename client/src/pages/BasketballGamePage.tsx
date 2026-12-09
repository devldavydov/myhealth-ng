import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { deleteBasketballScore, getBasketballScore, saveBasketballScore } from "../api";
import { ConfirmDialog } from "../components/ConfirmDialog";

const GAME_DURATION_SECONDS = 30;
const AIM_MIN = 12;
const AIM_MAX = 88;
const PERFECT_POWER = 70;
const SHOT_FLIGHT_MS = 720;

type GamePhase = "idle" | "aim" | "power" | "flight" | "result" | "finished";

interface ShotResult {
  made: boolean;
  points: number;
}

interface FlyingShot extends ShotResult {
  id: number;
  x: number;
  top: number;
}

export function calculateBasketballShot(aim: number, power: number, hoop: number): ShotResult {
  const aimError = Math.abs(aim - hoop);
  const powerError = Math.abs(power - PERFECT_POWER);
  const made = aimError <= 7 && powerError <= 12;
  if (!made) return { made: false, points: 0 };
  return { made: true, points: aimError <= 2.5 && powerError <= 5 ? 3 : 2 };
}

export function basketballFlightTop(power: number, made: boolean) {
  if (made) return 16.5;
  return Math.min(58, Math.max(4, 69 - power * 0.75));
}

function randomHoopPosition() {
  return 18 + Math.random() * 64;
}

export function BasketballGamePage() {
  const [phase, setPhase] = useState<GamePhase>("idle");
  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION_SECONDS);
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [shots, setShots] = useState(0);
  const [aim, setAim] = useState(50);
  const [power, setPower] = useState(0);
  const [hoop, setHoop] = useState(68);
  const [shot, setShot] = useState<FlyingShot | null>(null);
  const [message, setMessage] = useState("Нажмите «Начать игру»");
  const [loadingScore, setLoadingScore] = useState(true);
  const [savingScore, setSavingScore] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState("");
  const scoreRef = useRef(0);
  const nextShotIDRef = useRef(1);
  const activeShotIDRef = useRef(0);
  const resolvedShotIDRef = useRef(0);
  const aimDirectionRef = useRef(1);
  const powerDirectionRef = useRef(1);

  useEffect(() => {
    let cancelled = false;
    void getBasketballScore()
      .then((saved) => { if (!cancelled) setBestScore(saved?.bestScore ?? 0); })
      .catch((reason: unknown) => { if (!cancelled) setError(reason instanceof Error ? reason.message : "Не удалось загрузить рекорд"); })
      .finally(() => { if (!cancelled) setLoadingScore(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    function handleVisibilityChange() {
      setPaused(document.hidden);
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  useEffect(() => {
    if (!active || paused) return;
    const timer = window.setInterval(() => {
      setTimeLeft((current) => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [active, paused]);

  useEffect(() => {
    if (!active || timeLeft > 0 || phase === "flight") return;
    setActive(false);
    setPhase("finished");
    setMessage(`Матч окончен: ${scoreRef.current} очков`);
    setSavingScore(true);
    setError("");
    void saveBasketballScore(scoreRef.current)
      .then((saved) => setBestScore(saved.bestScore))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Не удалось сохранить результат"))
      .finally(() => setSavingScore(false));
  }, [active, phase, timeLeft]);

  useEffect(() => {
    if (!active || paused || (phase !== "aim" && phase !== "power")) return;
    const animation = window.setInterval(() => {
      if (phase === "aim") {
        setAim((current) => {
          let next = current + aimDirectionRef.current * 1.8;
          if (next >= AIM_MAX || next <= AIM_MIN) {
            aimDirectionRef.current *= -1;
            next = Math.min(AIM_MAX, Math.max(AIM_MIN, next));
          }
          return next;
        });
      } else {
        setPower((current) => {
          let next = current + powerDirectionRef.current * 3;
          if (next >= 100 || next <= 0) {
            powerDirectionRef.current *= -1;
            next = Math.min(100, Math.max(0, next));
          }
          return next;
        });
      }
    }, 30);
    return () => window.clearInterval(animation);
  }, [active, paused, phase]);

  useEffect(() => {
    if (!active || paused || phase !== "flight" || !shot) return;
    const arrival = window.setTimeout(() => {
      if (activeShotIDRef.current !== shot.id || resolvedShotIDRef.current === shot.id) {
        return;
      }
      resolvedShotIDRef.current = shot.id;
      const nextScore = scoreRef.current + shot.points;
      scoreRef.current = nextScore;
      setScore(nextScore);
      setMessage(shot.made ? `Попадание! +${shot.points}` : "Мимо!");
      setPhase("result");
    }, SHOT_FLIGHT_MS);
    return () => window.clearTimeout(arrival);
  }, [active, paused, phase, shot]);

  useEffect(() => {
    if (!active || paused || phase !== "result") return;
    const reset = window.setTimeout(() => {
      setShot(null);
      setPower(0);
      powerDirectionRef.current = 1;
      setHoop(randomHoopPosition());
      setMessage("Поймай кольцо прицелом");
      setPhase("aim");
    }, 400);
    return () => window.clearTimeout(reset);
  }, [active, paused, phase]);

  const startGame = useCallback(() => {
    scoreRef.current = 0;
    activeShotIDRef.current = 0;
    resolvedShotIDRef.current = 0;
    aimDirectionRef.current = 1;
    powerDirectionRef.current = 1;
    setScore(0);
    setShots(0);
    setTimeLeft(GAME_DURATION_SECONDS);
    setAim(50);
    setPower(0);
    setHoop(randomHoopPosition());
    setShot(null);
    setError("");
    setMessage("Поймай кольцо прицелом");
    setActive(true);
    setPhase("aim");
  }, []);

  const performAction = useCallback(() => {
    if (paused || phase === "flight" || phase === "result") return;
    if (phase === "idle" || phase === "finished") {
      startGame();
      return;
    }
    if (phase === "aim") {
      setMessage("Остановите силу в зелёной зоне");
      setPhase("power");
      return;
    }
    if (phase === "power") {
      const result = calculateBasketballShot(aim, power, hoop);
      const shotID = nextShotIDRef.current++;
      activeShotIDRef.current = shotID;
      setShots((current) => current + 1);
      setShot({ ...result, id: shotID, x: aim, top: basketballFlightTop(power, result.made) });
      setMessage("Мяч летит…");
      setPhase("flight");
    }
  }, [aim, hoop, paused, phase, power, startGame]);

  async function resetBestScore() {
    setResetting(true);
    setError("");
    try {
      await deleteBasketballScore();
      scoreRef.current = 0;
      setScore(0);
      setShots(0);
      setTimeLeft(GAME_DURATION_SECONDS);
      setBestScore(0);
      setPhase("idle");
      setMessage("Результат сброшен. Нажмите «Начать игру»");
      setResetOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось сбросить рекорд");
    } finally {
      setResetting(false);
    }
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.code !== "Space") return;
      if (event.target instanceof HTMLElement && event.target.closest("button, input, select, textarea, a")) return;
      event.preventDefault();
      performAction();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [performAction]);

  const controlLabel = phase === "idle" ? "Начать игру"
    : phase === "finished" ? "Играть ещё"
      : phase === "aim" ? "Зафиксировать направление"
        : phase === "power" ? "Бросить"
          : "Мяч летит…";
  const hoopStyle = { left: `${hoop}%` };
  const aimStyle = { left: `${aim}%` };
  const ballStyle = shot ? ({ "--shot-x": `${shot.x}%`, "--shot-top": `${shot.top}%` } as CSSProperties) : undefined;

  return (
    <div className="page basketball-page">
      <header className="page-header basketball-header">
        <div><p className="eyebrow">Игры</p><h1>Баскетбольные броски</h1><p className="page-description">Два нажатия: остановите прицел, затем выберите силу броска.</p></div>
      </header>

      <section className="basketball-layout">
        <div className="basketball-game-card">
          <div className="basketball-scoreboard" aria-label="Результат игры">
            <div><span>Очки</span><strong>{score}</strong></div>
            <div><span>Время</span><strong>{timeLeft}</strong></div>
            <div><span>Броски</span><strong>{shots}</strong></div>
            <div><span>Рекорд</span><strong>{loadingScore ? "…" : bestScore}</strong></div>
          </div>

          <div className="basketball-court" aria-label="Игровая площадка">
            <div className="court-lines" aria-hidden="true" />
            <div className="basketball-hoop" style={hoopStyle} aria-hidden="true"><span className="backboard"/><span className="rim"/><span className="net"/></div>
            {(phase === "aim" || phase === "power") && <span className={`basketball-aim ${phase === "power" ? "locked" : ""}`} style={aimStyle} aria-hidden="true" />}
            <div className={`basketball-ball ${phase === "flight" || phase === "result" ? "is-flying" : ""} ${shot?.made ? "is-made" : ""}`} style={ballStyle} aria-hidden="true" />
            <div className="basketball-player" aria-hidden="true"><span/><i/><b/></div>
            <div className="power-meter" role="meter" aria-label="Сила броска" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(power)}>
              <span className="power-target"/><i style={{ height: `${power}%` }}/>
            </div>
            {paused && <div className="basketball-pause">Пауза</div>}
          </div>

          <p className={`basketball-message ${phase === "result" && shot?.made ? "success" : ""}`} aria-live="polite">{message}</p>
          {error && <div className="error" role="alert">{error}</div>}
          <div className="basketball-actions">
            <button className="button primary basketball-control" disabled={phase === "flight" || phase === "result" || savingScore} onClick={performAction} type="button">
              {savingScore ? "Сохраняем результат…" : controlLabel}
            </button>
            <button className="button secondary basketball-reset" disabled={active || resetting || bestScore === 0} onClick={() => setResetOpen(true)} type="button">Сбросить рекорд</button>
          </div>
          <p className="basketball-key-hint">На компьютере можно нажимать <kbd>Пробел</kbd>. На телефоне используйте большую кнопку.</p>
        </div>

        <aside className="basketball-rules">
          <p className="eyebrow">Как играть</p>
          <h2>30 секунд на рекорд</h2>
          <ol><li>Первым нажатием остановите оранжевый прицел напротив кольца.</li><li>Вторым нажатием остановите силу в зелёной зоне.</li><li>Точное попадание даёт 3 очка, обычное — 2.</li></ol>
          <p>Лучший результат сохраняется автоматически после окончания матча.</p>
        </aside>
      </section>
      <ConfirmDialog
        busy={resetting}
        busyLabel="Сбрасываем…"
        confirmLabel="Сбросить"
        dangerous
        onCancel={() => setResetOpen(false)}
        onConfirm={() => void resetBestScore()}
        open={resetOpen}
        title="Сбросить рекорд?"
      >Лучший результат в баскетбольных бросках будет удалён без возможности восстановления.</ConfirmDialog>
    </div>
  );
}

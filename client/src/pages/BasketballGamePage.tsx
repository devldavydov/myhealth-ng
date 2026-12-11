import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { deleteBasketballScore, getBasketballScore, getSettings, saveBasketballScore, type BasketballTimeOfDay } from "../api";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { GameDebugButton } from "../components/GameDebugDialog";
import { getGameDebugLog, type GameDebugDetails } from "../gameDebug";
import { basketballSoundEnabled, playBasketballSound, setBasketballSoundEnabled } from "../basketballAudio";

const GAME_DURATION_SECONDS = 60;
const AIM_MIN = 12;
const AIM_MAX = 88;
const PERFECT_POWER = 70;
const SHOT_FLIGHT_MS = 960;
const RESULT_DISPLAY_MS = 600;
const basketballDebugLog = getGameDebugLog("basketball");

type GamePhase = "idle" | "aim" | "power" | "flight" | "result" | "finished";
type BasketballScene = "sunset" | "day" | "night";
export type BasketballShotOutcome = "made" | "rim" | "backboard" | "short" | "wide";

const BASKETBALL_SCENES: readonly BasketballScene[] = ["sunset", "day", "night"];

interface ShotResult {
  made: boolean;
  points: number;
}

interface FlyingShot extends ShotResult {
  id: number;
  outcome: BasketballShotOutcome;
  targetX: number;
  apexX: number;
  reboundX: number;
  exitX: number;
  apexTop: number;
}

export function calculateBasketballShot(aim: number, power: number, hoop: number): ShotResult {
  const aimError = Math.abs(aim - hoop);
  const powerError = Math.abs(power - PERFECT_POWER);
  const made = aimError <= 7 && powerError <= 12;
  if (!made) return { made: false, points: 0 };
  return { made: true, points: aimError <= 2.5 && powerError <= 5 ? 3 : 2 };
}

export function basketballFlightTop(power: number, made: boolean) {
  if (made || Math.abs(power - PERFECT_POWER) <= 12) return 16.5;
  return Math.min(58, Math.max(4, 69 - power * 0.75));
}

export function formatBasketballPoints(points: number) {
  const lastTwoDigits = Math.abs(points) % 100;
  const lastDigit = lastTwoDigits % 10;
  const word = lastTwoDigits >= 11 && lastTwoDigits <= 14 ? "очков"
    : lastDigit === 1 ? "очко"
      : lastDigit >= 2 && lastDigit <= 4 ? "очка"
        : "очков";
  return `${points} ${word}`;
}

export function basketballShotOutcome(aim: number, power: number, hoop: number, made: boolean): BasketballShotOutcome {
  if (made) return "made";
  const aimError = Math.abs(aim - hoop);
  if (power < 58) return "short";
  if (aimError <= 12 && power > 82) return "backboard";
  if (aimError <= 13 && power <= 90) return "rim";
  return "wide";
}

function clampCourtX(value: number) {
  return Math.min(96, Math.max(4, value));
}

function createFlyingShot(id: number, aim: number, power: number, hoop: number, startX: number, result: ShotResult): FlyingShot {
  const outcome = basketballShotOutcome(aim, power, hoop, result.made);
  const towardHoop = Math.sign(hoop - startX) || 1;
  const missDirection = Math.sign(aim - hoop) || towardHoop;
  let targetX = aim;
  let exitX = aim + missDirection * 10;

  if (outcome === "made") {
    targetX = hoop;
    exitX = hoop + towardHoop * 1.5;
  } else if (outcome === "rim") {
    targetX = hoop + missDirection * 1.8;
    exitX = targetX + missDirection * 14;
  } else if (outcome === "backboard") {
    targetX = hoop + missDirection * 4;
    exitX = hoop - missDirection * 13;
  } else if (outcome === "short") {
    targetX = startX + (hoop - startX) * Math.max(.42, power / 92);
    exitX = targetX + towardHoop * 4;
  }

  targetX = clampCourtX(targetX);
  exitX = clampCourtX(exitX);
  return {
    ...result,
    id,
    outcome,
    targetX,
    apexX: clampCourtX(startX + (targetX - startX) * .58),
    reboundX: clampCourtX(targetX + (exitX - targetX) * .5),
    exitX,
    apexTop: basketballFlightTop(power, result.made)
  };
}

export function basketballSceneFromRandom(value: number): BasketballScene {
  const index = Math.min(BASKETBALL_SCENES.length - 1, Math.max(0, Math.floor(value * BASKETBALL_SCENES.length)));
  return BASKETBALL_SCENES[index];
}

export function basketballSceneForTimeOfDay(timeOfDay: BasketballTimeOfDay, randomValue: number): BasketballScene {
  if (timeOfDay === "day") return "day";
  if (timeOfDay === "evening") return "sunset";
  if (timeOfDay === "night") return "night";
  return basketballSceneFromRandom(randomValue);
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
  const [scene, setScene] = useState<BasketballScene>("sunset");
  const [timeOfDaySetting, setTimeOfDaySetting] = useState<BasketballTimeOfDay | null>(null);
  const [shot, setShot] = useState<FlyingShot | null>(null);
  const [message, setMessage] = useState("Нажмите «Начать игру»");
  const [loadingScore, setLoadingScore] = useState(true);
  const [savingScore, setSavingScore] = useState(false);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(basketballSoundEnabled);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState("");
  const [debugInstance] = useState(() => `basketball-${basketballDebugLog.nextInstanceID()}`);
  const phaseRef = useRef<GamePhase>("idle");
  const scoreRef = useRef(0);
  const nextShotIDRef = useRef(1);
  const activeShotIDRef = useRef(0);
  const resolvedShotIDRef = useRef(0);
  const aimDirectionRef = useRef(1);
  const powerDirectionRef = useRef(1);

  const debug = useCallback((event: string, details?: GameDebugDetails) => {
    basketballDebugLog.log(`${debugInstance} ${event}`, details);
  }, [debugInstance]);

  const changePhase = useCallback((nextPhase: GamePhase) => {
    debug("phase change", { from: phaseRef.current, to: nextPhase });
    phaseRef.current = nextPhase;
    setPhase(nextPhase);
  }, [debug]);

  useEffect(() => {
    debug("component mounted");
    return () => debug("component unmounted");
  }, [debug]);

  useEffect(() => {
    debug("state committed", {
      phase,
      active,
      paused,
      score,
      shots,
      timeLeft,
      shotID: shot?.id ?? null
    });
  }, [active, debug, paused, phase, score, shot, shots, timeLeft]);

  useEffect(() => {
    let cancelled = false;
    void getBasketballScore()
      .then((saved) => {
        debug("record loaded", { cancelled, bestScore: saved?.bestScore ?? 0 });
        if (!cancelled) setBestScore(saved?.bestScore ?? 0);
      })
      .catch((reason: unknown) => {
        debug("record load failed", { cancelled, reason: reason instanceof Error ? reason.message : String(reason) });
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Не удалось загрузить рекорд");
      })
      .finally(() => { if (!cancelled) setLoadingScore(false); });
    return () => { cancelled = true; };
  }, [debug]);

  useEffect(() => {
    let cancelled = false;
    void getSettings()
      .then((settings) => {
        const timeOfDay = settings?.basketballTimeOfDay ?? "random";
        debug("settings loaded", { cancelled, basketballTimeOfDay: timeOfDay });
        if (cancelled) return;
        setTimeOfDaySetting(timeOfDay);
        if (timeOfDay !== "random") setScene(basketballSceneForTimeOfDay(timeOfDay, 0));
      })
      .catch((reason: unknown) => {
        debug("settings load failed", { cancelled, reason: reason instanceof Error ? reason.message : String(reason) });
        if (!cancelled) setTimeOfDaySetting("random");
      });
    return () => { cancelled = true; };
  }, [debug]);

  useEffect(() => {
    function handleVisibilityChange() {
      debug("visibility changed", { state: document.visibilityState, hidden: document.hidden });
      setPaused(document.hidden);
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [debug]);

  useEffect(() => {
    if (!active || paused) return;
    const timer = window.setInterval(() => {
      setTimeLeft((current) => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [active, paused]);

  useEffect(() => {
    if (!active || timeLeft > 0 || phase === "flight") return;
    const newRecord = scoreRef.current > bestScore;
    debug("game finished", { score: scoreRef.current, shots, previousBestScore: bestScore, newRecord });
    setActive(false);
    setIsNewRecord(newRecord);
    if (newRecord) playBasketballSound("record");
    changePhase("finished");
    setMessage(`Матч окончен: ${formatBasketballPoints(scoreRef.current)}`);
    setSavingScore(true);
    setError("");
    void saveBasketballScore(scoreRef.current)
      .then((saved) => {
        debug("score saved", { submitted: scoreRef.current, bestScore: saved.bestScore });
        setBestScore(saved.bestScore);
      })
      .catch((reason: unknown) => {
        debug("score save failed", { reason: reason instanceof Error ? reason.message : String(reason) });
        setError(reason instanceof Error ? reason.message : "Не удалось сохранить результат");
      })
      .finally(() => setSavingScore(false));
  }, [active, bestScore, changePhase, debug, phase, shots, timeLeft]);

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
    debug("flight timer scheduled", {
      shotID: shot.id,
      points: shot.points,
      activeShotID: activeShotIDRef.current,
      resolvedShotID: resolvedShotIDRef.current,
      delayMS: SHOT_FLIGHT_MS
    });
    let arrived = false;
    const arrival = window.setTimeout(() => {
      debug("flight timer fired", {
        shotID: shot.id,
        activeShotID: activeShotIDRef.current,
        resolvedShotID: resolvedShotIDRef.current,
        scoreBefore: scoreRef.current
      });
      if (activeShotIDRef.current !== shot.id) {
        debug("arrival ignored: inactive shot", { shotID: shot.id, activeShotID: activeShotIDRef.current });
        return;
      }
      if (resolvedShotIDRef.current === shot.id) {
        debug("arrival ignored: already resolved", { shotID: shot.id });
        return;
      }
      resolvedShotIDRef.current = shot.id;
      const nextScore = scoreRef.current + shot.points;
      arrived = true;
      debug("score credited", { shotID: shot.id, points: shot.points, from: scoreRef.current, to: nextScore });
      scoreRef.current = nextScore;
      setScore(nextScore);
      playBasketballSound(shot.outcome === "made" ? "made"
        : shot.outcome === "rim" ? "rim"
          : shot.outcome === "backboard" ? "backboard"
            : "ground");
      const resultMessage = shot.made ? `Попадание! +${shot.points}`
        : shot.outcome === "rim" ? "От дужки — мимо!"
          : shot.outcome === "backboard" ? "От щита — мимо!"
            : shot.outcome === "short" ? "Недолёт!"
              : "Мимо кольца!";
      setMessage(resultMessage);
      changePhase("result");
    }, SHOT_FLIGHT_MS);
    return () => {
      window.clearTimeout(arrival);
      debug(arrived ? "flight timer cleaned after arrival" : "flight timer cancelled", { shotID: shot.id });
    };
  }, [active, changePhase, debug, paused, phase, shot]);

  useEffect(() => {
    if (!active || paused || phase !== "result") return;
    debug("result delay scheduled", { shotID: shot?.id ?? null });
    const reset = window.setTimeout(() => {
      debug("next shot prepared", { previousShotID: shot?.id ?? null });
      setShot(null);
      setPower(0);
      powerDirectionRef.current = 1;
      setHoop(randomHoopPosition());
      setMessage("Поймай кольцо прицелом");
      changePhase("aim");
    }, RESULT_DISPLAY_MS);
    return () => {
      window.clearTimeout(reset);
      debug("result delay cleaned", { shotID: shot?.id ?? null });
    };
  }, [active, changePhase, debug, paused, phase, shot]);

  const startGame = useCallback(() => {
    if (timeOfDaySetting === null) {
      debug("game start ignored", { reason: "settings are loading" });
      return;
    }
    const nextScene = basketballSceneForTimeOfDay(timeOfDaySetting, Math.random());
    playBasketballSound("start");
    debug("game started", { scene: nextScene, basketballTimeOfDay: timeOfDaySetting });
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
    setScene(nextScene);
    setShot(null);
    setIsNewRecord(false);
    setError("");
    setMessage("Поймай кольцо прицелом");
    setActive(true);
    changePhase("aim");
  }, [changePhase, debug, timeOfDaySetting]);

  const performAction = useCallback((source: "button" | "keyboard", input?: GameDebugDetails) => {
    const currentPhase = phaseRef.current;
    debug("action received", { source, phase: currentPhase, paused, ...input });
    if (paused || currentPhase === "flight" || currentPhase === "result") {
      debug("action ignored", { source, phase: currentPhase, paused });
      return;
    }
    if (currentPhase === "idle" || currentPhase === "finished") {
      startGame();
      return;
    }
    if (currentPhase === "aim") {
      setMessage("Остановите силу в зелёной зоне");
      changePhase("power");
      return;
    }
    if (currentPhase === "power") {
      const result = calculateBasketballShot(aim, power, hoop);
      const currentShotStartX = hoop < 50 ? 44 : 56;
      const shotID = nextShotIDRef.current++;
      activeShotIDRef.current = shotID;
      debug("shot created", {
        source,
        shotID,
        aim: Number(aim.toFixed(1)),
        power: Number(power.toFixed(1)),
        hoop: Number(hoop.toFixed(1)),
        made: result.made,
        points: result.points,
        outcome: basketballShotOutcome(aim, power, hoop, result.made)
      });
      setShots((current) => current + 1);
      setShot(createFlyingShot(shotID, aim, power, hoop, currentShotStartX, result));
      playBasketballSound("throw");
      setMessage("Мяч летит…");
      changePhase("flight");
    }
  }, [aim, changePhase, debug, hoop, paused, power, startGame]);

  async function resetBestScore() {
    debug("record reset requested", { bestScore });
    setResetting(true);
    setError("");
    try {
      await deleteBasketballScore();
      scoreRef.current = 0;
      setScore(0);
      setShots(0);
      setTimeLeft(GAME_DURATION_SECONDS);
      setBestScore(0);
      setIsNewRecord(false);
      changePhase("idle");
      setMessage("Результат сброшен. Нажмите «Начать игру»");
      setResetOpen(false);
      debug("record reset completed");
    } catch (reason) {
      debug("record reset failed", { reason: reason instanceof Error ? reason.message : String(reason) });
      setError(reason instanceof Error ? reason.message : "Не удалось сбросить рекорд");
    } finally {
      setResetting(false);
    }
  }

  function toggleSound() {
    const enabled = !soundEnabled;
    setSoundEnabled(enabled);
    setBasketballSoundEnabled(enabled);
    if (enabled) playBasketballSound("start");
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.code !== "Space") return;
      const interactiveTarget = event.target instanceof HTMLElement && Boolean(event.target.closest("button, input, select, textarea, a"));
      debug("space keydown", { repeat: event.repeat, interactiveTarget, defaultPrevented: event.defaultPrevented, phase: phaseRef.current });
      if (event.repeat || event.defaultPrevented || interactiveTarget) return;
      event.preventDefault();
      performAction("keyboard");
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [debug, performAction]);

  const controlLabel = phase === "idle" ? (timeOfDaySetting === null ? "Загружаем настройки…" : "Начать игру")
    : phase === "finished" ? "Играть ещё"
      : phase === "aim" ? "Зафиксировать направление"
        : phase === "power" ? "Бросить"
          : "Мяч летит…";
  const hoopStyle = { left: `${hoop}%` };
  const aimStyle = { left: `${aim}%` };
  const playerFacesLeft = hoop < 50;
  const shotStartX = playerFacesLeft ? 44 : 56;
  const ballStyle = ({
    "--shot-start-x": `${shotStartX}%`,
    ...(shot ? {
      "--shot-target-x": `${shot.targetX}%`,
      "--shot-apex-x": `${shot.apexX}%`,
      "--shot-rebound-x": `${shot.reboundX}%`,
      "--shot-exit-x": `${shot.exitX}%`,
      "--shot-apex-top": `${shot.apexTop}%`
    } : {})
  } as CSSProperties);
  const feedbackStyle = ({
    "--feedback-x": `${shot && (shot.outcome === "short" || shot.outcome === "wide") ? shot.exitX : shot?.targetX ?? 50}%`
  } as CSSProperties);
  const reactionClass = phase === "result" && shot ? (shot.made ? "react-made" : "react-miss") : "";
  const impactClass = phase === "result" && shot ? `court-impact-${shot.outcome}` : "";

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

          <div className={`basketball-court scene-${scene} ${impactClass}`} aria-label="Игровая площадка">
            <div className="court-scenery" aria-hidden="true" />
            <div className="court-atmosphere" aria-hidden="true">
              <i className="court-cloud court-cloud-one" />
              <i className="court-cloud court-cloud-two" />
              <span className="court-birds"><i/><i/><i/></span>
              <span className="court-stars"><i/><i/><i/><i/><i/><i/><i/><i/></span>
              <span className="court-night-motes"><i/><i/><i/><i/><i/></span>
            </div>
            <div className="court-scenery-foreground" aria-hidden="true" />
            <div className="court-lamps" aria-hidden="true">
              <i className="court-beam court-beam-left" />
              <i className="court-beam court-beam-right" />
              <span className="court-lamp court-lamp-left"><img alt="" src="/game-assets/court-lamp-inward.webp" /><i className="court-lamp-light" /></span>
              <span className="court-lamp court-lamp-right"><img alt="" src="/game-assets/court-lamp-inward.webp" /><i className="court-lamp-light" /></span>
            </div>
            <div className={`basketball-hoop ${phase === "result" && shot?.made ? "net-swish" : ""}`} style={hoopStyle} aria-hidden="true"><img alt="" src="/game-assets/hoop.webp" /><i className="basketball-net" /></div>
            {(phase === "aim" || phase === "power") && <span className={`basketball-aim ${phase === "power" ? "locked" : ""}`} style={aimStyle} aria-hidden="true" />}
            <div className={`basketball-ball-shadow ${phase === "flight" || phase === "result" ? "is-flying" : ""}`} style={ballStyle} aria-hidden="true" />
            <div className={`basketball-ball ${phase === "flight" || phase === "result" ? "is-flying" : ""} ${shot ? `shot-${shot.outcome}` : ""}`} style={ballStyle} aria-hidden="true" />
            <div className={`basketball-player facing-${playerFacesLeft ? "left" : "right"} ${reactionClass}`} aria-hidden="true"><img alt="" src={playerFacesLeft ? "/game-assets/player-23-left.webp" : "/game-assets/player-23.webp"} /></div>
            <div className="power-meter" role="meter" aria-label="Сила броска" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(power)}>
              <span className="power-target"/><i style={{ width: `${power}%` }}/>
            </div>
            {phase === "result" && shot && <div className={`basketball-shot-feedback feedback-${shot.outcome}`} style={feedbackStyle} aria-hidden="true">
              {shot.made && <strong>+{shot.points}</strong>}
              <i/><i/><i/><i/><i/><i/>
            </div>}
            {phase === "finished" && isNewRecord && <div className="basketball-record-banner" role="status"><span>Новый рекорд!</span></div>}
            {paused && <div className="basketball-pause">Пауза</div>}
          </div>

          <p className={`basketball-message ${phase === "result" && shot?.made ? "success" : ""}`} aria-live="polite">{message}</p>
          {error && <div className="error" role="alert">{error}</div>}
          <div className="basketball-actions">
            <button
              className="button primary basketball-control"
              disabled={phase === "flight" || phase === "result" || savingScore || timeOfDaySetting === null}
              onClick={(event) => performAction("button", {
                clickCount: event.detail,
                button: event.button,
                pointerType: (event.nativeEvent as PointerEvent).pointerType || "mouse",
                timeStamp: Math.round(event.timeStamp)
              })}
              onKeyDown={(event) => {
                if (event.code === "Space" && event.repeat) event.preventDefault();
              }}
              onPointerDown={(event) => debug("control pointerdown", {
                pointerID: event.pointerId,
                pointerType: event.pointerType,
                button: event.button,
                isPrimary: event.isPrimary,
                phase: phaseRef.current,
                timeStamp: Math.round(event.timeStamp)
              })}
              onPointerUp={(event) => debug("control pointerup", {
                pointerID: event.pointerId,
                pointerType: event.pointerType,
                button: event.button,
                isPrimary: event.isPrimary,
                phase: phaseRef.current,
                timeStamp: Math.round(event.timeStamp)
              })}
              type="button"
            >
              {savingScore ? "Сохраняем результат…" : controlLabel}
            </button>
            <button className="button secondary basketball-reset" disabled={active || resetting || bestScore === 0} onClick={() => setResetOpen(true)} type="button">Сбросить рекорд</button>
            <button className={`button secondary basketball-sound ${soundEnabled ? "is-on" : "is-off"}`} aria-label={soundEnabled ? "Выключить звук игры" : "Включить звук игры"} aria-pressed={soundEnabled} onClick={toggleSound} title={soundEnabled ? "Звук включён" : "Звук выключен"} type="button"><span aria-hidden="true">♪</span></button>
            <GameDebugButton gameTitle="Баскетбольные броски" log={basketballDebugLog} />
          </div>
          <p className="basketball-key-hint">На компьютере можно нажимать <kbd>Пробел</kbd>. На телефоне используйте большую кнопку.</p>
        </div>

        <aside className="basketball-rules">
          <p className="eyebrow">Как играть</p>
          <h2>60 секунд на рекорд</h2>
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

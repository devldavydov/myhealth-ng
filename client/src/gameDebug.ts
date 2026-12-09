export type GameDebugDetails = Record<string, unknown>;

export type GameDebugLog = {
  clear: () => void;
  getSnapshot: () => string;
  log: (event: string, details?: GameDebugDetails) => void;
  nextInstanceID: () => number;
  subscribe: (listener: () => void) => () => void;
};

const MAX_LOG_ENTRIES = 400;
const logs = new Map<string, GameDebugLog>();

function readStoredEntries(storageKey: string) {
  try {
    return (window.sessionStorage.getItem(storageKey) ?? "").split("\n").filter(Boolean).slice(-MAX_LOG_ENTRIES);
  } catch {
    return [];
  }
}

function createGameDebugLog(game: string): GameDebugLog {
  const storageKey = `myhealth:game-debug:${game}`;
  const listeners = new Set<() => void>();
  let entries = readStoredEntries(storageKey);
  let snapshot = entries.join("\n");
  let sequence = entries.length;
  let instanceID = 0;

  function publish() {
    snapshot = entries.join("\n");
    try {
      window.sessionStorage.setItem(storageKey, snapshot);
    } catch {
      // Диагностика не должна влиять на игру, если storage недоступен.
    }
    listeners.forEach((listener) => listener());
  }

  const debugLog: GameDebugLog = {
    clear() {
      entries = [];
      publish();
    },
    getSnapshot() {
      return snapshot;
    },
    log(event, details) {
      sequence += 1;
      const time = new Date().toISOString();
      let suffix = "";
      if (details) {
        try {
          suffix = ` ${JSON.stringify(details)}`;
        } catch {
          suffix = " {\"details\":\"serialization failed\"}";
        }
      }
      entries = [...entries, `${time} [${String(sequence).padStart(4, "0")}] ${event}${suffix}`].slice(-MAX_LOG_ENTRIES);
      publish();
    },
    nextInstanceID() {
      instanceID += 1;
      return instanceID;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };

  debugLog.log("debug session started", {
    game,
    page: window.location.pathname,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    visibility: document.visibilityState,
    userAgent: navigator.userAgent
  });
  return debugLog;
}

export function getGameDebugLog(game: string) {
  const existing = logs.get(game);
  if (existing) return existing;
  const created = createGameDebugLog(game);
  logs.set(game, created);
  return created;
}

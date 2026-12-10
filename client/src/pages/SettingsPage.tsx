import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ApiError, getSettings, saveSettings, type BasketballTimeOfDay, type CurrentUser } from "../api";
import { CalorieCalculatorDialog } from "../components/CalorieCalculatorDialog";
import { TimedNotification } from "../components/TimedNotification";

interface SettingsPageProps {
  user: CurrentUser;
}

function fieldErrorFrom(error: unknown): string {
  if (!(error instanceof ApiError)) return "";
  return error.details.defaultDailyCalorieLimit?.[0] ?? "";
}

export function SettingsPage({ user }: SettingsPageProps) {
  const [limit, setLimit] = useState("");
  const [basketballTimeOfDay, setBasketballTimeOfDay] = useState<BasketballTimeOfDay>("random");
  const [fieldError, setFieldError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const dismissSaved = useCallback(() => setSaved(false), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void getSettings()
      .then((settings) => {
        if (!cancelled) {
          setLimit(settings.defaultDailyCalorieLimit === null ? "" : String(settings.defaultDailyCalorieLimit));
          setBasketballTimeOfDay(settings.basketballTimeOfDay ?? "random");
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "Не удалось загрузить настройки");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  function changeLimit(value: string) {
    setLimit(value.replace(/\D/g, ""));
    setFieldError("");
    setSaveError("");
    setSaved(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Number(limit);
    setSaveError("");
    setSaved(false);
    if (limit === "") {
      setFieldError("Укажите дневной лимит");
      return;
    }
    if (!Number.isInteger(value) || value < 1 || value > 10000) {
      setFieldError("Введите целое число от 1 до 10000");
      return;
    }

    setSaving(true);
    try {
      const settings = await saveSettings({ defaultDailyCalorieLimit: value, basketballTimeOfDay });
      setLimit(settings.defaultDailyCalorieLimit === null ? "" : String(settings.defaultDailyCalorieLimit));
      setBasketballTimeOfDay(settings.basketballTimeOfDay ?? basketballTimeOfDay);
      setSaved(true);
    } catch (error) {
      const requestFieldError = fieldErrorFrom(error);
      if (requestFieldError) setFieldError(requestFieldError);
      else setSaveError(error instanceof Error ? error.message : "Не удалось сохранить настройки");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page settings-page">
      <header className="form-page-header">
        <p className="eyebrow">{user.name}</p>
        <h1>Настройки</h1>
        <p className="page-description">Персональные параметры используются только для текущего пользователя.</p>
        <dl className="settings-metadata">
          <div><dt>ID пользователя</dt><dd><code>{user.guid || "Загрузка…"}</code></dd></div>
          <div><dt>Версия приложения</dt><dd><code>{__APP_VERSION__}</code></dd></div>
        </dl>
      </header>

      {loading ? <p className="muted">Загрузка настроек…</p> : loadError ? (
        <div className="error" role="alert">{loadError}</div>
      ) : (
        <section className="food-form-card settings-card">
          {saveError && <div className="error" role="alert">{saveError}</div>}
          <TimedNotification message={saved ? "Настройки сохранены." : ""} onDismiss={dismissSaved} />
          <form noValidate onSubmit={handleSubmit}>
            <div className="settings-limit-field">
              <label htmlFor="default-calorie-limit">Лимит ккал в день по умолчанию</label>
              <div className="settings-limit-control">
                <input
                  aria-invalid={Boolean(fieldError)}
                  id="default-calorie-limit"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={limit}
                  onChange={(event) => changeLimit(event.target.value)}
                  placeholder="Например, 2000"
                />
                <button className="button secondary" onClick={() => setCalculatorOpen(true)} type="button">Рассчитать</button>
              </div>
              {fieldError && <span className="field-error" role="alert">{fieldError}</span>}
              <span className="form-hint">Целое число от 1 до 10000 ккал.</span>
            </div>
            <fieldset className="settings-game-field">
              <legend>Игра «Баскетбол»</legend>
              <label htmlFor="basketball-time-of-day">Время суток</label>
              <select
                id="basketball-time-of-day"
                value={basketballTimeOfDay}
                onChange={(event) => {
                  setBasketballTimeOfDay(event.target.value as BasketballTimeOfDay);
                  setSaveError("");
                  setSaved(false);
                }}
              >
                <option value="random">Случайно</option>
                <option value="day">День</option>
                <option value="evening">Вечер</option>
                <option value="night">Ночь</option>
              </select>
              <span className="form-hint">Выбранное окружение применяется при запуске следующего матча.</span>
            </fieldset>
            <div className="form-actions">
              <button className="button primary" disabled={saving} type="submit">
                {saving ? "Сохраняем…" : "Сохранить"}
              </button>
            </div>
          </form>
        </section>
      )}
      <CalorieCalculatorDialog
        open={calculatorOpen}
        onCancel={() => setCalculatorOpen(false)}
        onSelect={(value) => {
          changeLimit(String(value));
          setCalculatorOpen(false);
        }}
      />
    </div>
  );
}

import "./user-badge.css";
import "./sport.css";
import "./sport-tabs.css";
import "./game-retro.css";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Activity, Apple, BookOpenText, ChartNoAxesCombined, ChevronDown, Dumbbell, Gamepad2, PackageOpen, Scale, Settings } from "lucide-react";
import { Link, NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { getCurrentUser, type CurrentUser } from "./api";
import { FoodFormPage } from "./pages/FoodFormPage";
import { SportFormPage } from "./pages/SportPage";
import { SportCatalogPage } from "./pages/SportCatalogPage";
import { SportActivityOverviewPage } from "./pages/SportActivityOverviewPage";
import { SportActivityFormPage } from "./pages/SportActivityFormPage";
import { FoodPage } from "./pages/FoodPage";

const DashboardPage = lazy(() => import("./pages/DashboardPage").then((module) => ({ default: module.DashboardPage })));
const WeightPage = lazy(() => import("./pages/WeightPage").then((module) => ({ default: module.WeightPage })));
const BundlePage = lazy(() => import("./pages/BundlePage").then((module) => ({ default: module.BundlePage })));
const BundleFormPage = lazy(() => import("./pages/BundleFormPage").then((module) => ({ default: module.BundleFormPage })));
const SettingsPage = lazy(() => import("./pages/SettingsPage").then((module) => ({ default: module.SettingsPage })));
const JournalPage = lazy(() => import("./pages/JournalPage").then((module) => ({ default: module.JournalPage })));
const BasketballGamePage = lazy(() => import("./pages/BasketballGamePage").then((module) => ({ default: module.BasketballGamePage })));

const sections = [
  { path: "/journal", label: "Журнал", icon: BookOpenText },
  { path: "/analytics", label: "Аналитика", icon: ChartNoAxesCombined },
  { path: "/food", label: "Еда", icon: Apple },
  { path: "/bundle", label: "Бандлы", icon: PackageOpen },
  { path: "/weight", label: "Вес", icon: Scale },
  { path: "/sport", label: "Спорт", icon: Dumbbell },
  { path: "/sport-activity", label: "Активность", icon: Activity },
  { path: "/games", label: "Игры", icon: Gamepad2 }
];

const settingsSection = { label: "Настройки", icon: Settings };

export function App() {
  const [user, setUser] = useState<CurrentUser>({ guid: "", name: "Пользователь" });
  const [navigationOpen, setNavigationOpen] = useState(false);
  const navigationRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const currentSection = location.pathname === "/settings"
    ? settingsSection
    : sections.find((section) => location.pathname === section.path || location.pathname.startsWith(section.path + "/")) ?? sections[0];
  const CurrentSectionIcon = currentSection.icon;

  useEffect(() => {
    void getCurrentUser()
      .then((currentUser) => setUser({ ...currentUser, name: currentUser.name || "Пользователь" }))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    setNavigationOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!navigationOpen) return;
    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !navigationRef.current?.contains(event.target)) setNavigationOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setNavigationOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [navigationOpen]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <NavLink className="brand" to="/journal">
          <span className="brand-mark">M+</span><span>MyHealth</span>
        </NavLink>
        <div className={`main-navigation ${navigationOpen ? "is-open" : ""}`} ref={navigationRef}>
          <button
            aria-controls="primary-navigation"
            aria-expanded={navigationOpen}
            aria-label="Выбрать раздел"
            className="mobile-nav-toggle"
            onClick={() => setNavigationOpen((open) => !open)}
            type="button"
          >
            <CurrentSectionIcon aria-hidden="true" className="navigation-icon" size={18} strokeWidth={2.2} />
            <span>{currentSection.label}</span>
            <ChevronDown aria-hidden="true" className="mobile-nav-chevron" size={18} strokeWidth={2.2} />
          </button>
          <nav aria-label="Основная навигация" id="primary-navigation">
            {sections.map(({ path, label, icon: Icon }) => (
              <NavLink aria-label={label} key={path} onClick={() => setNavigationOpen(false)} to={path}>
                <Icon aria-hidden="true" className="navigation-icon" size={18} strokeWidth={2.2} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
        <Link className="user-badge" to="/settings" aria-label={`Настройки пользователя: ${user.name}`} title="Открыть настройки пользователя">
          <span aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span>
          <strong>{user.name}</strong>
        </Link>
      </header>
      <main>
        <Routes>
          <Route path="/food" element={<FoodPage />} />
          <Route path="/analytics" element={(
            <Suspense fallback={<div className="page"><p className="muted">Загрузка аналитики…</p></div>}>
              <DashboardPage />
            </Suspense>
          )} />
          <Route path="/journal" element={(
            <Suspense fallback={<div className="page"><p className="muted">Загрузка журнала…</p></div>}>
              <JournalPage />
            </Suspense>
          )} />
          <Route path="/food/new" element={<FoodFormPage />} />
          <Route path="/food/:key/edit" element={<FoodFormPage />} />
          <Route path="/bundle" element={(
            <Suspense fallback={<div className="page"><p className="muted">Загрузка раздела…</p></div>}>
              <BundlePage />
            </Suspense>
          )} />
          <Route path="/bundle/new" element={(
            <Suspense fallback={<div className="page"><p className="muted">Загрузка формы…</p></div>}>
              <BundleFormPage />
            </Suspense>
          )} />
          <Route path="/bundle/:key/edit" element={(
            <Suspense fallback={<div className="page"><p className="muted">Загрузка формы…</p></div>}>
              <BundleFormPage />
            </Suspense>
          )} />
          <Route path="/sport" element={<SportCatalogPage />} />
          <Route path="/sport/new" element={<SportFormPage />} />
          <Route path="/sport/:key/edit" element={<SportFormPage />} />
          <Route path="/sport-activity" element={<SportActivityOverviewPage />} />
          <Route path="/sport-activity/new" element={<SportActivityFormPage />} />
          <Route path="/sport-activity/:dt/:sportKey/edit" element={<SportActivityFormPage />} />
          <Route path="/weight" element={(
            <Suspense fallback={<div className="page"><p className="muted">Загрузка раздела…</p></div>}>
              <WeightPage />
            </Suspense>
          )} />
          <Route path="/games" element={(
            <Suspense fallback={<div className="page"><p className="muted">Загрузка игры…</p></div>}>
              <BasketballGamePage />
            </Suspense>
          )} />
          <Route path="/settings" element={(
            <Suspense fallback={<div className="page"><p className="muted">Загрузка настроек…</p></div>}>
              <SettingsPage user={user} />
            </Suspense>
          )} />
          <Route path="/" element={<Navigate replace to="/journal" />} />
          <Route path="*" element={<Navigate replace to="/journal" />} />
        </Routes>
      </main>
    </div>
  );
}

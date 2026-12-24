import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  CreditCard,
  Home,
  Link2,
  LogOut,
  Menu,
  QrCode,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { initialsOf } from '../lib/format';
import { Logo } from './Logo';
import { PlanBadge, planLabel } from './PlanBadge';
import { Spinner } from './Spinner';

const PRIMARY_NAV = [
  { to: '/dashboard', label: 'Home', icon: Home, end: true },
  { to: '/links', label: 'Links', icon: Link2, end: false },
  { to: '/qr', label: 'QR codes', icon: QrCode, end: false },
  { to: '/analytics', label: 'Analytics', icon: BarChart3, end: false },
];

const SECONDARY_NAV = [
  { to: '/billing', label: 'Billing', icon: CreditCard, end: false },
  { to: '/settings', label: 'Settings', icon: Settings, end: false },
];

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  if (!user) return null;
  const ent = user.entitlements;

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      navigate('/');
    } finally {
      setLoggingOut(false);
    }
  }

  const navClass = ({ isActive }: { isActive: boolean }) => `side-nav__link ${isActive ? 'is-active' : ''}`;

  return (
    <div className="sidebar__inner">
      <div className="sidebar__top">
        <Logo to="/dashboard" tone="paper" />
        <button type="button" className="icon-btn icon-btn--dark sidebar__close" onClick={onNavigate} aria-label="Close menu">
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <nav className="side-nav" aria-label="Workspace">
        <ul className="side-nav__list">
          {PRIMARY_NAV.map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} end={item.end} className={navClass} onClick={onNavigate}>
                <item.icon size={18} aria-hidden="true" />
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
        <hr className="side-nav__rule" />
        <ul className="side-nav__list">
          {SECONDARY_NAV.map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} end={item.end} className={navClass} onClick={onNavigate}>
                <item.icon size={18} aria-hidden="true" />
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="sidebar__bottom">
        <div className="side-plan">
          <p className="side-plan__label">{ent.status === 'ACTIVE' ? 'Shortly Pro' : 'Your plan'}</p>
          <p className="side-plan__title">
            {ent.status === 'ACTIVE'
              ? 'Unlimited links are on.'
              : ent.status === 'TRIAL'
                ? `${ent.daysLeft} ${ent.daysLeft === 1 ? 'day' : 'days'} left in your trial.`
                : 'Your trial has ended.'}
          </p>
          {ent.status !== 'ACTIVE' ? (
            <Link to="/billing" className="btn btn--sun btn--sm side-plan__cta" onClick={onNavigate}>
              {ent.status === 'TRIAL' ? 'See Shortly Pro' : 'Continue with Pro'}
            </Link>
          ) : (
            <Link to="/billing" className="side-plan__link" onClick={onNavigate}>
              Manage billing
            </Link>
          )}
        </div>

        <div className="side-user">
          <span className="avatar" aria-hidden="true">
            {initialsOf(user.name)}
          </span>
          <span className="side-user__text">
            <span className="side-user__name">{user.name}</span>
            <span className="side-user__email">{user.email}</span>
          </span>
          <button
            type="button"
            className="icon-btn icon-btn--dark"
            onClick={handleLogout}
            aria-label="Sign out"
            title="Sign out"
            disabled={loggingOut}
          >
            {loggingOut ? <Spinner size={17} /> : <LogOut size={17} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AppShell() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    setMenuOpen(false);
    if (location.pathname === '/links') {
      setQuery(new URLSearchParams(location.search).get('q') ?? '');
    } else {
      setQuery('');
    }
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = query.trim();
    navigate(clean ? `/links?q=${encodeURIComponent(clean)}` : '/links');
  }

  if (!user) return null;
  const ent = user.entitlements;

  return (
    <div className="app-shell">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <aside className="sidebar" aria-label="Sidebar">
        <SidebarContent />
      </aside>

      {menuOpen ? (
        <div
          className="drawer"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setMenuOpen(false);
          }}
        >
          <div className="drawer__panel" role="dialog" aria-modal="true" aria-label="Workspace menu">
            <SidebarContent onNavigate={() => setMenuOpen(false)} />
          </div>
        </div>
      ) : null}

      <div className="app-frame">
        <header className="topbar">
          <div className="topbar__left">
            <button
              type="button"
              className="icon-btn icon-btn--quiet topbar__menu"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
              aria-expanded={menuOpen}
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <form className="topbar-search" role="search" onSubmit={handleSearch}>
              <Search size={17} aria-hidden="true" />
              <label htmlFor="topbar-search-input" className="sr-only">
                Search your links
              </label>
              <input
                id="topbar-search-input"
                name="q"
                type="search"
                placeholder="Search links…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                autoComplete="off"
              />
            </form>
          </div>

          <div className="topbar__right">
            <PlanBadge entitlements={ent} />
            {ent.status !== 'ACTIVE' ? (
              <Link to="/billing" className="btn btn--primary btn--sm topbar__upgrade">
                {ent.status === 'TRIAL' ? 'Upgrade' : 'Go Pro'}
              </Link>
            ) : null}
            <Link to="/settings" className="avatar avatar--link" aria-label={`Account settings for ${user.name}`} title={planLabel(ent)}>
              {initialsOf(user.name)}
            </Link>
          </div>
        </header>

        <main id="main" className="app-main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

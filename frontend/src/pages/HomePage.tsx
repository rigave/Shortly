import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CircleAlert, Link2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, ApiError } from '../lib/api';
import { formatDate, formatDayLabel, formatNumber, greetingForNow } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';
import type { DashboardSummary } from '../types';
import { LinkCreator } from '../components/LinkCreator';
import { LinksTable } from '../components/LinksTable';
import { PlanBadge } from '../components/PlanBadge';
import { EmptyState, ErrorNotice, Skeleton } from '../components/Notices';

function HomeSkeleton() {
  return (
    <div className="page-stack" aria-busy="true" aria-label="Loading your dashboard">
      <div className="page-head">
        <Skeleton className="skeleton--title" />
        <Skeleton className="skeleton--line" />
      </div>
      <div className="creator-card">
        <Skeleton className="skeleton--line" />
        <Skeleton className="skeleton--input" />
        <Skeleton className="skeleton--input" />
      </div>
      <div className="stat-strip">
        {[0, 1, 2, 3].map((item) => (
          <div className="stat" key={item}>
            <Skeleton className="skeleton--line skeleton--short" />
            <Skeleton className="skeleton--figure" />
            <Skeleton className="skeleton--line skeleton--short" />
          </div>
        ))}
      </div>
      <Skeleton className="skeleton--block" />
    </div>
  );
}

export function HomePage() {
  usePageTitle('Home');
  const { user, refresh } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [autoUrl, setAutoUrl] = useState<string | null>(null);
  const autoRan = useRef(false);
  const summaryRequest = useRef(0);

  const loadSummary = useCallback(async (initial = false) => {
    const requestId = summaryRequest.current + 1;
    summaryRequest.current = requestId;
    if (initial) setLoading(true);
    try {
      const data = await api.get<DashboardSummary>('/dashboard/summary');
      if (summaryRequest.current !== requestId) return;
      setSummary(data);
      setError('');
    } catch (err) {
      if (summaryRequest.current !== requestId) return;
      setError(err instanceof ApiError ? err.message : 'Your dashboard could not be loaded. Check your connection and try again.');
    } finally {
      if (summaryRequest.current === requestId) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary(true);
  }, [loadSummary]);

  useEffect(() => {
    if (autoRan.current || searchParams.get('shorten') !== '1') return;
    autoRan.current = true;
    const pending = sessionStorage.getItem('shortly_pending_url');
    sessionStorage.removeItem('shortly_pending_url');
    setSearchParams({}, { replace: true });
    if (pending) setAutoUrl(pending);
  }, [searchParams, setSearchParams]);

  const handleChanged = useCallback(() => {
    void loadSummary();
    void refresh();
  }, [loadSummary, refresh]);

  if (!user) return null;

  if (loading && !summary) return <HomeSkeleton />;

  const ent = user.entitlements;
  const firstName = user.name.trim().split(/\s+/)[0] || 'there';
  const showGate = ent.blockReason !== null;
  const gateMessage =
    ent.blockReason === 'LINK_LIMIT_REACHED'
      ? `You’ve used all ${ent.linkLimit ?? 0} links included in your trial. Upgrade to Shortly Pro for unlimited links.`
      : user.plan === 'PRO'
        ? 'Your Shortly Pro plan has ended. Your links still redirect; upgrade to create new ones.'
        : 'Your free trial has ended. Your links still redirect, but creating new ones needs Shortly Pro.';
  const week = summary?.clicksByDay ?? [];
  const weekMax = Math.max(1, ...week.map((day) => day.clicks));
  const weekClicks = summary?.clicksThisWeek ?? 0;

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1 className="page-title">
            {greetingForNow()}, {firstName}.
          </h1>
          <p className="page-subtitle">
            {ent.status === 'TRIAL' && 'Your links, clicks and trial days in one place.'}
            {ent.status === 'ACTIVE' && 'Your links and clicks, all in one place.'}
            {ent.status === 'EXPIRED' && 'Your links keep working. Upgrade when you’re ready to add more.'}
          </p>
        </div>
      </div>

      {error ? <ErrorNotice message={error} onRetry={() => void loadSummary(true)} /> : null}

      <section className="creator-card" id="creator" aria-labelledby="create-title">
        <div className="creator-card__head">
          <div>
            <h2 id="create-title" className="card-title">
              Create a link
            </h2>
            <p className="card-subtitle">Paste a destination. Add a back-half if you want one.</p>
          </div>
          <p className="creator-card__note">Every short link includes a QR code and click history.</p>
        </div>

        {showGate ? (
          <div className="notice notice--gate" role="status">
            <CircleAlert size={18} aria-hidden="true" />
            <div className="notice__body">
              <p>{gateMessage}</p>
              <Link to="/billing" className="btn btn--primary btn--sm">
                See Shortly Pro
              </Link>
            </div>
          </div>
        ) : null}

        <LinkCreator
          autoFocus={!showGate}
          autoSubmitUrl={autoUrl}
          onAutoSubmitHandled={() => setAutoUrl(null)}
          onCreated={() => {
            void loadSummary();
          }}
        />
      </section>

      <section className="stat-strip" aria-label="Overview">
        <div className="stat">
          <span className="stat__label">Total clicks</span>
          <strong className="stat__value">{formatNumber(summary?.totalClicks ?? 0)}</strong>
          <span className="stat__meta">Across every link</span>
        </div>
        <div className="stat">
          <span className="stat__label">Clicks this week</span>
          <strong className="stat__value">{formatNumber(weekClicks)}</strong>
          <span className="stat__meta">Last seven days</span>
        </div>
        <div className="stat">
          <span className="stat__label">Links</span>
          <strong className="stat__value">{formatNumber(summary?.totalLinks ?? ent.linksUsed)}</strong>
          <span className="stat__meta">{ent.status === 'TRIAL' ? `${formatNumber(summary?.activeLinks ?? 0)} active` : 'All destinations'}</span>
        </div>
        <div className="stat">
          <span className="stat__label">Active links</span>
          <strong className="stat__value">{formatNumber(summary?.activeLinks ?? 0)}</strong>
          <span className="stat__meta">{formatNumber((summary?.totalLinks ?? 0) - (summary?.activeLinks ?? 0))} paused</span>
        </div>
      </section>

      <div className="home-grid">
        <section className="panel-card home-table" aria-labelledby="recent-title">
          <div className="section-head">
            <div>
              <h2 id="recent-title" className="card-title">
                Recent links
              </h2>
              <p className="card-subtitle">The five links you made most recently.</p>
            </div>
            <Link to="/links" className="text-link">
              View all links
            </Link>
          </div>

          {summary && summary.recentLinks.length > 0 ? (
            <LinksTable links={summary.recentLinks} compact onChanged={handleChanged} />
          ) : (
            <EmptyState
              icon={Link2}
              title="No links yet."
              action={
                <a href="#creator" className="btn btn--quiet btn--sm">
                  Create your first link
                </a>
              }
            >
              Paste a long address in the form above. It will show up here with its clicks and QR code.
            </EmptyState>
          )}
        </section>

        <aside className="home-aside" aria-label="Plan and weekly activity">
          <section className="side-card plan-card" aria-labelledby="plan-title">
            <PlanBadge entitlements={ent} />
            {ent.status === 'ACTIVE' ? (
              <>
                <h2 id="plan-title" className="side-card__title">
                  Shortly Pro is active.
                </h2>
                <p className="side-card__text">
                  Unlimited links, QR codes and analytics are open.
                  {user.accessUntil ? ` Your plan is paid through ${formatDate(user.accessUntil)}.` : ''}
                </p>
                <Link to="/billing" className="btn btn--quiet btn--md btn--block">
                  Manage billing
                </Link>
              </>
            ) : ent.status === 'TRIAL' ? (
              <>
                <h2 id="plan-title" className="side-card__title">
                  {ent.daysLeft} {ent.daysLeft === 1 ? 'day' : 'days'} left in your trial.
                </h2>
                <p className="side-card__text">
                  Every feature is open. When the trial ends, your links keep redirecting and your dashboard becomes read-only.
                </p>
                <div className="meter">
                  <div className="meter__row">
                    <span>Trial days left</span>
                    <span className="meter__value">
                      {ent.daysLeft} of {ent.trialDaysTotal}
                    </span>
                  </div>
                  <div
                    className="meter__track"
                    role="progressbar"
                    aria-label="Trial days left"
                    aria-valuemin={0}
                    aria-valuemax={ent.trialDaysTotal}
                    aria-valuenow={ent.daysLeft}
                  >
                    <span className="meter__fill" style={{ width: `${Math.min(100, Math.max(0, (ent.daysLeft / ent.trialDaysTotal) * 100))}%` }} />
                  </div>
                </div>
                {ent.linkLimit ? (
                  <div className="meter">
                    <div className="meter__row">
                      <span>Links included in trial</span>
                      <span className="meter__value">
                        {Math.min(ent.linksUsed, ent.linkLimit)} of {ent.linkLimit}
                      </span>
                    </div>
                    <div
                      className="meter__track"
                      role="progressbar"
                      aria-label="Links included in trial"
                      aria-valuemin={0}
                      aria-valuemax={ent.linkLimit}
                      aria-valuenow={Math.min(ent.linksUsed, ent.linkLimit)}
                    >
                      <span
                        className="meter__fill meter__fill--violet"
                        style={{ width: `${Math.min(100, (ent.linksUsed / ent.linkLimit) * 100)}%` }}
                      />
                    </div>
                  </div>
                ) : null}
                <Link to="/billing" className="btn btn--quiet btn--md btn--block">
                  See Shortly Pro
                </Link>
              </>
            ) : (
              <>
                <h2 id="plan-title" className="side-card__title">
                  Ready for unlimited links?
                </h2>
                <p className="side-card__text">
                  Your existing links are still live. Upgrade to create new links, edit back-halves and keep your click history growing.
                </p>
                <Link to="/billing" className="btn btn--primary btn--md btn--block">
                  Continue with Pro
                </Link>
              </>
            )}
          </section>

          <section className="side-card week-card" aria-labelledby="week-title">
            <div className="side-card__head">
              <h2 id="week-title" className="side-card__title side-card__title--sm">
                Clicks this week
              </h2>
              <span className="week-card__total">{formatNumber(weekClicks)}</span>
            </div>
            {weekClicks === 0 ? (
              <p className="side-card__text side-card__text--tight">
                No clicks in the last seven days yet. Share a short link and its first visits will appear here.
              </p>
            ) : null}
            <div
              className="week-bars"
              role="img"
              aria-label={`Clicks in the last seven days: ${week.map((day) => `${formatDayLabel(day.date)} ${day.clicks}`).join(', ')}`}
            >
              {week.map((day) => (
                <div className="week-bars__col" key={day.date} title={`${formatDayLabel(day.date, true)}: ${day.clicks} clicks`}>
                  <div className="week-bars__track">
                    <span
                      className="week-bars__bar"
                      style={{ height: `${day.clicks > 0 ? Math.max(6, (day.clicks / weekMax) * 100) : 0}%` }}
                    />
                  </div>
                  <span className="week-bars__label">{formatDayLabel(day.date).split(' ')[1]}</span>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

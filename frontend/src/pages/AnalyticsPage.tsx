import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BarChart3 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { formatDateTime, formatDayLabel, formatNumber, shortenMiddle } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';
import type { AnalyticsResponse, DayPoint, LinksResponse, NameCount } from '../types';
import { stripProtocol } from '../components/LinkResult';
import { EmptyState, ErrorNotice, Skeleton } from '../components/Notices';

const DAY_OPTIONS = [7, 30] as const;

const RANGE_LABEL = (days: number) => (days === 7 ? 'Last 7 days' : 'Last 30 days');

function ClicksChart({ points, days, total }: { points: DayPoint[]; days: number; total: number }) {
  const max = Math.max(1, ...points.map((point) => point.clicks));
  const ariaLabel = `Clicks per day over the last ${days} days, ${total} total. ${points
    .filter((point) => point.clicks > 0)
    .map((point) => `${formatDayLabel(point.date)}: ${point.clicks}`)
    .join(', ')}`;

  if (total === 0) {
    return (
      <div className="chart-empty">
        <span className="chart-empty__icon" aria-hidden="true">
          <BarChart3 size={22} />
        </span>
        <p className="chart-empty__title">No clicks in this range yet.</p>
        <p className="chart-empty__text">Share a short link and its visits will start showing up here by day.</p>
      </div>
    );
  }

  const labelEvery = days > 7 ? 5 : 1;

  return (
    <div className="clicks-chart" role="img" aria-label={ariaLabel}>
      <div className="clicks-chart__plot" aria-hidden="true">
        {points.map((point, index) => {
          const height = point.clicks > 0 ? Math.max(3, (point.clicks / max) * 100) : 0;
          return (
            <div className="clicks-chart__col" key={point.date} title={`${formatDayLabel(point.date, true)}: ${point.clicks} clicks`}>
              {days === 7 ? <span className="clicks-chart__value">{point.clicks > 0 ? formatNumber(point.clicks) : ''}</span> : null}
              <div className="clicks-chart__track">
                <span className="clicks-chart__bar" style={{ height: `${height}%` }} />
              </div>
              <span className="clicks-chart__label">
                {index % labelEvery === 0 || index === points.length - 1
                  ? days > 7
                    ? formatDayLabel(point.date).split(' ')[1]
                    : formatDayLabel(point.date)
                  : ''}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BreakdownPanel({ title, rows, emptyText }: { title: string; rows: NameCount[]; emptyText: string }) {
  const total = rows.reduce((sum, row) => sum + row.clicks, 0);
  return (
    <section className="panel-card breakdown" aria-label={title}>
      <h2 className="card-title">{title}</h2>
      {rows.length === 0 ? (
        <p className="breakdown__empty">{emptyText}</p>
      ) : (
        <ul className="breakdown__list">
          {rows.map((row) => {
            const share = total > 0 ? Math.round((row.clicks / total) * 100) : 0;
            return (
              <li className="breakdown__row" key={row.name}>
                <div className="breakdown__meta">
                  <span className="breakdown__name" title={row.name}>
                    {row.name}
                  </span>
                  <span className="breakdown__count">
                    {formatNumber(row.clicks)} <span className="breakdown__share">{share}%</span>
                  </span>
                </div>
                <div className="breakdown__track" aria-hidden="true">
                  <span className="breakdown__fill" style={{ width: `${share}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function AnalyticsSkeleton() {
  return (
    <div className="page-stack" aria-busy="true" aria-label="Loading analytics">
      <Skeleton className="skeleton--title" />
      <div className="stat-strip">
        {[0, 1, 2, 3].map((item) => (
          <div className="stat" key={item}>
            <Skeleton className="skeleton--line skeleton--short" />
            <Skeleton className="skeleton--figure" />
          </div>
        ))}
      </div>
      <Skeleton className="skeleton--chart" />
      <div className="analytics-breakdowns">
        {[0, 1, 2].map((item) => (
          <Skeleton className="skeleton--block" key={item} />
        ))}
      </div>
    </div>
  );
}

export function AnalyticsPage() {
  usePageTitle('Analytics');
  const [params, setParams] = useSearchParams();
  const rawLink = params.get('link') ?? 'all';
  const rawDays = Number(params.get('days'));
  const days = rawDays === 30 ? 30 : 7;
  const linkId = rawLink === 'all' ? 'all' : rawLink;

  const [links, setLinks] = useState<Array<{ id: string; slug: string; shortUrl: string }>>([]);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<LinksResponse>('/links?limit=100&page=1', controller.signal)
      .then((result) => setLinks(result.links))
      .catch(() => undefined);
    return () => controller.abort();
  }, [reloadKey]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const query = new URLSearchParams({ days: String(days) });
    if (linkId !== 'all') query.set('linkId', linkId);
    api
      .get<AnalyticsResponse>(`/analytics?${query.toString()}`, controller.signal)
      .then((result) => setData(result))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof ApiError ? err.message : 'Analytics could not be loaded. Check your connection and try again.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [linkId, days, reloadKey]);

  function update(next: { link?: string; days?: number }) {
    const nextLink = next.link ?? linkId;
    const nextDays = next.days ?? days;
    const nextParams = new URLSearchParams();
    if (nextLink !== 'all') nextParams.set('link', nextLink);
    if (nextDays !== 7) nextParams.set('days', String(nextDays));
    setParams(nextParams, { replace: true });
  }

  const knownLink = linkId === 'all' || links.some((link) => link.id === linkId);
  const selectedLabel = data?.scope === 'link' && data.linkId ? stripProtocol(links.find((link) => link.id === data.linkId)?.shortUrl ?? 'Selected link') : 'All links';
  const topSource = data?.topReferrers[0]?.name ?? 'No clicks yet';
  const topCountry = data?.countries[0]?.name ?? 'No clicks yet';

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1 className="page-title">Analytics</h1>
          <p className="page-subtitle">See which links get tapped, and where those clicks come from.</p>
        </div>
      </div>

      <section className="filter-bar" aria-label="Analytics filters">
        <div className="field filter-bar__select">
          <label htmlFor="analytics-link" className="field__label">
            Link
          </label>
          <div className="field__control field__control--select">
            <select id="analytics-link" name="link" value={knownLink ? linkId : 'all'} onChange={(event) => update({ link: event.target.value })}>
              <option value="all">All links</option>
              {!knownLink ? <option value={linkId}>Selected link</option> : null}
              {links.map((link) => (
                <option key={link.id} value={link.id}>
                  /{link.slug}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="filter-bar__range">
          <span className="field__label" id="range-label">
            Date range
          </span>
          <div className="segmented" role="group" aria-labelledby="range-label">
            {DAY_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                className={`segmented__btn ${days === option ? 'is-active' : ''}`}
                onClick={() => update({ days: option })}
                aria-pressed={days === option}
              >
                {option} days
              </button>
            ))}
          </div>
        </div>
      </section>

      {error ? (
        <ErrorNotice
          message={error}
          onRetry={() => setReloadKey((key) => key + 1)}
          action={
            linkId !== 'all' ? (
              <Link to="/analytics" className="btn btn--quiet btn--sm">
                View all links
              </Link>
            ) : undefined
          }
        />
      ) : null}

      {loading && !data ? (
        <AnalyticsSkeleton />
      ) : data ? (
        <>
          <section className="stat-strip" aria-label="Click overview">
            <div className="stat">
              <span className="stat__label">Clicks in range</span>
              <strong className="stat__value">{formatNumber(data.rangeClicks)}</strong>
              <span className="stat__meta">{RANGE_LABEL(data.days)}</span>
            </div>
            <div className="stat">
              <span className="stat__label">All-time clicks</span>
              <strong className="stat__value">{formatNumber(data.allTimeClicks)}</strong>
              <span className="stat__meta">{selectedLabel}</span>
            </div>
            <div className="stat">
              <span className="stat__label">Top source</span>
              <strong className="stat__value stat__value--text" title={topSource}>
                {topSource}
              </strong>
              <span className="stat__meta">{data.topReferrers.length > 0 ? 'Most clicks in range' : 'Share a link to see sources'}</span>
            </div>
            <div className="stat">
              <span className="stat__label">Top country</span>
              <strong className="stat__value stat__value--text" title={topCountry}>
                {topCountry}
              </strong>
              <span className="stat__meta">{data.countries.length > 0 ? 'Most clicks in range' : 'Location appears after visits'}</span>
            </div>
          </section>

          <section className="panel-card analytics-chart" aria-labelledby="clicks-chart-title">
            <div className="section-head">
              <div>
                <h2 id="clicks-chart-title" className="card-title">
                  Clicks by day
                </h2>
                <p className="card-subtitle">
                  {RANGE_LABEL(data.days)} for {selectedLabel.toLowerCase()}. Days use UTC.
                </p>
              </div>
              {loading ? (
                <span className="analytics-chart__status" role="status">
                  Updating…
                </span>
              ) : null}
            </div>
            <div className={loading ? 'is-refreshing' : undefined}>
              <ClicksChart points={data.clicksByDay} days={data.days} total={data.rangeClicks} />
            </div>
          </section>

          <div className="analytics-breakdowns">
            <BreakdownPanel title="Top sources" rows={data.topReferrers} emptyText="No clicks in this range. Sources like search, social or direct visits will appear here." />
            <BreakdownPanel title="Devices" rows={data.devices} emptyText="No clicks in this range. Device types appear after the first visit." />
            <BreakdownPanel title="Countries" rows={data.countries} emptyText="No clicks in this range. Country names come from the network edge headers." />
          </div>

          <section className="panel-card analytics-recent" aria-labelledby="recent-clicks-title">
            <div className="section-head">
              <div>
                <h2 id="recent-clicks-title" className="card-title">
                  Recent clicks
                </h2>
                <p className="card-subtitle">The latest tracked visits for {selectedLabel.toLowerCase()}.</p>
              </div>
            </div>
            {data.recentClicks.length === 0 ? (
              <EmptyState icon={BarChart3} title="No clicks in this range yet.">
                Open one of your short links from another device or share it with someone. Visits will show up here with their source, device and country.
              </EmptyState>
            ) : (
              <div className="table-scroll">
                <table className="data-table clicks-table">
                  <thead>
                    <tr>
                      <th scope="col">When</th>
                      <th scope="col">Link</th>
                      <th scope="col">Source</th>
                      <th scope="col">Device</th>
                      <th scope="col">Country</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentClicks.map((click) => (
                      <tr key={click.id}>
                        <td data-label="When" className="cell-date">
                          {formatDateTime(click.clickedAt)}
                        </td>
                        <td data-label="Link">
                          <span className="click-link">
                            <a href={click.link.shortUrl} target="_blank" rel="noreferrer" title={click.link.shortUrl}>
                              /{click.link.slug}
                            </a>
                            <span title={click.link.longUrl}>{shortenMiddle(click.link.longUrl.replace(/^https?:\/\//i, ''), 38)}</span>
                          </span>
                        </td>
                        <td data-label="Source">{click.referrer || 'Direct'}</td>
                        <td data-label="Device">
                          {click.device || 'Unknown'}
                          {click.browser ? <span className="cell-sub"> {click.browser}</span> : null}
                        </td>
                        <td data-label="Country">{click.country || 'Unknown'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Link2, Plus, Search, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, ApiError } from '../lib/api';
import { formatNumber } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';
import type { LinksResponse } from '../types';
import { LinkCreator } from '../components/LinkCreator';
import { LinksTable } from '../components/LinksTable';
import { EmptyState, ErrorNotice, Skeleton } from '../components/Notices';
import { Spinner } from '../components/Spinner';

const PAGE_SIZE = 8;
const STATUS_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
] as const;

type StatusFilter = (typeof STATUS_OPTIONS)[number]['value'];

export function LinksPage() {
  usePageTitle('Links');
  const { refresh } = useAuth();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const rawStatus = params.get('status') ?? 'all';
  const status: StatusFilter = STATUS_OPTIONS.some((option) => option.value === rawStatus)
    ? (rawStatus as StatusFilter)
    : 'all';
  const rawPage = Number.parseInt(params.get('page') ?? '1', 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;

  const [draft, setDraft] = useState(q);
  const [data, setData] = useState<LinksResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [showCreator, setShowCreator] = useState(false);

  useEffect(() => {
    setDraft(q);
  }, [q]);

  const updateFilters = useCallback(
    (next: { q?: string; status?: StatusFilter; page?: number }) => {
      const nextParams = new URLSearchParams();
      const nextQ = next.q ?? q;
      const nextStatus = next.status ?? status;
      const nextPage = next.page ?? 1;
      if (nextQ) nextParams.set('q', nextQ);
      if (nextStatus !== 'all') nextParams.set('status', nextStatus);
      if (nextPage > 1) nextParams.set('page', String(nextPage));
      setParams(nextParams);
    },
    [q, status, setParams],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (q) query.set('q', q);
    if (status !== 'all') query.set('status', status);

    api
      .get<LinksResponse>(`/links?${query.toString()}`, controller.signal)
      .then((result) => {
        setData(result);
        if (result.pagination.pages > 0 && page > result.pagination.pages) {
          updateFilters({ page: result.pagination.pages });
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof ApiError ? err.message : 'Your links could not be loaded. Check your connection and try again.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [q, status, page, reloadKey, updateFilters]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    updateFilters({ q: draft.trim(), page: 1 });
  }

  function clearFilters() {
    setDraft('');
    updateFilters({ q: '', status: 'all', page: 1 });
  }

  const handleChanged = useCallback(() => {
    setReloadKey((key) => key + 1);
    void refresh();
  }, [refresh]);

  function handleCreated() {
    void refresh();
    setReloadKey((key) => key + 1);
    if (q || status !== 'all' || page !== 1) {
      setDraft('');
      updateFilters({ q: '', status: 'all', page: 1 });
    }
  }

  const filtered = Boolean(q) || status !== 'all';
  const pagination = data?.pagination;
  const start = pagination && pagination.total > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0;
  const end = pagination ? Math.min(pagination.page * pagination.limit, pagination.total) : 0;

  return (
    <div className="page-stack">
      <div className="page-head page-head--row">
        <div>
          <h1 className="page-title">Links</h1>
          <p className="page-subtitle">Every short link you own, with its destination and click count.</p>
        </div>
        <button
          type="button"
          className={`btn btn--md ${showCreator ? 'btn--quiet' : 'btn--primary'}`}
          onClick={() => setShowCreator((value) => !value)}
          aria-expanded={showCreator}
          aria-controls="links-creator"
        >
          {showCreator ? <X size={17} aria-hidden="true" /> : <Plus size={17} aria-hidden="true" />}
          {showCreator ? 'Close creator' : 'New link'}
        </button>
      </div>

      {showCreator ? (
        <section className="creator-card" id="links-creator" aria-label="Create a link">
          <div className="creator-card__head">
            <div>
              <h2 className="card-title">Create a link</h2>
              <p className="card-subtitle">Paste a destination. Add a back-half if you want one.</p>
            </div>
          </div>
          <LinkCreator autoFocus onCreated={handleCreated} />
        </section>
      ) : null}

      <section className="panel-card links-panel" aria-labelledby="all-links-title">
        <div className="links-toolbar">
          <h2 id="all-links-title" className="card-title">
            {filtered ? 'Filtered links' : 'All links'}
          </h2>
          <div className="links-toolbar__controls">
            <form className="links-search" role="search" onSubmit={handleSearch}>
              <Search size={16} aria-hidden="true" />
              <label htmlFor="links-search-input" className="sr-only">
                Search links
              </label>
              <input
                id="links-search-input"
                name="q"
                type="search"
                placeholder="Search by link or destination"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                autoComplete="off"
              />
              {draft ? (
                <button
                  type="button"
                  className="icon-btn icon-btn--quiet"
                  onClick={() => {
                    setDraft('');
                    if (q) updateFilters({ q: '', page: 1 });
                  }}
                  aria-label="Clear search"
                  title="Clear search"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              ) : null}
            </form>
            <div className="segmented" role="group" aria-label="Filter links by status">
              {STATUS_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`segmented__btn ${status === option.value ? 'is-active' : ''}`}
                  onClick={() => updateFilters({ status: option.value, page: 1 })}
                  aria-pressed={status === option.value}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error ? <ErrorNotice message={error} onRetry={() => setReloadKey((key) => key + 1)} /> : null}

        {loading && !data ? (
          <div className="table-skeleton" aria-busy="true" aria-label="Loading links">
            {[0, 1, 2, 3, 4].map((row) => (
              <div className="table-skeleton__row" key={row}>
                <Skeleton className="skeleton--line" />
                <Skeleton className="skeleton--line skeleton--short" />
                <Skeleton className="skeleton--line skeleton--short" />
              </div>
            ))}
          </div>
        ) : data && data.links.length > 0 ? (
          <>
            <div className={loading ? 'is-refreshing' : undefined} aria-busy={loading || undefined}>
              <LinksTable links={data.links} onChanged={handleChanged} />
            </div>
            <div className="pagination">
              <p className="pagination__summary">
                Showing {formatNumber(start)} to {formatNumber(end)} of {formatNumber(pagination?.total ?? 0)} links
                {loading ? (
                  <span className="pagination__updating">
                    <Spinner size={13} />
                    Updating…
                  </span>
                ) : null}
              </p>
              <div className="pagination__buttons">
                <button
                  type="button"
                  className="btn btn--quiet btn--sm"
                  onClick={() => updateFilters({ page: Math.max(1, page - 1) })}
                  disabled={page <= 1 || loading}
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                  Previous
                </button>
                <span className="pagination__page">
                  Page {page} of {Math.max(1, pagination?.pages ?? 1)}
                </span>
                <button
                  type="button"
                  className="btn btn--quiet btn--sm"
                  onClick={() => updateFilters({ page: page + 1 })}
                  disabled={page >= (pagination?.pages ?? 1) || loading}
                >
                  Next
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        ) : !error ? (
          <EmptyState
            icon={Link2}
            title={filtered ? 'No links match those filters.' : 'No links yet.'}
            action={
              filtered ? (
                <button type="button" className="btn btn--quiet btn--sm" onClick={clearFilters}>
                  Clear filters
                </button>
              ) : !showCreator ? (
                <button type="button" className="btn btn--primary btn--sm" onClick={() => setShowCreator(true)}>
                  Create your first link
                </button>
              ) : undefined
            }
          >
            {filtered
              ? 'Try a different search word, or clear the filters to see every link again.'
              : 'Create a short link and it will show up here with its clicks, QR code and settings.'}
          </EmptyState>
        ) : null}
      </section>
    </div>
  );
}

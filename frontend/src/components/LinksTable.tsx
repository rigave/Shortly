import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart3, Check, Copy, Pause, Pencil, Play, QrCode, Trash2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { copyText, displayHost, formatDate, formatNumber, shortenMiddle } from '../lib/format';
import type { ShortLink } from '../types';
import { ConfirmDialog, Modal } from './Modal';
import { ErrorNotice } from './Notices';
import { Spinner } from './Spinner';

interface LinksTableProps {
  links: ShortLink[];
  onChanged: () => void;
  compact?: boolean;
}

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){1,30}[a-z0-9]$/;

export function LinksTable({ links, onChanged, compact = false }: LinksTableProps) {
  const navigate = useNavigate();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tableError, setTableError] = useState('');
  const [editing, setEditing] = useState<ShortLink | null>(null);
  const [editSlug, setEditSlug] = useState('');
  const [editError, setEditError] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [deleting, setDeleting] = useState<ShortLink | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const copyTimer = useRef<number | null>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  const editHelpId = useId();

  useEffect(
    () => () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (editing) {
      setEditSlug(editing.slug);
      setEditError('');
      const timer = window.setTimeout(() => editInputRef.current?.focus(), 40);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [editing]);

  async function handleCopy(link: ShortLink) {
    const ok = await copyText(link.shortUrl);
    if (!ok) {
      setTableError('Your browser blocked copying. Open the short link and copy it from the address bar.');
      return;
    }
    setTableError('');
    setCopiedId(link.id);
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopiedId(null), 1800);
  }

  async function toggleActive(link: ShortLink) {
    setBusyId(link.id);
    setTableError('');
    try {
      await api.patch(`/links/${link.id}`, { isActive: !link.isActive });
      onChanged();
    } catch (error) {
      setTableError(error instanceof ApiError ? error.message : 'The link could not be updated. Try again.');
    } finally {
      setBusyId(null);
    }
  }

  async function saveEdit() {
    if (!editing || editSaving) return;
    const clean = editSlug.trim().toLowerCase();
    if (!SLUG_PATTERN.test(clean)) {
      setEditError('Use 3 to 32 lowercase letters, numbers or single hyphens. Start and end with a letter or number.');
      return;
    }
    if (clean === editing.slug) {
      setEditing(null);
      return;
    }
    setEditSaving(true);
    setEditError('');
    try {
      await api.patch(`/links/${editing.id}`, { slug: clean });
      setEditing(null);
      onChanged();
    } catch (error) {
      setEditError(error instanceof ApiError ? error.message : 'The back-half could not be saved. Try again.');
    } finally {
      setEditSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError('');
    try {
      await api.delete(`/links/${deleting.id}`);
      setDeleting(null);
      onChanged();
    } catch (error) {
      setDeleteError(error instanceof ApiError ? error.message : 'The link could not be deleted. Try again.');
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <>
      {tableError ? <ErrorNotice message={tableError} /> : null}
      <div className="table-scroll">
        <table className={`data-table links-table ${compact ? 'links-table--compact' : ''}`}>
          <thead>
            <tr>
              <th scope="col">Link</th>
              <th scope="col" className="num">
                Clicks
              </th>
              <th scope="col">Status</th>
              <th scope="col">Created</th>
              <th scope="col" className="actions-head">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {links.map((link) => {
              const busy = busyId === link.id;
              const copied = copiedId === link.id;
              return (
                <tr key={link.id}>
                  <td data-label="Link" className="cell-link">
                    <div className="link-cell">
                      <a href={link.shortUrl} target="_blank" rel="noreferrer" className="link-cell__short" title={link.shortUrl}>
                        {link.shortUrl.replace(/^https?:\/\//i, '')}
                      </a>
                      <span className="link-cell__long" title={link.longUrl}>
                        {shortenMiddle(displayHost(link.longUrl), 58)}
                      </span>
                    </div>
                  </td>
                  <td data-label="Clicks" className="num cell-clicks">
                    {formatNumber(link.clicks)}
                  </td>
                  <td data-label="Status">
                    <span className={`status-pill ${link.isActive ? 'status-pill--on' : 'status-pill--off'}`}>
                      {link.isActive ? 'Active' : 'Paused'}
                    </span>
                  </td>
                  <td data-label="Created" className="cell-date">
                    {formatDate(link.createdAt, false)}
                  </td>
                  <td className="cell-actions">
                    <div className="row-actions">
                      <button
                        type="button"
                        className="icon-btn icon-btn--quiet"
                        onClick={() => handleCopy(link)}
                        aria-label={copied ? `Copied ${link.slug}` : `Copy short link for ${link.slug}`}
                        title={copied ? 'Copied' : 'Copy short link'}
                      >
                        {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--quiet"
                        onClick={() => navigate(`/qr?link=${link.id}`)}
                        aria-label={`Open QR code for ${link.slug}`}
                        title="QR code"
                      >
                        <QrCode size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--quiet"
                        onClick={() => navigate(`/analytics?link=${link.id}`)}
                        aria-label={`View analytics for ${link.slug}`}
                        title="Analytics"
                      >
                        <BarChart3 size={16} aria-hidden="true" />
                      </button>
                      {!compact ? (
                        <>
                          <button
                            type="button"
                            className="icon-btn icon-btn--quiet"
                            onClick={() => setEditing(link)}
                            aria-label={`Edit back-half for ${link.slug}`}
                            title="Edit back-half"
                            disabled={busy}
                          >
                            <Pencil size={16} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn--quiet"
                            onClick={() => toggleActive(link)}
                            aria-label={link.isActive ? `Pause ${link.slug}` : `Resume ${link.slug}`}
                            title={link.isActive ? 'Pause link' : 'Resume link'}
                            disabled={busy}
                          >
                            {busy ? (
                              <Spinner size={16} />
                            ) : link.isActive ? (
                              <Pause size={16} aria-hidden="true" />
                            ) : (
                              <Play size={16} aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn--quiet icon-btn--danger"
                            onClick={() => {
                              setDeleteError('');
                              setDeleting(link);
                            }}
                            aria-label={`Delete ${link.slug}`}
                            title="Delete link"
                            disabled={busy}
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </button>
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Modal
        open={Boolean(editing)}
        onClose={editSaving ? () => undefined : () => setEditing(null)}
        title="Edit back-half"
        description="The old short link stops working as soon as you save. Any QR code made from it will point to the new address."
        size="sm"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void saveEdit();
          }}
          noValidate
        >
          <div className="field">
            <label htmlFor="edit-slug" className="field__label">
              New back-half
            </label>
            <div className={`field__control ${editError ? 'is-invalid' : ''}`}>
              <input
                ref={editInputRef}
                id="edit-slug"
                name="slug"
                type="text"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={32}
                value={editSlug}
                onChange={(event) => {
                  setEditSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32));
                  if (editError) setEditError('');
                }}
                aria-invalid={editError ? true : undefined}
                aria-describedby={editHelpId}
                disabled={editSaving}
              />
            </div>
            <p id={editHelpId} className={`field__help ${editError ? 'field__help--error' : ''}`} aria-live="polite">
              {editError || '3 to 32 characters: lowercase letters, numbers and hyphens.'}
            </p>
          </div>
          <div className="modal__actions">
            <button type="button" className="btn btn--quiet btn--md" onClick={() => setEditing(null)} disabled={editSaving}>
              Cancel
            </button>
            <button type="submit" className="btn btn--primary btn--md" disabled={editSaving} aria-busy={editSaving || undefined}>
              {editSaving ? (
                <>
                  <Spinner />
                  Saving…
                </>
              ) : (
                'Save back-half'
              )}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this link?"
        description={
          deleting
            ? `${deleting.shortUrl.replace(/^https?:\/\//i, '')} will stop redirecting and its click history will be removed. This can’t be undone.`
            : ''
        }
        confirmLabel="Delete link"
        cancelLabel="Keep link"
        tone="danger"
        busy={deleteBusy}
        error={deleteError}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}

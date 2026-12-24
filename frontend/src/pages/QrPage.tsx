import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Copy, Download, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import { api, ApiError } from '../lib/api';
import { copyText, displayHost, formatNumber, shortenMiddle } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';
import type { LinksResponse, ShortLink } from '../types';
import { stripProtocol } from '../components/LinkResult';
import { EmptyState, ErrorNotice, Skeleton } from '../components/Notices';
import { Spinner } from '../components/Spinner';

const QR_COLORS = { dark: '#2B2B2B', light: '#FEFDFF' };
const QR_OPTIONS = {
  errorCorrectionLevel: 'M' as const,
  margin: 2,
  color: QR_COLORS,
};

export function QrPage() {
  usePageTitle('QR codes');
  const [params, setParams] = useSearchParams();
  const [links, setLinks] = useState<ShortLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [qrData, setQrData] = useState('');
  const [qrError, setQrError] = useState('');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState<'png' | 'svg' | null>(null);
  const [downloadError, setDownloadError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    api
      .get<LinksResponse>('/links?limit=100&page=1', controller.signal)
      .then((data) => setLinks(data.links))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof ApiError ? err.message : 'Your links could not be loaded. Check your connection and try again.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reloadKey]);

  const requestedId = params.get('link');
  const selected = links.find((link) => link.id === requestedId) ?? links[0] ?? null;

  useEffect(() => {
    setCopied(false);
    setDownloadError('');
    setQrError('');
    if (!selected) {
      setQrData('');
      return;
    }
    let active = true;
    setQrData('');
    QRCode.toDataURL(selected.shortUrl, { ...QR_OPTIONS, width: 880 })
      .then((url) => {
        if (active) setQrData(url);
      })
      .catch(() => {
        if (active) setQrError('The QR code couldn’t be generated. Reload the page and try again.');
      });
    return () => {
      active = false;
    };
  }, [selected]);

  async function handleCopy() {
    if (!selected) return;
    const ok = await copyText(selected.shortUrl);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      setDownloadError('Your browser blocked copying. Select the short link and copy it manually.');
    }
  }

  function triggerDownload(href: string, filename: string) {
    const anchor = document.createElement('a');
    anchor.href = href;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  function downloadPng() {
    if (!selected || !qrData) return;
    setDownloadError('');
    triggerDownload(qrData, `shortly-${selected.slug}.png`);
  }

  async function downloadSvg() {
    if (!selected || downloading) return;
    setDownloading('svg');
    setDownloadError('');
    try {
      const svg = await QRCode.toString(selected.shortUrl, { ...QR_OPTIONS, type: 'svg' });
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      triggerDownload(url, `shortly-${selected.slug}.svg`);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setDownloadError('The SVG couldn’t be created. Try the PNG download instead.');
    } finally {
      setDownloading(null);
    }
  }

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1 className="page-title">QR codes</h1>
          <p className="page-subtitle">Pick a link, then download its QR code as a PNG for screens or an SVG for print.</p>
        </div>
      </div>

      {error ? <ErrorNotice message={error} onRetry={() => setReloadKey((key) => key + 1)} /> : null}

      {loading && links.length === 0 ? (
        <div className="qr-layout" aria-busy="true" aria-label="Loading QR codes">
          <Skeleton className="skeleton--qr-preview" />
          <Skeleton className="skeleton--block" />
        </div>
      ) : !error && links.length === 0 ? (
        <section className="panel-card">
          <EmptyState
            icon={QrCode}
            title="No QR codes yet."
            action={
              <Link to="/dashboard" className="btn btn--primary btn--sm">
                Create a short link
              </Link>
            }
          >
            Every link gets a QR code automatically. Create your first one and come back here to download it.
          </EmptyState>
        </section>
      ) : selected ? (
        <div className="qr-layout">
          <section className="qr-preview" aria-labelledby="qr-preview-title">
            <div className="qr-preview__frame">
              {qrError ? (
                <p className="qr-preview__error" role="alert">
                  {qrError}
                </p>
              ) : qrData ? (
                <img src={qrData} width={300} height={300} alt={`QR code that opens ${selected.shortUrl}`} />
              ) : (
                <span className="qr-preview__loading" role="status">
                  <Spinner size={20} />
                  Generating QR…
                </span>
              )}
            </div>

            <div className="qr-preview__info">
              <p className="qr-preview__tag">{selected.isActive ? 'Ready to scan' : 'Link is paused'}</p>
              <h2 id="qr-preview-title" className="qr-preview__short">
                {stripProtocol(selected.shortUrl)}
              </h2>
              <p className="qr-preview__dest" title={selected.longUrl}>
                Opens {shortenMiddle(displayHost(selected.longUrl), 54)}
              </p>
              {!selected.isActive ? (
                <p className="qr-preview__note">Scans will show the link-unavailable page until you resume this link in Links.</p>
              ) : null}

              <div className="qr-preview__actions">
                <button type="button" className="btn btn--dark btn--md" onClick={downloadPng} disabled={!qrData}>
                  <Download size={16} aria-hidden="true" />
                  Download PNG
                </button>
                <button type="button" className="btn btn--quiet btn--md" onClick={() => void downloadSvg()} disabled={!qrData || downloading === 'svg'} aria-busy={downloading === 'svg' || undefined}>
                  {downloading === 'svg' ? <Spinner size={16} /> : <Download size={16} aria-hidden="true" />}
                  {downloading === 'svg' ? 'Preparing…' : 'Download SVG'}
                </button>
                <button type="button" className="btn btn--quiet btn--md" onClick={() => void handleCopy()}>
                  {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                  {copied ? 'Copied' : 'Copy link'}
                </button>
              </div>
              {downloadError ? (
                <p className="form-alert form-alert--error" role="alert">
                  {downloadError}
                </p>
              ) : null}
            </div>
          </section>

          <section className="panel-card qr-picker" aria-labelledby="qr-picker-title">
            <div className="section-head">
              <div>
                <h2 id="qr-picker-title" className="card-title">
                  Choose a link
                </h2>
                <p className="card-subtitle">Click a link to preview and download its QR code.</p>
              </div>
              <span className="qr-picker__count">{formatNumber(links.length)} total</span>
            </div>
            <ul className="qr-list">
              {links.map((link) => {
                const active = link.id === selected.id;
                return (
                  <li key={link.id}>
                    <button
                      type="button"
                      className={`qr-list__btn ${active ? 'is-active' : ''}`}
                      onClick={() => setParams({ link: link.id }, { replace: true })}
                      aria-pressed={active}
                    >
                      <span className="qr-list__icon" aria-hidden="true">
                        <QrCode size={18} />
                      </span>
                      <span className="qr-list__text">
                        <span className="qr-list__short">{stripProtocol(link.shortUrl)}</span>
                        <span className="qr-list__long">{shortenMiddle(displayHost(link.longUrl), 40)}</span>
                      </span>
                      <span className="qr-list__meta">
                        <span>{formatNumber(link.clicks)} clicks</span>
                        {!link.isActive ? <span className="status-pill status-pill--off">Paused</span> : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      ) : null}
    </div>
  );
}

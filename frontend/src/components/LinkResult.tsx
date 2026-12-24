import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Check, Copy, QrCode } from 'lucide-react';
import type { ShortLink } from '../types';
import { copyText, displayHost, shortenMiddle } from '../lib/format';

export function stripProtocol(url: string): string {
  return url.replace(/^https?:\/\//i, '');
}

export function LinkResult({ link }: { link: ShortLink }) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setCopied(false);
    setCopyFailed(false);
  }, [link.id, link.shortUrl]);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    [],
  );

  async function handleCopy() {
    const ok = await copyText(link.shortUrl);
    if (!ok) {
      setCopyFailed(true);
      return;
    }
    setCopyFailed(false);
    setCopied(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <section className="result-ticket" aria-label="Newly created short link">
      <div className="result-ticket__main">
        <span className="result-ticket__check" aria-hidden="true">
          <Check size={18} />
        </span>
        <div className="result-ticket__text">
          <p className="result-ticket__label">Link created</p>
          <p className="result-ticket__url">{stripProtocol(link.shortUrl)}</p>
          <p className="result-ticket__destination" title={link.longUrl}>
            Opens {shortenMiddle(displayHost(link.longUrl), 64)}
          </p>
        </div>
        <span className="sr-only" aria-live="polite">
          {copied ? 'Short link copied to clipboard.' : ''}
        </span>
      </div>
      <div className="result-ticket__actions">
        <button type="button" className="btn btn--dark btn--sm" onClick={handleCopy}>
          {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy link'}
        </button>
        <Link to={`/qr?link=${link.id}`} className="btn btn--quiet btn--sm">
          <QrCode size={15} aria-hidden="true" />
          QR code
        </Link>
        <Link to={`/analytics?link=${link.id}`} className="btn btn--quiet btn--sm">
          <BarChart3 size={15} aria-hidden="true" />
          Analytics
        </Link>
      </div>
      {copyFailed ? (
        <p className="result-ticket__error" role="alert">
          Your browser blocked copying. Select the link above and copy it manually.
        </p>
      ) : null}
    </section>
  );
}

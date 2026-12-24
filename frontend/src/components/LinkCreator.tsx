import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CircleAlert, Dices, Link2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { prepareUrl, randomBackhalf } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import type { ShortLink } from '../types';
import { LinkResult } from './LinkResult';
import { Spinner } from './Spinner';

interface LinkCreatorProps {
  onCreated?: (link: ShortLink) => void;
  autoFocus?: boolean;
  autoSubmitUrl?: string | null;
  onAutoSubmitHandled?: () => void;
}

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){1,30}[a-z0-9]$/;

export function LinkCreator({
  onCreated,
  autoFocus = false,
  autoSubmitUrl = null,
  onAutoSubmitHandled,
}: LinkCreatorProps) {
  const { config, refresh } = useAuth();
  const [url, setUrl] = useState('');
  const [backhalf, setBackhalf] = useState('');
  const [urlError, setUrlError] = useState('');
  const [slugError, setSlugError] = useState('');
  const [formError, setFormError] = useState('');
  const [gate, setGate] = useState<ApiError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<ShortLink | null>(null);
  const urlRef = useRef<HTMLInputElement>(null);
  const autoSubmittedRef = useRef<string | null>(null);
  const urlId = useId();
  const slugId = useId();
  const urlHelpId = useId();
  const slugHelpId = useId();

  useEffect(() => {
    if (autoFocus) urlRef.current?.focus();
  }, [autoFocus]);

  async function createLink(rawUrl: string, rawSlug: string) {
    setFormError('');
    setGate(null);

    const prepared = prepareUrl(rawUrl);
    let bad = false;
    if ('error' in prepared) {
      setUrlError(prepared.error);
      bad = true;
    }
    const cleanSlug = rawSlug.trim().toLowerCase();
    if (cleanSlug && !SLUG_PATTERN.test(cleanSlug)) {
      setSlugError('Use 3 to 32 lowercase letters, numbers or single hyphens. Start and end with a letter or number.');
      bad = true;
    }
    if (bad || 'error' in prepared) {
      if ('error' in prepared) urlRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const data = await api.post<{ link: ShortLink }>('/links', {
        longUrl: prepared.url,
        ...(cleanSlug ? { slug: cleanSlug } : {}),
      });
      setCreated(data.link);
      setUrl('');
      setBackhalf('');
      setUrlError('');
      setSlugError('');
      await refresh();
      onCreated?.(data.link);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 'TRIAL_EXPIRED' || error.code === 'LINK_LIMIT_REACHED') {
          setGate(error);
        } else if (error.details?.longUrl) {
          setUrlError(error.details.longUrl);
          urlRef.current?.focus();
        } else if (error.details?.slug) {
          setSlugError(error.details.slug);
        } else {
          setFormError(error.message);
        }
      } else {
        setFormError('The link could not be created. Check your connection and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  useEffect(() => {
    if (!autoSubmitUrl) {
      autoSubmittedRef.current = null;
      return;
    }
    // Guard against React StrictMode running this effect twice on mount, which
    // would otherwise create two copies of the same pending link.
    if (autoSubmittedRef.current === autoSubmitUrl) return;
    autoSubmittedRef.current = autoSubmitUrl;
    setUrl(autoSubmitUrl);
    setBackhalf('');
    onAutoSubmitHandled?.();
    void createLink(autoSubmitUrl, '');
    // Only run when the parent hands over a pending URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSubmitUrl]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    await createLink(url, backhalf);
  }

  return (
    <div className="creator">
      <form className="creator__form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor={urlId} className="field__label">
            Long link
          </label>
          <div className={`field__control field__control--lg ${urlError ? 'is-invalid' : ''}`}>
            <Link2 size={18} aria-hidden="true" className="field__icon" />
            <input
              ref={urlRef}
              id={urlId}
              name="longUrl"
              type="url"
              inputMode="url"
              autoComplete="url"
              placeholder="https://example.com/your-long-link"
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
                if (urlError) setUrlError('');
                if (formError) setFormError('');
              }}
              aria-invalid={urlError ? true : undefined}
              aria-describedby={urlHelpId}
              disabled={submitting}
            />
          </div>
          <p id={urlHelpId} className={`field__help ${urlError ? 'field__help--error' : ''}`} aria-live="polite">
            {urlError || '\u00A0'}
          </p>
        </div>

        <div className="creator__row">
          <div className="field creator__slug-field">
            <label htmlFor={slugId} className="field__label">
              Back-half <span className="field__optional">optional</span>
            </label>
            <div className={`field__control creator__slug ${slugError ? 'is-invalid' : ''}`}>
              <span className="creator__prefix" title={config.shortBaseUrl}>
                {config.shortHost}/
              </span>
              <input
                id={slugId}
                name="slug"
                type="text"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={32}
                placeholder="back-half"
                value={backhalf}
                onChange={(event) => {
                  setBackhalf(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32));
                  if (slugError) setSlugError('');
                }}
                aria-invalid={slugError ? true : undefined}
                aria-describedby={slugHelpId}
                disabled={submitting}
              />
              <button
                type="button"
                className="icon-btn icon-btn--quiet creator__dice"
                onClick={() => {
                  setBackhalf(randomBackhalf());
                  setSlugError('');
                }}
                aria-label="Generate a random back-half"
                title="Generate a random back-half"
                disabled={submitting}
              >
                <Dices size={17} aria-hidden="true" />
              </button>
            </div>
            <p id={slugHelpId} className={`field__help ${slugError ? 'field__help--error' : ''}`} aria-live="polite">
              {slugError || '\u00A0'}
            </p>
          </div>

          <button type="submit" className="btn btn--primary btn--md creator__submit" disabled={submitting} aria-busy={submitting || undefined}>
            {submitting ? (
              <>
                <Spinner />
                Shortening…
              </>
            ) : (
              'Shorten link'
            )}
          </button>
        </div>

        {formError ? (
          <p className="form-alert form-alert--error" role="alert">
            {formError}
          </p>
        ) : null}

        {gate ? (
          <div className="notice notice--gate" role="alert">
            <CircleAlert size={18} aria-hidden="true" />
            <div className="notice__body">
              <p>{gate.message}</p>
              <Link to="/billing" className="btn btn--primary btn--sm">
                See Shortly Pro
              </Link>
            </div>
          </div>
        ) : null}
      </form>

      {created ? <LinkResult link={created} /> : null}
    </div>
  );
}

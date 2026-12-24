import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Mail, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../lib/api';
import { safeNextPath } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';
import { AuthLayout } from './AuthLayout';
import { GoogleAuthButton } from '../components/GoogleAuthButton';
import { ErrorNotice } from '../components/Notices';
import { Spinner } from '../components/Spinner';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function SignupPage() {
  usePageTitle('Create your account');
  const { user, config, loading, signup } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const nextParam = params.get('next');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const nameId = useId();
  const emailId = useId();
  const passwordId = useId();
  const nameHelpId = useId();
  const emailHelpId = useId();
  const passwordHelpId = useId();

  function destination(): string {
    const pending = Boolean(sessionStorage.getItem('shortly_pending_url'));
    if (nextParam === 'shorten' || pending) return '/dashboard?shorten=1';
    if (nextParam) return safeNextPath(nextParam, '/dashboard');
    return '/dashboard';
  }

  useEffect(() => {
    if (!loading && user) navigate(destination(), { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setFormError('');
    const nextErrors: { name?: string; email?: string; password?: string } = {};
    if (name.trim().length < 2) nextErrors.name = 'Enter your name so we know who the links belong to.';
    if (!email.trim()) nextErrors.email = 'Enter your email address.';
    else if (!EMAIL_PATTERN.test(email.trim())) nextErrors.email = 'That email address looks incomplete.';
    if (password.length < 8) nextErrors.password = 'Use at least 8 characters.';
    else if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password))
      nextErrors.password = 'Include at least one letter and one number.';
    setErrors(nextErrors);
    if (nextErrors.name) {
      nameRef.current?.focus();
      return;
    }
    if (nextErrors.email) {
      emailRef.current?.focus();
      return;
    }
    if (nextErrors.password) {
      passwordRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await signup(name.trim(), email.trim().toLowerCase(), password);
      navigate(destination(), { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.details) setErrors(error.details);
        setFormError(error.message);
      } else {
        setFormError('Your account couldn’t be created right now. Check your connection and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const loginHref = nextParam ? `/login?next=${encodeURIComponent(nextParam)}` : '/login';

  return (
    <AuthLayout
      title="Create your account."
      subtitle={`Start shortening in under a minute. Your first ${config.trialDays} days are free.`}
      footer={
        <p>
          Already have an account? <Link to={loginHref}>Log in</Link>
        </p>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {formError ? <ErrorNotice message={formError} /> : null}
        {nextParam === 'shorten' ? (
          <p className="auth-hint" role="status">
            Your link is saved for this tab. Create your account and it will be shortened next.
          </p>
        ) : null}

        <div className="field">
          <label htmlFor={nameId} className="field__label">
            Name
          </label>
          <div className={`field__control ${errors.name ? 'is-invalid' : ''}`}>
            <User size={17} aria-hidden="true" className="field__icon" />
            <input
              ref={nameRef}
              id={nameId}
              name="name"
              type="text"
              autoComplete="name"
              placeholder="Your name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (errors.name) setErrors((current) => ({ ...current, name: undefined }));
                if (formError) setFormError('');
              }}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={nameHelpId}
              disabled={submitting}
            />
          </div>
          <p id={nameHelpId} className={`field__help ${errors.name ? 'field__help--error' : ''}`} aria-live="polite">
            {errors.name || '\u00A0'}
          </p>
        </div>

        <div className="field">
          <label htmlFor={emailId} className="field__label">
            Email
          </label>
          <div className={`field__control ${errors.email ? 'is-invalid' : ''}`}>
            <Mail size={17} aria-hidden="true" className="field__icon" />
            <input
              ref={emailRef}
              id={emailId}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (errors.email) setErrors((current) => ({ ...current, email: undefined }));
                if (formError) setFormError('');
              }}
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={emailHelpId}
              disabled={submitting}
            />
          </div>
          <p id={emailHelpId} className={`field__help ${errors.email ? 'field__help--error' : ''}`} aria-live="polite">
            {errors.email || '\u00A0'}
          </p>
        </div>

        <div className="field">
          <label htmlFor={passwordId} className="field__label">
            Password
          </label>
          <div className={`field__control field__control--password ${errors.password ? 'is-invalid' : ''}`}>
            <input
              ref={passwordRef}
              id={passwordId}
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (errors.password) setErrors((current) => ({ ...current, password: undefined }));
                if (formError) setFormError('');
              }}
              aria-invalid={errors.password ? true : undefined}
              aria-describedby={passwordHelpId}
              disabled={submitting}
            />
            <button
              type="button"
              className="icon-btn icon-btn--quiet field__reveal"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              title={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
            </button>
          </div>
          <p
            id={passwordHelpId}
            className={`field__help ${errors.password ? 'field__help--error' : ''}`}
            aria-live="polite"
          >
            {errors.password || '8 characters or more, with at least one letter and one number.'}
          </p>
        </div>

        <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={submitting} aria-busy={submitting || undefined}>
          {submitting ? (
            <>
              <Spinner />
              Creating account…
            </>
          ) : (
            'Create account'
          )}
        </button>
      </form>

      {config.googleAuthEnabled ? (
        <>
          <div className="auth-divider">
            <span>or</span>
          </div>
          <GoogleAuthButton label="Sign up with Google" />
        </>
      ) : null}
    </AuthLayout>
  );
}

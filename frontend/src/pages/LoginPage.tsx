import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../lib/api';
import { safeNextPath } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';
import { AuthLayout } from './AuthLayout';
import { GoogleAuthButton } from '../components/GoogleAuthButton';
import { ErrorNotice } from '../components/Notices';
import { Spinner } from '../components/Spinner';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginPage() {
  usePageTitle('Log in');
  const { user, config, loading, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const nextParam = params.get('next');
  const oauthFailed = params.get('error') === 'google';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState(
    oauthFailed ? 'Google sign-in didn’t finish. Try again or use your email and password.' : '',
  );
  const [submitting, setSubmitting] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const emailId = useId();
  const passwordId = useId();
  const emailHelpId = useId();
  const passwordHelpId = useId();

  function destination(): string {
    const pending = Boolean(sessionStorage.getItem('shortly_pending_url'));
    if (nextParam === 'shorten') return '/dashboard?shorten=1';
    if (nextParam) return safeNextPath(nextParam, pending ? '/dashboard?shorten=1' : '/dashboard');
    return pending ? '/dashboard?shorten=1' : '/dashboard';
  }

  useEffect(() => {
    if (!loading && user) navigate(destination(), { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setFormError('');
    const nextErrors: { email?: string; password?: string } = {};
    if (!email.trim()) nextErrors.email = 'Enter the email address for your account.';
    else if (!EMAIL_PATTERN.test(email.trim())) nextErrors.email = 'That email address looks incomplete.';
    if (!password) nextErrors.password = 'Enter your password.';
    setErrors(nextErrors);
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
      await login(email.trim().toLowerCase(), password);
      navigate(destination(), { replace: true });
    } catch (error) {
      setFormError(
        error instanceof ApiError
          ? error.message
          : 'You couldn’t be signed in right now. Check your connection and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  const signupHref = nextParam ? `/signup?next=${encodeURIComponent(nextParam)}` : '/signup';

  return (
    <AuthLayout
      title="Welcome back."
      subtitle="Sign in to shorten a link, check its clicks or manage your plan."
      footer={
        <p>
          New to Shortly? <Link to={signupHref}>Create an account</Link>
        </p>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {formError ? <ErrorNotice message={formError} /> : null}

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
              autoComplete="current-password"
              placeholder="Your password"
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
          <p id={passwordHelpId} className={`field__help ${errors.password ? 'field__help--error' : ''}`} aria-live="polite">
            {errors.password || '\u00A0'}
          </p>
        </div>

        <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={submitting} aria-busy={submitting || undefined}>
          {submitting ? (
            <>
              <Spinner />
              Signing in…
            </>
          ) : (
            'Log in'
          )}
        </button>
      </form>

      {config.googleAuthEnabled ? (
        <>
          <div className="auth-divider">
            <span>or</span>
          </div>
          <GoogleAuthButton />
        </>
      ) : null}
    </AuthLayout>
  );
}

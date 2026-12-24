import { useEffect, useId, useState, type FormEvent } from 'react';
import { CircleCheck, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, ApiError } from '../lib/api';
import { formatDate, formatNumber, initialsOf } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';
import type { User } from '../types';
import { ErrorNotice } from '../components/Notices';
import { PlanBadge, planLabel } from '../components/PlanBadge';
import { Spinner } from '../components/Spinner';

interface PasswordFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  error?: string;
  help?: string;
  disabled?: boolean;
  placeholder?: string;
}

function PasswordField({ label, value, onChange, autoComplete, error, help, disabled, placeholder }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  const helpId = useId();
  return (
    <div className="field">
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      <div className={`field__control field__control--password ${error ? 'is-invalid' : ''}`}>
        <input
          id={id}
          name={autoComplete}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={helpId}
          disabled={disabled}
        />
        <button
          type="button"
          className="icon-btn icon-btn--quiet field__reveal"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={visible}
          title={visible ? 'Hide' : 'Show'}
        >
          {visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
        </button>
      </div>
      <p id={helpId} className={`field__help ${error ? 'field__help--error' : ''}`} aria-live="polite">
        {error || help || '\u00A0'}
      </p>
    </div>
  );
}

export function SettingsPage() {
  usePageTitle('Settings');
  const { user, refresh } = useAuth();

  const [name, setName] = useState(user?.name ?? '');
  const [profileError, setProfileError] = useState('');
  const [profileNotice, setProfileNotice] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const [passwordFormError, setPasswordFormError] = useState('');
  const [passwordNotice, setPasswordNotice] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);

  useEffect(() => {
    if (user) setName(user.name);
  }, [user]);

  if (!user) return null;
  const ent = user.entitlements;
  const hasPassword = user.hasPassword;

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (profileSaving) return;
    setProfileNotice('');
    setProfileError('');
    const clean = name.trim();
    if (clean.length < 2) {
      setProfileError('Enter the name you want shown in your workspace.');
      return;
    }
    if (clean.length > 60) {
      setProfileError('Keep your name under 60 characters.');
      return;
    }
    setProfileSaving(true);
    try {
      const data = await api.patch<{ user: User }>('/user/profile', { name: clean });
      setName(data.user.name);
      await refresh();
      setProfileNotice('Profile saved.');
    } catch (error) {
      setProfileError(error instanceof ApiError ? error.message : 'Your profile could not be saved. Try again.');
    } finally {
      setProfileSaving(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordSaving) return;
    setPasswordNotice('');
    setPasswordFormError('');
    setPasswordErrors({});
    const errors: { current?: string; next?: string; confirm?: string } = {};
    if (hasPassword && !currentPassword) errors.current = 'Enter your current password.';
    if (newPassword.length < 8) errors.next = 'Use at least 8 characters.';
    else if (newPassword.length > 72) errors.next = 'Use 72 characters or fewer.';
    else if (!/[a-zA-Z]/.test(newPassword) || !/[0-9]/.test(newPassword))
      errors.next = 'Include at least one letter and one number.';
    if (!confirmPassword) errors.confirm = 'Type the new password again.';
    else if (newPassword && confirmPassword !== newPassword) errors.confirm = 'Those passwords don’t match.';
    if (Object.keys(errors).length > 0) {
      setPasswordErrors(errors);
      return;
    }

    setPasswordSaving(true);
    try {
      await api.patch('/user/password', {
        ...(hasPassword ? { currentPassword } : {}),
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordNotice(hasPassword ? 'Password updated.' : 'Password set. You can now log in with your email and password too.');
      await refresh();
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 'INVALID_CURRENT_PASSWORD') {
          setPasswordErrors({ current: error.message });
        } else if (error.details) {
          setPasswordErrors({
            current: error.details.currentPassword,
            next: error.details.newPassword,
            confirm: error.details.confirmPassword,
          });
        } else {
          setPasswordFormError(error.message);
        }
      } else {
        setPasswordFormError('Your password could not be updated. Check your connection and try again.');
      }
    } finally {
      setPasswordSaving(false);
    }
  }

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Update your profile and the password you use to sign in.</p>
        </div>
      </div>

      <div className="settings-grid">
        <div className="settings-main">
          <section className="panel-card" aria-labelledby="profile-title">
            <div className="section-head">
              <div>
                <h2 id="profile-title" className="card-title">
                  Profile
                </h2>
                <p className="card-subtitle">This name appears in your greeting and on your workspace.</p>
              </div>
            </div>
            <form className="settings-form" onSubmit={handleProfileSubmit} noValidate>
              {profileNotice ? (
                <p className="notice notice--success" role="status">
                  <CircleCheck size={18} aria-hidden="true" />
                  {profileNotice}
                </p>
              ) : null}
              {profileError ? <ErrorNotice message={profileError} /> : null}
              <div className="field">
                <label htmlFor="settings-name" className="field__label">
                  Name
                </label>
                <div className={`field__control ${profileError ? 'is-invalid' : ''}`}>
                  <input
                    id="settings-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    maxLength={60}
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value);
                      if (profileError) setProfileError('');
                      if (profileNotice) setProfileNotice('');
                    }}
                    disabled={profileSaving}
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="settings-email" className="field__label">
                  Email
                </label>
                <div className="field__control field__control--readonly">
                  <input id="settings-email" name="email" type="email" value={user.email} readOnly aria-describedby="settings-email-help" />
                </div>
                <p id="settings-email-help" className="field__help">
                  Email changes aren’t available yet. Contact support if you need a different address.
                </p>
              </div>
              <div className="settings-form__actions">
                <button type="submit" className="btn btn--primary btn--md" disabled={profileSaving || name.trim() === user.name} aria-busy={profileSaving || undefined}>
                  {profileSaving ? (
                    <>
                      <Spinner />
                      Saving…
                    </>
                  ) : (
                    'Save profile'
                  )}
                </button>
              </div>
            </form>
          </section>

          <section className="panel-card" aria-labelledby="password-title">
            <div className="section-head">
              <div>
                <h2 id="password-title" className="card-title">
                  {hasPassword ? 'Change password' : 'Set a password'}
                </h2>
                <p className="card-subtitle">
                  {hasPassword
                    ? 'Use a password you don’t reuse anywhere else.'
                    : 'You signed in with Google. Add a password to sign in with your email as well.'}
                </p>
              </div>
            </div>
            <form className="settings-form" onSubmit={handlePasswordSubmit} noValidate>
              {passwordNotice ? (
                <p className="notice notice--success" role="status">
                  <CircleCheck size={18} aria-hidden="true" />
                  {passwordNotice}
                </p>
              ) : null}
              {passwordFormError ? <ErrorNotice message={passwordFormError} /> : null}
              {hasPassword ? (
                <PasswordField
                  label="Current password"
                  value={currentPassword}
                  onChange={(value) => {
                    setCurrentPassword(value);
                    if (passwordErrors.current) setPasswordErrors((current) => ({ ...current, current: undefined }));
                    if (passwordFormError) setPasswordFormError('');
                    if (passwordNotice) setPasswordNotice('');
                  }}
                  autoComplete="current-password"
                  error={passwordErrors.current}
                  disabled={passwordSaving}
                />
              ) : null}
              <div className="settings-form__row">
                <PasswordField
                  label="New password"
                  value={newPassword}
                  onChange={(value) => {
                    setNewPassword(value);
                    if (passwordErrors.next) setPasswordErrors((current) => ({ ...current, next: undefined }));
                    if (passwordFormError) setPasswordFormError('');
                    if (passwordNotice) setPasswordNotice('');
                  }}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  error={passwordErrors.next}
                  help="8 characters or more, with at least one letter and one number."
                  disabled={passwordSaving}
                />
                <PasswordField
                  label="Confirm new password"
                  value={confirmPassword}
                  onChange={(value) => {
                    setConfirmPassword(value);
                    if (passwordErrors.confirm) setPasswordErrors((current) => ({ ...current, confirm: undefined }));
                    if (passwordNotice) setPasswordNotice('');
                  }}
                  autoComplete="new-password"
                  error={passwordErrors.confirm}
                  disabled={passwordSaving}
                />
              </div>
              <div className="settings-form__actions">
                <button type="submit" className="btn btn--primary btn--md" disabled={passwordSaving} aria-busy={passwordSaving || undefined}>
                  {passwordSaving ? (
                    <>
                      <Spinner />
                      Saving…
                    </>
                  ) : hasPassword ? (
                    'Update password'
                  ) : (
                    'Set password'
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>

        <aside className="settings-aside">
          <section className="panel-card account-card" aria-labelledby="account-title">
            <span className="avatar avatar--lg" aria-hidden="true">
              {initialsOf(user.name)}
            </span>
            <h2 id="account-title" className="account-card__name">
              {user.name}
            </h2>
            <p className="account-card__email">{user.email}</p>
            <PlanBadge entitlements={ent} />
            <dl className="account-facts">
              <div>
                <dt>Member since</dt>
                <dd>{formatDate(user.createdAt)}</dd>
              </div>
              <div>
                <dt>Plan</dt>
                <dd>{planLabel(ent)}</dd>
              </div>
              <div>
                <dt>{ent.status === 'ACTIVE' ? 'Pro access until' : 'Trial ends'}</dt>
                <dd>{formatDate(ent.status === 'ACTIVE' ? user.accessUntil : user.trialEndsAt)}</dd>
              </div>
              <div>
                <dt>Sign-in methods</dt>
                <dd>
                  {[user.googleConnected ? 'Google' : null, user.hasPassword ? 'Email and password' : null].filter(Boolean).join(', ') || 'Email'}
                </dd>
              </div>
              {ent.status === 'TRIAL' && ent.linkLimit ? (
                <div>
                  <dt>Links used in trial</dt>
                  <dd>
                    {formatNumber(Math.min(ent.linksUsed, ent.linkLimit))} of {formatNumber(ent.linkLimit)}
                  </dd>
                </div>
              ) : null}
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}

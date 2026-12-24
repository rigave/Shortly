import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Logo } from '../components/Logo';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  const { config } = useAuth();
  const facts = [
    `${config.trialDays} days free, no card needed`,
    'A QR code with every short link',
    'Clicks by day, source and country',
  ];

  return (
    <div className="auth-page">
      <div className="auth-top">
        <Logo />
        <Link to="/" className="auth-top__back">
          Back to home
        </Link>
      </div>
      <div className="auth-shell">
        <aside className="auth-aside" aria-label="About Shortly">
          <div className="auth-aside__copy">
            <h2>Good links, cut short.</h2>
            <p>Sign in and turn your next long URL into something people actually want to tap.</p>
          </div>
          <ul className="auth-aside__facts">
            {facts.map((fact) => (
              <li key={fact}>
                <Check size={17} aria-hidden="true" />
                {fact}
              </li>
            ))}
          </ul>
          <div className="auth-aside__specimen" aria-hidden="true">
            <span className="auth-aside__host">{config.shortHost}/</span>
            <span className="auth-aside__slug">spring-drop</span>
          </div>
        </aside>
        <main className="auth-main">
          <div className="auth-main__head">
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
          {children}
          <div className="auth-foot">{footer}</div>
        </main>
      </div>
    </div>
  );
}

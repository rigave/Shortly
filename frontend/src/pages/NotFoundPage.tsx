import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePageTitle } from '../lib/usePageTitle';
import { Logo } from '../components/Logo';

export function NotFoundPage() {
  usePageTitle('Page not found');
  const { user } = useAuth();
  return (
    <div className="not-found">
      <header className="not-found__top">
        <Logo />
      </header>
      <main className="not-found__main">
        <p className="not-found__code" aria-hidden="true">
          404
        </p>
        <h1>This page took a wrong turn.</h1>
        <p>The address may be mistyped, or the page moved somewhere shorter.</p>
        <Link to={user ? '/dashboard' : '/'} className="btn btn--primary btn--lg">
          {user ? 'Open your dashboard' : 'Back to Shortly'}
        </Link>
      </main>
    </div>
  );
}

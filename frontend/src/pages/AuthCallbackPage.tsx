import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Logo } from '../components/Logo';
import { Spinner } from '../components/Spinner';

export function AuthCallbackPage() {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    (async () => {
      const user = await refresh();
      if (!user) {
        navigate('/login?error=google', { replace: true });
        return;
      }
      const pending = Boolean(sessionStorage.getItem('shortly_pending_url'));
      navigate(pending ? '/dashboard?shorten=1' : '/dashboard', { replace: true });
    })();
  }, [navigate, refresh]);

  return (
    <div className="route-loader">
      <Logo />
      <span className="route-loader__status" role="status">
        <Spinner size={18} />
        Signing you in…
      </span>
    </div>
  );
}

import { Link } from 'react-router-dom';

interface LogoProps {
  to?: string;
  tone?: 'ink' | 'paper';
  className?: string;
}

export function Logo({ to = '/', tone = 'ink', className = '' }: LogoProps) {
  return (
    <Link to={to} className={`brand brand--${tone} ${className}`.trim()} aria-label="Shortly home">
      <svg className="brand__mark" viewBox="0 0 40 40" width="36" height="36" aria-hidden="true">
        <rect className="brand__tile" width="40" height="40" rx="13" />
        <path className="brand__chain brand__chain--a" d="M17.6 24.4l5-9" />
        <path
          className="brand__chain brand__chain--a"
          d="M15.3 16.7l-2.4 2.4a5.2 5.2 0 007.4 7.4l2.4-2.4"
        />
        <path
          className="brand__chain brand__chain--b"
          d="M24.7 23.3l2.4-2.4a5.2 5.2 0 00-7.4-7.4l-2.4 2.4"
        />
      </svg>
      <span className="brand__word">Shortly</span>
    </Link>
  );
}

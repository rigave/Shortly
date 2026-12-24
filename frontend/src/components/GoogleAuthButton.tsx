export function GoogleAuthButton({ label = 'Continue with Google' }: { label?: string }) {
  return (
    <a href="/api/auth/google" className="btn btn--google btn--lg btn--block">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 01-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.2 0 6-.9 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.9-2.1-6.8-5H1.2v3.1A12 12 0 0012 24z"
        />
        <path fill="#FBBC05" d="M5.2 14.3a7.2 7.2 0 010-4.6V6.6H1.2a12 12 0 000 10.8l4-3.1z" />
        <path
          fill="#EA4335"
          d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 001.2 6.6l4 3.1c.9-2.9 3.6-4.9 6.8-4.9z"
        />
      </svg>
      {label}
    </a>
  );
}

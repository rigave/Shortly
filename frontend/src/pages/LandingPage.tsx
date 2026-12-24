import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Link2, Scissors } from 'lucide-react';
import QRCode from 'qrcode';
import { useAuth } from '../context/AuthContext';
import { prepareUrl } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';
import { Logo } from '../components/Logo';

const SAMPLE_BARS = [34, 52, 41, 68, 57, 82, 74, 61, 93, 70, 84, 100];

const STEPS = [
  {
    number: '01',
    title: 'Paste the destination.',
    text: 'Any http or https link works, however long the address.',
  },
  {
    number: '02',
    title: 'Pick a back-half.',
    text: 'Keep the random code or swap it for words people remember.',
  },
  {
    number: '03',
    title: 'Share it your way.',
    text: 'Send the short link or download its QR code as PNG or SVG.',
  },
];

const PRO_FEATURES = [
  'Unlimited short links',
  'Custom back-halves people remember',
  'QR codes ready for print, in PNG or SVG',
  'Clicks by day, source, device and country',
  'Existing links stay live if you leave',
];

const FAQS = [
  {
    question: 'What happens after the 14-day trial?',
    answer:
      'Your workspace becomes read-only. Every link you already made keeps redirecting, and you can still see its clicks and QR codes. Creating new links needs Shortly Pro at ₹99 a month.',
  },
  {
    question: 'Do I need a card to start?',
    answer:
      'No. Create an account, paste your first link and use the full trial without entering payment details. You only pay when you choose Pro or when the trial ends and you want to keep creating links.',
  },
  {
    question: 'How do QR codes and click tracking work?',
    answer:
      'Every short link gets a QR code that points to the same place. Each tap loads your destination quickly, and Shortly records the day, source, device and country so the numbers in Analytics mean something.',
  },
  {
    question: 'Can I cancel Pro?',
    answer:
      'Yes. Cancel from the Billing page and Pro stays active until the end of the period you paid for. Your links keep working after that; you just can’t add new ones without Pro.',
  },
];

export function LandingPage() {
  usePageTitle('Long links, cut to size');
  const { user, config, loading } = useAuth();
  const navigate = useNavigate();
  const [heroUrl, setHeroUrl] = useState('');
  const [heroError, setHeroError] = useState('');
  const [exampleQr, setExampleQr] = useState('');
  const heroInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL('https://example.com', {
      width: 320,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#2B2B2B', light: '#F6F4FC' },
    })
      .then((dataUrl) => {
        if (active) setExampleQr(dataUrl);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const startHref = user ? '/dashboard' : '/signup';
  const priceLabel = config.price.display;
  const trialDays = config.trialDays;
  const slugExample = 'spring-drop';

  function handleHeroSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const prepared = prepareUrl(heroUrl);
    if ('error' in prepared) {
      setHeroError(prepared.error);
      heroInputRef.current?.focus();
      return;
    }
    setHeroError('');
    sessionStorage.setItem('shortly_pending_url', prepared.url);
    navigate(user ? '/dashboard?shorten=1' : '/signup?next=shorten');
  }

  return (
    <div className="landing">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="site-head">
        <div className="container site-head__inner">
          <Logo />
          <nav className="site-nav" aria-label="Primary">
            <a href="#how">How it works</a>
            <a href="#product">Product</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="site-head__actions">
            {user ? (
              <Link to="/dashboard" className="btn btn--primary btn--sm">
                Open dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="site-head__login">
                  Log in
                </Link>
                <Link to="/signup" className="btn btn--primary btn--md">
                  Start free trial
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main">
        <section className="hero" aria-labelledby="hero-title">
          <div className="container hero__grid">
            <div className="hero__copy">
              <h1 id="hero-title" className="hero__title">
                Long links,
                <br />
                cut to size.
              </h1>
              <p className="hero__lede">
                Short links with QR codes and click counts, free for {trialDays} days.
              </p>
              <div className="hero__actions">
                <Link to={startHref} className="btn btn--primary btn--lg">
                  {user ? 'Open your dashboard' : 'Start free trial'}
                </Link>
                <a href="#how" className="btn btn--quiet btn--lg">
                  See how it works
                </a>
              </div>
              {!user && !loading ? (
                <p className="hero__note">Then {priceLabel} a month. No card needed to start.</p>
              ) : null}
            </div>

            <div className="hero-stage">
              <span className="hero-stage__sticker">{trialDays} days free</span>
              <div className="hero-stage__sheet">
                <h2 className="hero-stage__title">Make a short link right now.</h2>
                <form className="hero-try" onSubmit={handleHeroSubmit} noValidate>
                  <label htmlFor="hero-url" className="hero-try__label">
                    Your long link
                  </label>
                  <div className={`hero-try__field ${heroError ? 'is-invalid' : ''}`}>
                    <Link2 size={18} aria-hidden="true" />
                    <input
                      ref={heroInputRef}
                      id="hero-url"
                      name="url"
                      type="url"
                      inputMode="url"
                      autoComplete="url"
                      placeholder="https://example.com/spring-sale?utm_source=..."
                      value={heroUrl}
                      onChange={(event) => {
                        setHeroUrl(event.target.value);
                        if (heroError) setHeroError('');
                      }}
                      aria-invalid={heroError ? true : undefined}
                      aria-describedby="hero-url-help"
                    />
                  </div>
                  <p id="hero-url-help" className={`hero-try__help ${heroError ? 'is-error' : ''}`} aria-live="polite">
                    {heroError || 'Paste it here. We’ll ask you to sign in, then shorten it for you.'}
                  </p>
                  <button type="submit" className="btn btn--primary btn--lg hero-try__submit">
                    <Scissors size={18} aria-hidden="true" />
                    Shorten it
                  </button>
                </form>

                <div className="specimen" aria-label="Example of a link before and after Shortly">
                  <div className="specimen__row specimen__row--before">
                    <span className="specimen__tag">Before</span>
                    <span className="specimen__url">
                      example.com/journal/2026/spring-lookbook?utm_source=newsletter&amp;utm_medium=email
                    </span>
                  </div>
                  <div className="specimen__row specimen__row--after">
                    <span className="specimen__tag">After</span>
                    <span className="specimen__short">
                      <span className="specimen__host">{config.shortHost}/</span>
                      {slugExample}
                    </span>
                  </div>
                  <p className="specimen__caption">Example link. Yours will use your own words and destination.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="how" className="how" aria-labelledby="how-title">
          <div className="container how__grid">
            <div className="how__intro">
              <h2 id="how-title">Paste once. Share anywhere.</h2>
              <p>Three small steps stand between a bulky URL and a link people actually tap.</p>
            </div>
            <ol className="steps">
              {STEPS.map((step) => (
                <li key={step.number} className="steps__item">
                  <span className="steps__number" aria-hidden="true">
                    {step.number}
                  </span>
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="product" className="product" aria-labelledby="product-title">
          <div className="container">
            <div className="product__lead">
              <h2 id="product-title">More than a shorter URL.</h2>
              <p>Every link carries its own QR code and click history, ready the moment you share it.</p>
            </div>
            <div className="product__grid">
              <article className="panel panel--yellow">
                <h3>Back-halves that sound like you.</h3>
                <p>Swap the random code for words your audience will remember, like a campaign or a product drop.</p>
                <div className="anatomy" role="img" aria-label={`Example short link: ${config.shortHost} slash ${slugExample}`}>
                  <span className="anatomy__host">{config.shortHost}</span>
                  <span className="anatomy__slash">/</span>
                  <span className="anatomy__slug">{slugExample}</span>
                </div>
                <p className="panel__caption">One short address. Easy to say out loud, print on a label or read from a screen.</p>
              </article>

              <div className="product__stack">
                <article className="panel panel--violet">
                  <div className="panel__copy">
                    <h3>Scan-ready from day one.</h3>
                    <p>Download a QR code for any link as a crisp PNG or SVG.</p>
                  </div>
                  <figure className="qr-frame">
                    {exampleQr ? (
                      <img
                        src={exampleQr}
                        width={164}
                        height={164}
                        alt="Example QR code that opens example.com"
                        loading="lazy"
                      />
                    ) : (
                      <span className="qr-frame__loading">Rendering example…</span>
                    )}
                    <figcaption>Example code</figcaption>
                  </figure>
                </article>

                <article className="panel panel--surface">
                  <div className="panel__copy">
                    <h3>Click history, not guesswork.</h3>
                    <p>See which days, sources, devices and countries bring the most taps.</p>
                  </div>
                  <div className="mini-chart" role="img" aria-label="Sample bar chart showing clicks rising and falling across twelve days">
                    <div className="mini-chart__bars" aria-hidden="true">
                      {SAMPLE_BARS.map((value, index) => (
                        <span key={index} className="mini-chart__bar" style={{ height: `${value}%` }} />
                      ))}
                    </div>
                    <span className="mini-chart__tag">Sample view</span>
                  </div>
                </article>
              </div>
            </div>
          </div>
        </section>

        <section id="pricing" className="pricing" aria-labelledby="pricing-title">
          <div className="container pricing__grid">
            <div className="pricing__copy">
              <h2 id="pricing-title">One plan. One small price.</h2>
              <p>
                Start free for {trialDays} days. If Shortly earns a spot in your toolkit, keep every feature for{' '}
                {priceLabel} a month.
              </p>
              <div className="pricing__aside">
                <p>
                  <strong>No per-link charges.</strong> Every plan includes the same tools: links, back-halves, QR codes
                  and analytics.
                </p>
                <p>
                  <strong>Built for sharing.</strong> Newsletters, shop links, event posters and social bios all fit in
                  one tidy dashboard.
                </p>
              </div>
            </div>

            <div className="price-card">
              <div className="price-card__head">
                <h3>Shortly Pro</h3>
                <span className="price-card__trial">{trialDays}-day free trial</span>
              </div>
              <p className="price-card__price">
                <span className="price-card__amount">{priceLabel}</span>
                <span className="price-card__period">/month</span>
              </p>
              <p className="price-card__billing">Billed monthly in INR through Razorpay. Cancel anytime.</p>
              <ul className="check-list">
                {PRO_FEATURES.map((feature) => (
                  <li key={feature}>
                    <Check size={17} aria-hidden="true" />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link to={user ? '/billing' : '/signup'} className="btn btn--primary btn--lg btn--block">
                {user?.entitlements.status === 'ACTIVE' ? 'View your plan' : 'Start free trial'}
              </Link>
              <p className="price-card__fine">
                {user?.entitlements.status === 'ACTIVE' ? 'You’re on Pro. Manage it from Billing.' : 'No card needed for the trial.'}
              </p>
            </div>
          </div>
        </section>

        <section id="faq" className="faq" aria-labelledby="faq-title">
          <div className="container faq__grid">
            <div className="faq__intro">
              <h2 id="faq-title">Questions, answered.</h2>
              <p>Still unsure about something? The Billing page has the same details once you sign in.</p>
            </div>
            <div className="faq-list">
              {FAQS.map((item) => (
                <details key={item.question} className="faq-item">
                  <summary>{item.question}</summary>
                  <p>{item.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="closing" aria-labelledby="closing-title">
          <div className="container closing__inner">
            <h2 id="closing-title">Paste it. Shorten it. Send it.</h2>
            <Link to={startHref} className="btn btn--primary btn--lg">
              {user ? 'Open your dashboard' : 'Start free trial'}
            </Link>
          </div>
        </section>
      </main>

      <footer className="site-foot">
        <div className="container site-foot__inner">
          <Logo />
          <nav className="site-foot__nav" aria-label="Footer">
            <a href="#how">How it works</a>
            <a href="#product">Product</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
          </nav>
          <p className="site-foot__note">Short links, QR codes and click counts. © 2026 Shortly.</p>
        </div>
      </footer>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Check, CircleAlert, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, ApiError } from '../lib/api';
import { formatDate, formatDateTime, formatNumber } from '../lib/format';
import { usePageTitle } from '../lib/usePageTitle';
import type { BillingResponse, CheckoutResponse, SubscriptionRecord } from '../types';
import { ConfirmDialog, Modal } from '../components/Modal';
import { ErrorNotice, Skeleton } from '../components/Notices';
import { PlanBadge } from '../components/PlanBadge';
import { Spinner } from '../components/Spinner';

const PRO_INCLUDES = [
  'Unlimited short links',
  'Custom back-halves',
  'PNG and SVG QR code downloads',
  'Clicks by day, source, device and country',
  'Existing links stay live after you leave',
];

type RazorpaySuccess = {
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_signature: string;
};

type RazorpayConstructor = new (options: Record<string, unknown>) => { open: () => void };

let razorpayScriptPromise: Promise<boolean> | null = null;

function loadRazorpayScript(): Promise<boolean> {
  const existing = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
  if (existing) return Promise.resolve(true);
  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => {
        razorpayScriptPromise = null;
        script.remove();
        resolve(false);
      };
      document.body.appendChild(script);
    });
  }
  return razorpayScriptPromise;
}

const SUBSCRIPTION_STATUS_LABELS: Record<string, string> = {
  CREATED: 'Started',
  ACTIVE: 'Paid',
  CANCELLING: 'Cancels at period end',
  CANCELLED: 'Cancelled',
  COMPLETED: 'Completed',
  HALTED: 'Payment stopped',
  EXPIRED: 'Expired',
  PENDING: 'Pending',
};

function formatAmount(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: amount % 100 === 0 ? 0 : 2,
    }).format(amount / 100);
  } catch {
    return `${currency} ${(amount / 100).toFixed(2)}`;
  }
}

function BillingSkeleton() {
  return (
    <div className="page-stack" aria-busy="true" aria-label="Loading billing">
      <Skeleton className="skeleton--title" />
      <div className="billing-grid">
        <Skeleton className="skeleton--billing-plan" />
        <Skeleton className="skeleton--block" />
      </div>
    </div>
  );
}

function statusTone(status: SubscriptionRecord['status']): string {
  if (status === 'ACTIVE') return 'status-pill--on';
  if (status === 'HALTED' || status === 'EXPIRED') return 'status-pill--off';
  if (status === 'CREATED' || status === 'PENDING') return 'status-pill--pending';
  return 'status-pill--neutral';
}

export function BillingPage() {
  usePageTitle('Billing');
  const { refresh } = useAuth();
  const [data, setData] = useState<BillingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [processing, setProcessing] = useState<'checkout' | 'verifying' | null>(null);
  const [actionError, setActionError] = useState('');

  const [mockOpen, setMockOpen] = useState(false);
  const [mockBusy, setMockBusy] = useState(false);
  const [mockError, setMockError] = useState('');

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState('');

  const loadBilling = useCallback(async () => {
    try {
      const result = await api.get<BillingResponse>('/billing');
      setData(result);
      setError('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Billing details could not be loaded. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void loadBilling();
  }, [loadBilling, reloadKey]);

  async function finishVerification(payload: Record<string, unknown>) {
    setProcessing('verifying');
    setActionError('');
    try {
      await api.post('/billing/verify', payload);
      await refresh();
      await loadBilling();
      setMockOpen(false);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'The payment could not be confirmed. If money left your account, contact support before paying again.';
      if (payload.mock) setMockError(message);
      else setActionError(message);
    } finally {
      setProcessing(null);
      setMockBusy(false);
    }
  }

  async function startUpgrade() {
    if (!data || processing) return;
    setActionError('');
    if (!data.paymentsMock && !data.razorpayConfigured) {
      setActionError('Card payments are not connected yet. Add Razorpay keys on the server to accept upgrades.');
      return;
    }
    setProcessing('checkout');
    try {
      const checkout = await api.post<CheckoutResponse>('/billing/checkout');
      if (checkout.mode === 'mock') {
        setMockError('');
        setMockOpen(true);
        setProcessing(null);
        return;
      }
      const loaded = await loadRazorpayScript();
      const RazorpayCtor = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
      if (!loaded || !RazorpayCtor || !checkout.keyId || !checkout.subscriptionId) {
        throw new ApiError('Razorpay Checkout could not load. Check your connection or disable script blockers, then try again.');
      }
      const checkoutWindow = new RazorpayCtor({
        key: checkout.keyId,
        subscription_id: checkout.subscriptionId,
        name: checkout.name || 'Shortly Pro',
        description: checkout.description || 'Monthly Pro plan',
        prefill: checkout.prefill,
        theme: { color: '#6558E8' },
        handler: (response: RazorpaySuccess) => {
          void finishVerification({ ...response });
        },
        modal: {
          ondismiss: () => {
            setProcessing(null);
          },
        },
      });
      checkoutWindow.open();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Checkout could not start. Try again in a moment.');
      setProcessing(null);
    }
  }

  async function confirmCancel() {
    if (cancelBusy) return;
    setCancelBusy(true);
    setCancelError('');
    try {
      await api.post('/billing/cancel');
      setCancelOpen(false);
      await refresh();
      await loadBilling();
    } catch (err) {
      setCancelError(err instanceof ApiError ? err.message : 'Your plan could not be cancelled right now. Try again in a moment.');
    } finally {
      setCancelBusy(false);
    }
  }

  const ent = data?.entitlements;
  const latestSubscription = data?.subscriptions[0] ?? null;
  const cancelling =
    ent?.status === 'ACTIVE' &&
    latestSubscription !== null &&
    (latestSubscription.status === 'CANCELLING' || latestSubscription.status === 'CANCELLED');
  const canCancel =
    ent?.status === 'ACTIVE' &&
    latestSubscription !== null &&
    latestSubscription.status === 'ACTIVE' &&
    Boolean(latestSubscription.razorpaySubscriptionId);

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1 className="page-title">Billing</h1>
          <p className="page-subtitle">Manage your Shortly Pro plan, payment method and receipts.</p>
        </div>
      </div>

      {error && !data ? <ErrorNotice message={error} onRetry={() => setReloadKey((key) => key + 1)} /> : null}
      {loading && !data ? <BillingSkeleton /> : null}

      {data && ent ? (
        <div className="billing-grid">
          <div className="billing-main">
            <section className="panel-card billing-plan" aria-labelledby="billing-plan-title">
              <div className="billing-plan__top">
                <PlanBadge entitlements={ent} />
                <span className="billing-plan__price-inline">
                  {data.price.display}
                  <span>/month</span>
                </span>
              </div>

              {actionError ? <ErrorNotice message={actionError} /> : null}

              {ent.status === 'ACTIVE' ? (
                <>
                  <h2 id="billing-plan-title" className="billing-plan__title">
                    Shortly Pro is active.
                  </h2>
                  <p className="billing-plan__text">
                    Unlimited links, QR codes and click analytics are open.
                    {ent.accessUntil ? ` Your plan is paid through ${formatDate(ent.accessUntil)}.` : ''}
                  </p>
                  {cancelling ? (
                    <div className="notice notice--info" role="status">
                      <CircleAlert size={18} aria-hidden="true" />
                      <div className="notice__body">
                        <p>
                          Your plan won’t renew. Pro stays active until {formatDate(ent.accessUntil)}, then your workspace becomes read-only.
                        </p>
                      </div>
                    </div>
                  ) : ent.accessUntil ? (
                    <dl className="billing-facts">
                      <div>
                        <dt>Next renewal</dt>
                        <dd>{formatDate(ent.accessUntil)}</dd>
                      </div>
                      <div>
                        <dt>Amount</dt>
                        <dd>
                          {data.price.display} per month
                        </dd>
                      </div>
                      <div>
                        <dt>Payment method</dt>
                        <dd>Razorpay</dd>
                      </div>
                    </dl>
                  ) : null}
                  {canCancel ? (
                    <div className="billing-plan__actions">
                      <button type="button" className="btn btn--quiet btn--md" onClick={() => { setCancelError(''); setCancelOpen(true); }}>
                        Cancel at period end
                      </button>
                    </div>
                  ) : null}
                </>
              ) : (
                <>
                  <h2 id="billing-plan-title" className="billing-plan__title">
                    {ent.status === 'TRIAL'
                      ? `${ent.daysLeft} ${ent.daysLeft === 1 ? 'day' : 'days'} left in your trial.`
                      : ent.plan === 'PRO'
                        ? 'Your Pro plan has ended.'
                        : 'Your trial has ended.'}
                  </h2>
                  <p className="billing-plan__text">
                    {ent.status === 'TRIAL' ? (
                      <>
                        You have full access until {formatDate(ent.trialEndsAt)}. There’s no card on file and you won’t be charged
                        automatically. Upgrade whenever you want to keep creating links after that.
                      </>
                    ) : (
                      <>
                        Your existing links keep redirecting and your reports stay available. Upgrade to create new links and keep
                        tracking clicks on Shortly Pro.
                      </>
                    )}
                  </p>

                  {ent.status === 'TRIAL' ? (
                    <>
                      <div className="meter">
                        <div className="meter__row">
                          <span>Trial days left</span>
                          <span className="meter__value">
                            {ent.daysLeft} of {ent.trialDaysTotal}
                          </span>
                        </div>
                        <div
                          className="meter__track"
                          role="progressbar"
                          aria-label="Trial days left"
                          aria-valuemin={0}
                          aria-valuemax={ent.trialDaysTotal}
                          aria-valuenow={ent.daysLeft}
                        >
                          <span
                            className="meter__fill"
                            style={{ width: `${Math.min(100, Math.max(0, (ent.daysLeft / ent.trialDaysTotal) * 100))}%` }}
                          />
                        </div>
                      </div>
                      {ent.linkLimit ? (
                        <div className="meter">
                          <div className="meter__row">
                            <span>Links created in trial</span>
                            <span className="meter__value">
                              {Math.min(ent.linksUsed, ent.linkLimit)} of {ent.linkLimit}
                            </span>
                          </div>
                          <div
                            className="meter__track"
                            role="progressbar"
                            aria-label="Links created in trial"
                            aria-valuemin={0}
                            aria-valuemax={ent.linkLimit}
                            aria-valuenow={Math.min(ent.linksUsed, ent.linkLimit)}
                          >
                            <span
                              className="meter__fill meter__fill--violet"
                              style={{ width: `${Math.min(100, (ent.linksUsed / ent.linkLimit) * 100)}%` }}
                            />
                          </div>
                        </div>
                      ) : null}
                    </>
                  ) : null}

                  <div className="billing-plan__checkout">
                    <button
                      type="button"
                      className="btn btn--primary btn--lg"
                      onClick={() => void startUpgrade()}
                      disabled={processing !== null}
                      aria-busy={processing !== null || undefined}
                    >
                      {processing ? (
                        <>
                          <Spinner />
                          {processing === 'checkout' ? 'Opening checkout…' : 'Confirming payment…'}
                        </>
                      ) : (
                        `${ent.status === 'TRIAL' ? 'Upgrade to Pro' : 'Continue with Pro'} for ${data.price.display}/month`
                      )}
                    </button>
                    <p className="billing-plan__fine">
                      {data.paymentsMock
                        ? 'Test mode is on for local development. No real charge will be made.'
                        : 'Secure checkout by Razorpay. Cards, UPI and netbanking accepted.'}
                    </p>
                  </div>
                </>
              )}
            </section>

            <section className="panel-card billing-history" aria-labelledby="billing-history-title">
              <div className="section-head">
                <div>
                  <h2 id="billing-history-title" className="card-title">
                    Payment history
                  </h2>
                  <p className="card-subtitle">Receipts for your Shortly Pro subscription.</p>
                </div>
              </div>
              {data.subscriptions.length === 0 ? (
                <p className="billing-history__empty">
                  No payments yet. After you upgrade, each monthly charge will appear here with its reference number.
                </p>
              ) : (
                <div className="table-scroll">
                  <table className="data-table billing-table">
                    <thead>
                      <tr>
                        <th scope="col">Date</th>
                        <th scope="col">Amount</th>
                        <th scope="col">Status</th>
                        <th scope="col">Reference</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.subscriptions.map((item) => (
                        <tr key={item.id}>
                          <td data-label="Date" className="cell-date">
                            {formatDateTime(item.createdAt)}
                          </td>
                          <td data-label="Amount" className="num">
                            {formatAmount(item.amount, item.currency)}
                          </td>
                          <td data-label="Status">
                            <span className={`status-pill ${statusTone(item.status)}`}>
                              {SUBSCRIPTION_STATUS_LABELS[item.status] ?? item.status}
                            </span>
                          </td>
                          <td data-label="Reference" className="cell-ref" title={item.razorpayPaymentId ?? undefined}>
                            {item.razorpayPaymentId
                              ? item.razorpayPaymentId.startsWith('test_')
                                ? 'Test payment'
                                : item.razorpayPaymentId
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <aside className="billing-side">
            <section className="panel-card billing-includes" aria-labelledby="billing-includes-title">
              <h2 id="billing-includes-title" className="card-title">
                What Pro includes
              </h2>
              <p className="billing-includes__price">
                {data.price.display}
                <span>/month</span>
              </p>
              <p className="billing-includes__note">One plan with every feature. Billed monthly in INR.</p>
              <ul className="check-list">
                {PRO_INCLUDES.map((item) => (
                  <li key={item}>
                    <Check size={17} aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </section>

            <section className="billing-trust" aria-label="Payment security">
              <ShieldCheck size={20} aria-hidden="true" />
              <div>
                <h2 className="billing-trust__title">Payments stay with Razorpay.</h2>
                <p>
                  Shortly never sees or stores your card details. Razorpay handles the charge and sends a receipt to your email.
                  {ent.status === 'TRIAL' && ent.trialDaysTotal
                    ? ` Your trial started with ${formatNumber(ent.trialDaysTotal)} free days.`
                    : ''}
                </p>
              </div>
            </section>
          </aside>
        </div>
      ) : null}

      <Modal
        open={mockOpen}
        onClose={mockBusy ? () => undefined : () => setMockOpen(false)}
        title="Complete test payment"
        description="Test mode is on for local development. This confirms a sample payment and turns on Pro for 30 days without charging a card."
        size="sm"
      >
        {mockError ? <ErrorNotice message={mockError} /> : null}
        <div className="mock-payment">
          <div className="mock-payment__row">
            <span>Shortly Pro, monthly</span>
            <strong>{data?.price.display ?? '₹99'}</strong>
          </div>
          <p className="mock-payment__note">Switch PAYMENTS_MOCK off and add your Razorpay keys to take real payments.</p>
        </div>
        <div className="modal__actions">
          <button type="button" className="btn btn--quiet btn--md" onClick={() => setMockOpen(false)} disabled={mockBusy}>
            Not now
          </button>
          <button
            type="button"
            className="btn btn--primary btn--md"
            onClick={() => void finishVerification({ mock: true })}
            disabled={mockBusy}
            aria-busy={mockBusy || undefined}
          >
            {mockBusy ? (
              <>
                <Spinner />
                Confirming…
              </>
            ) : (
              `Pay ${data?.price.display ?? '₹99'} in test mode`
            )}
          </button>
        </div>
      </Modal>

      <ConfirmDialog
        open={cancelOpen}
        title="Cancel Shortly Pro?"
        description={
          ent?.accessUntil
            ? `Your plan won’t renew. Pro stays active until ${formatDate(ent.accessUntil)}, and your links keep redirecting after that.`
            : 'Your plan won’t renew at the end of the current billing period.'
        }
        confirmLabel="Cancel plan"
        cancelLabel="Keep Pro"
        tone="danger"
        busy={cancelBusy}
        error={cancelError}
        onCancel={() => setCancelOpen(false)}
        onConfirm={() => void confirmCancel()}
      />
    </div>
  );
}

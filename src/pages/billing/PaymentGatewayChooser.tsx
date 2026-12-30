import type { PaymentProvider } from '../../api/billing/billing.api';

const GATEWAY_LABELS: Record<PaymentProvider, { name: string; detail: string }> = {
  razorpay: { name: 'Razorpay', detail: 'Pay with UPI, cards, and supported local methods.' },
  paypal: { name: 'PayPal', detail: 'Subscribe securely with your PayPal account.' },
  stripe: { name: 'Stripe', detail: 'Pay securely with supported cards and wallets.' },
};

export function PaymentGatewayChooser({
  planName,
  providers,
  checkingOut,
  currentProvider,
  onChoose,
  onClose,
}: {
  planName: string;
  providers: PaymentProvider[];
  checkingOut: boolean;
  /** Gateway of the active paid subscription, if there is one. */
  currentProvider?: string | null;
  onChoose: (provider: PaymentProvider) => void;
  onClose: () => void;
}) {
  return (
    <div
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && !checkingOut && onClose()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 3000,
        display: 'grid',
        placeItems: 'center',
        padding: 'var(--ax-space-4)',
        background: 'rgba(15,18,25,.5)',
      }}
    >
      <section
        className="ax-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-gateway-title"
        style={{ width: '100%', maxWidth: 480 }}
      >
        <div className="ax-card__header">
          <div className="ax-card__titles">
            <h2 className="ax-card__title" id="payment-gateway-title">Choose a payment method</h2>
            <p className="ax-card__subtitle">Subscribe to {planName} with automatic renewal.</p>
          </div>
          <button
            type="button"
            className="ax-btn ax-btn--ghost ax-btn--icon ax-btn--sm"
            aria-label="Close payment method selection"
            disabled={checkingOut}
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className="ax-card__body" style={{ display: 'grid', gap: 'var(--ax-space-3)' }}>
          {currentProvider && (
            <p style={{ margin: 0, color: 'var(--ax-text-muted)', fontSize: 'var(--ax-text-sm)' }}>
              Choosing a different method starts a new subscription at the full price today.
              Your current one is cancelled once the new payment is confirmed.
            </p>
          )}
          {(Object.keys(GATEWAY_LABELS) as PaymentProvider[]).map((provider) => (
            <button
              key={provider}
              type="button"
              className="ax-btn ax-btn--secondary"
              disabled={checkingOut || !providers.includes(provider)}
              onClick={() => onChoose(provider)}
              style={{ justifyContent: 'flex-start', minHeight: 64, textAlign: 'left' }}
            >
              <span style={{ display: 'grid', gap: 3 }}>
                <strong>{GATEWAY_LABELS[provider].name}</strong>
                <span style={{ color: 'var(--ax-text-muted)', fontSize: 'var(--ax-text-xs)' }}>
                  {providers.includes(provider) ? GATEWAY_LABELS[provider].detail : 'Not available yet.'}
                </span>
              </span>
            </button>
          ))}
          {providers.length === 0 && (
            <p role="alert" style={{ color: 'var(--ax-danger-500)' }}>
              No payment providers are configured. Please contact the platform administrator.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

/*
 * Phause — Billing (Extras — Plans & Subscriptions).
 *
 * Covers all 5 Billing endpoints:
 *   POST   /api/plans                         — Create plan
 *   GET    /api/plans                         — List plans (pricing cards)
 *   POST   /api/subscriptions/checkout        — Create Stripe checkout session → redirect
 *   GET    /api/subscriptions/current         — Current subscription status
 *   POST   /api/subscriptions/:id/cancel      — Cancel subscription
 */
import { useEffect, useState } from 'react';
import { PageHead } from '../../components/shell/PageHead';
import {
  listBillingPlans,
  listAdminBillingPlans,
  listPaymentGateways,
  createBillingPlan,
  updateBillingPlan,
  deactivateBillingPlan,
  createCheckoutSession,
  getCurrentSubscription,
  getBillingUsage,
  getBillingDetails,
  updateBillingDetails,
  getPaymentMethods,
  openPaymentMethodPortal,
  setDefaultPaymentMethod,
  removePaymentMethod,
  getBillingInvoices,
  getBillingReceipt,
  getBillingStatement,
  changeBillingPlan,
  selectFreeBillingPlan,
  cancelSubscription,
  type BillingPlan,
  type Subscription,
  type BillingPlanFormValues,
  type PaymentProvider,
  type BillingDetails,
  type BillingInvoice,
  type BillingUsage,
  type PaymentMethodsResponse,
} from '../../api/billing/billing.api';
import { PaymentGatewayChooser } from './PaymentGatewayChooser';
import { ApiError } from '../../api/client';
import { useApiErrorHandler } from '../../hooks/useApiErrorHandler';
import { useAuthStore } from '../../stores/auth.store';

// ── icons ─────────────────────────────────────────────────────────────────────
const IC_PLUS   = <svg className="ax-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>;
const IC_CLOSE  = <svg className="ax-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>;
const IC_CHECK  = <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>;
const IC_CANCEL = <svg className="ax-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>;
const EMPTY_BILLING_DETAILS: BillingDetails = {
  billingName: '',
  billingEmail: '',
  billingAddressLine1: '',
  billingAddressLine2: '',
  billingCity: '',
  billingPostalCode: '',
  billingCountry: '',
  taxId: '',
};

// ── Status badge ──────────────────────────────────────────────────────────────
const SUB_STATUS: Record<string, { bg: string; fg: string; label: string }> = {
  active:    { bg:'color-mix(in oklch,var(--ax-viz-emerald) 15%,transparent)', fg:'var(--ax-viz-emerald)', label:'Active' },
  trialing:  { bg:'color-mix(in oklch,var(--ax-viz-cyan) 15%,transparent)',    fg:'var(--ax-viz-cyan)',    label:'Trial' },
  past_due:  { bg:'color-mix(in oklch,var(--ax-warning-500) 15%,transparent)', fg:'var(--ax-warning-500)',label:'Past Due' },
  pending:   { bg:'color-mix(in oklch,var(--ax-warning-500) 15%,transparent)', fg:'var(--ax-warning-500)',label:'Payment pending' },
  cancelled: { bg:'color-mix(in oklch,var(--ax-danger-500) 12%,transparent)',  fg:'var(--ax-danger-500)', label:'Cancelled' },
  none:      { bg:'var(--ax-surface-subtle)', fg:'var(--ax-text-muted)', label:'No subscription' },
};
function SubStatusBadge({ status }: { status: string }) {
  const s = SUB_STATUS[status] ?? SUB_STATUS.none;
  return (
    <span style={{ display:'inline-flex', alignItems:'center', gap:4, padding:'3px 10px', borderRadius:99, background:s.bg, color:s.fg, fontSize:'var(--ax-text-sm)', fontWeight:600 }}>
      <i style={{ width:7, height:7, borderRadius:'50%', background:s.fg, flexShrink:0 }} />{s.label}
    </span>
  );
}

// ── Modal: Create Plan ────────────────────────────────────────────────────────
function CreatePlanModal({
  onClose,
  onSave,
  plan,
}: {
  onClose: () => void;
  onSave: (p: BillingPlan) => void;
  plan?: BillingPlan;
}) {
  const EMPTY: BillingPlanFormValues = {
    name:'', description:'', priceMonthly:0, priceCurrency:'USD',
    features:[], maxEmployees:null, maxCampaigns:null, maxCampaignsPerDay:1, apiQuotaMonthly:null,
  };
  const [form, setForm] = useState<BillingPlanFormValues>(plan ? {
    name: plan.name,
    description: plan.description,
    priceMonthly: plan.priceMonthly,
    priceCurrency: plan.priceCurrency,
    features: plan.features,
    maxEmployees: plan.maxEmployees,
    maxCampaigns: plan.maxCampaigns,
    maxCampaignsPerDay: plan.maxCampaignsPerDay,
    apiQuotaMonthly: plan.apiQuotaMonthly,
  } : EMPTY);
  const [featInput, setFeatInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const set = <K extends keyof BillingPlanFormValues>(k: K, v: BillingPlanFormValues[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  function addFeature() {
    const t = featInput.trim();
    if (t) { set('features', [...form.features, t]); setFeatInput(''); }
  }
  function removeFeature(i: number) {
    set('features', form.features.filter((_, idx) => idx !== i));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError('');
    try {
      onSave(plan ? await updateBillingPlan(plan.id, form, plan.isActive) : await createBillingPlan(form));
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to save this plan.');
    }
    finally { setSaving(false); }
  }

  return (
    <div role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      style={{ position:'fixed', inset:0, zIndex:1000, display:'flex', alignItems:'center', justifyContent:'center', padding:'var(--ax-space-4)', background:'rgba(15,18,25,.5)', backdropFilter:'blur(4px)' }}>
      <div className="ax-card" role="dialog" aria-modal="true" aria-labelledby="cp-modal-title"
        style={{ width:'100%', maxWidth:540, maxHeight:'90vh', overflowY:'auto' }}>
        <div className="ax-card__header">
          <div className="ax-card__titles"><h2 className="ax-card__title" id="cp-modal-title">{plan ? 'Edit Billing Plan' : 'Create Billing Plan'}</h2></div>
          <button type="button" className="ax-btn ax-btn--ghost ax-btn--icon ax-btn--sm" aria-label="Close" onClick={onClose}>{IC_CLOSE}</button>
        </div>
        <form onSubmit={submit}>
          <div className="ax-card__body" style={{ display:'grid', gap:'var(--ax-space-4)' }}>
            {saveError && <div role="alert" className="ax-alert ax-alert--danger"><p className="ax-alert__message">{saveError}</p></div>}
            <div className="ax-field">
              <label className="ax-label" htmlFor="cp-name">Plan name</label>
              <input id="cp-name" className="ax-input" value={form.name} onChange={(e) => set('name', e.target.value)} required />
            </div>
            <div className="ax-field">
              <label className="ax-label" htmlFor="cp-desc">Description</label>
              <textarea id="cp-desc" className="ax-input" rows={2} value={form.description}
                onChange={(e) => set('description', e.target.value)} style={{ resize:'vertical' }} />
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'var(--ax-space-3)' }}>
              <div className="ax-field">
                <label className="ax-label" htmlFor="cp-price">Monthly price</label>
                <input id="cp-price" className="ax-input" type="number" min={0} step={0.01} value={form.priceMonthly}
                  onChange={(e) => set('priceMonthly', Number(e.target.value))} required />
              </div>
              <div className="ax-field">
                <label className="ax-label" htmlFor="cp-currency">Currency</label>
                <select id="cp-currency" className="ax-select" value={form.priceCurrency}
                  onChange={(e) => set('priceCurrency', e.target.value)}>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                  <option value="INR">INR</option>
                </select>
              </div>
            </div>
            <div className="ax-field">
              <label className="ax-label" htmlFor="cp-api-quota">Monthly API request limit (blank = unlimited)</label>
              <input id="cp-api-quota" className="ax-input" type="number" min={1} placeholder="Unlimited"
                value={form.apiQuotaMonthly ?? ''} onChange={(e) => set('apiQuotaMonthly', e.target.value ? Number(e.target.value) : null)} />
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'var(--ax-space-3)' }}>
              <div className="ax-field">
                <label className="ax-label" htmlFor="cp-emp">Max employees (blank = unlimited)</label>
                <input id="cp-emp" className="ax-input" type="number" min={1} placeholder="Unlimited"
                  value={form.maxEmployees ?? ''} onChange={(e) => set('maxEmployees', e.target.value ? Number(e.target.value) : null)} />
              </div>
              <div className="ax-field">
                <label className="ax-label" htmlFor="cp-camp">Max campaigns (blank = unlimited)</label>
                <input id="cp-camp" className="ax-input" type="number" min={1} placeholder="Unlimited"
                  value={form.maxCampaigns ?? ''} onChange={(e) => set('maxCampaigns', e.target.value ? Number(e.target.value) : null)} />
              </div>
              <div className="ax-field">
                <label className="ax-label" htmlFor="cp-daily-camp">Max campaigns per day (blank = unlimited)</label>
                <input id="cp-daily-camp" className="ax-input" type="number" min={1} placeholder="Unlimited"
                  value={form.maxCampaignsPerDay ?? ''} onChange={(e) => set('maxCampaignsPerDay', e.target.value ? Number(e.target.value) : null)} />
              </div>
            </div>
            {/* features list */}
            <div className="ax-field">
              <label className="ax-label">Features</label>
              <p className="ax-help">
                Keys: phishing_campaigns, premiumTemplates, advanced_reports, training_modules, risk_scoring,
                api_access, custom_templates, bulk_employee_import
              </p>
              <div className="ax-cluster" style={{ gap:'var(--ax-space-2)', marginBottom:'var(--ax-space-2)', flexWrap:'wrap' }}>
                {form.features.map((f, i) => (
                  <span key={i} style={{ display:'inline-flex', alignItems:'center', gap:4, padding:'2px 8px', borderRadius:99, background:'var(--ax-surface-subtle)', fontSize:'var(--ax-text-xs)' }}>
                    {f}
                    <button type="button" style={{ background:'none', border:'none', cursor:'pointer', padding:0, color:'var(--ax-text-subtle)', lineHeight:1 }} onClick={() => removeFeature(i)} aria-label={`Remove ${f}`}>×</button>
                  </span>
                ))}
              </div>
              <div className="ax-cluster" style={{ gap:'var(--ax-space-2)' }}>
                <input className="ax-input" placeholder="Add feature…" value={featInput}
                  onChange={(e) => setFeatInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addFeature())}
                  style={{ flex:1 }} />
                <button type="button" className="ax-btn ax-btn--secondary" onClick={addFeature}>Add</button>
              </div>
            </div>
          </div>
          <div className="ax-card__footer ax-cluster" style={{ justifyContent:'flex-end', gap:'var(--ax-space-3)' }}>
            <button type="button" className="ax-btn ax-btn--secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className={`ax-btn ax-btn--primary${saving ? ' is-loading':''}`} aria-busy={saving}>
              <span className="ax-btn__spinner" aria-hidden="true" />
              <span className="ax-btn__label">{plan ? 'Save changes' : 'Create plan'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Plan card ─────────────────────────────────────────────────────────────────
function PlanCard({
  plan, isCurrent, onCheckout, checkingOut,
}: {
  plan: BillingPlan;
  isCurrent: boolean;
  onCheckout: (plan: BillingPlan) => void;
  checkingOut: string | null;
}) {
  const highlighted = plan.name === 'Professional';
  return (
    <div
      className="ax-card"
      style={{
        position:'relative', display:'flex', flexDirection:'column',
        border: isCurrent ? '2px solid var(--ax-accent)' : highlighted ? '2px solid var(--ax-accent)' : undefined,
      }}
    >
      {isCurrent && (
        <span style={{ position:'absolute', top:-12, left:'50%', transform:'translateX(-50%)', background:'var(--ax-accent)', color:'var(--ax-on-accent)', fontSize:'var(--ax-text-xs)', fontWeight:700, padding:'2px 10px', borderRadius:99, whiteSpace:'nowrap' }}>
          Current plan
        </span>
      )}
      {!isCurrent && highlighted && (
        <span style={{ position:'absolute', top:-12, left:'50%', transform:'translateX(-50%)', background:'var(--ax-accent)', color:'var(--ax-on-accent)', fontSize:'var(--ax-text-xs)', fontWeight:700, padding:'2px 10px', borderRadius:99, whiteSpace:'nowrap' }}>
          Most popular
        </span>
      )}
      <div className="ax-card__body" style={{ flex:1, display:'flex', flexDirection:'column', gap:'var(--ax-space-4)' }}>
        <div>
          <h3 style={{ margin:0, fontSize:'var(--ax-text-xl)', fontWeight:'var(--ax-weight-semibold)', color:'var(--ax-text-strong)' }}>{plan.name}</h3>
          <p style={{ margin:'4px 0 0', fontSize:'var(--ax-text-sm)', color:'var(--ax-text-muted)' }}>{plan.description}</p>
        </div>
        <div style={{ display:'flex', alignItems:'baseline', gap:'var(--ax-space-1)' }}>
          <span style={{ fontSize:'var(--ax-text-3xl)', fontWeight:'var(--ax-weight-bold)', color:'var(--ax-text-strong)', fontVariantNumeric:'tabular-nums' }}>
            {plan.priceCurrency === 'USD' ? '$' : plan.priceCurrency === 'EUR' ? '€' : plan.priceCurrency === 'GBP' ? '£' : plan.priceCurrency === 'INR' ? '₹' : ''}{plan.priceMonthly}
          </span>
          <span style={{ fontSize:'var(--ax-text-sm)', color:'var(--ax-text-muted)' }}>/ month</span>
        </div>
        <ul style={{ margin:0, padding:0, listStyle:'none', display:'flex', flexDirection:'column', gap:'var(--ax-space-2)', flex:1 }}>
          {plan.features.map((f) => (
            <li key={f} style={{ display:'flex', alignItems:'flex-start', gap:'var(--ax-space-2)', fontSize:'var(--ax-text-sm)', color:'var(--ax-text)' }}>
              <span style={{ color:'var(--ax-viz-emerald)', flexShrink:0, marginTop:2 }}>{IC_CHECK}</span>
              {f}
            </li>
          ))}
          {plan.maxEmployees !== null && (
            <li style={{ display:'flex', alignItems:'flex-start', gap:'var(--ax-space-2)', fontSize:'var(--ax-text-sm)', color:'var(--ax-text-subtle)' }}>
              <span style={{ color:'var(--ax-text-subtle)', flexShrink:0, marginTop:2 }}>{IC_CHECK}</span>
              Up to {plan.maxEmployees.toLocaleString()} employees
            </li>
          )}
          {plan.maxCampaigns !== null && (
            <li style={{ display:'flex', alignItems:'flex-start', gap:'var(--ax-space-2)', fontSize:'var(--ax-text-sm)', color:'var(--ax-text-subtle)' }}>
              <span style={{ color:'var(--ax-text-subtle)', flexShrink:0, marginTop:2 }}>{IC_CHECK}</span>
              {plan.maxCampaigns} campaigns/month
            </li>
          )}
          {plan.maxCampaignsPerDay !== null && (
            <li style={{ display:'flex', alignItems:'flex-start', gap:'var(--ax-space-2)', fontSize:'var(--ax-text-sm)', color:'var(--ax-text-subtle)' }}>
              <span style={{ color:'var(--ax-text-subtle)', flexShrink:0, marginTop:2 }}>{IC_CHECK}</span>
              {plan.maxCampaignsPerDay} campaign{plan.maxCampaignsPerDay === 1 ? '' : 's'} per day
            </li>
          )}
        </ul>
        <button
          type="button"
          disabled={isCurrent || checkingOut !== null}
          className={`ax-btn ax-btn--block${isCurrent ? ' ax-btn--secondary' : ' ax-btn--primary'}${checkingOut === plan.id ? ' is-loading' : ''}`}
          aria-busy={checkingOut === plan.id}
          onClick={() => !isCurrent && onCheckout(plan)}
        >
          <span className="ax-btn__spinner" aria-hidden="true" />
          <span className="ax-btn__label">{isCurrent ? 'Current plan' : 'Upgrade'}</span>
        </button>
      </div>
    </div>
  );
}

// ── Subscription status card ──────────────────────────────────────────────────
function SubscriptionCard({ sub, onCancel, cancelling }: {
  sub: Subscription;
  onCancel: () => void;
  cancelling: boolean;
}) {
  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString('en-GB', { day:'2-digit', month:'long', year:'numeric' });

  return (
    <div className="ax-card ax-card--filled">
      <div className="ax-card__header">
        <div className="ax-card__titles">
          <h2 className="ax-card__title">Current Subscription</h2>
        </div>
        <SubStatusBadge status={sub.status} />
      </div>
      <div className="ax-card__body" style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))', gap:'var(--ax-space-5)' }}>
        <div>
          <p style={{ margin:0, fontSize:'var(--ax-text-xs)', color:'var(--ax-text-subtle)', textTransform:'uppercase', letterSpacing:'.05em' }}>Plan</p>
          <p style={{ margin:'4px 0 0', fontWeight:'var(--ax-weight-semibold)', color:'var(--ax-text-strong)' }}>{sub.planName || sub.planId}</p>
        </div>
        <div>
          <p style={{ margin:0, fontSize:'var(--ax-text-xs)', color:'var(--ax-text-subtle)', textTransform:'uppercase', letterSpacing:'.05em' }}>Period start</p>
          <p style={{ margin:'4px 0 0', color:'var(--ax-text)' }}>{fmt(sub.currentPeriodStart)}</p>
        </div>
        <div>
          <p style={{ margin:0, fontSize:'var(--ax-text-xs)', color:'var(--ax-text-subtle)', textTransform:'uppercase', letterSpacing:'.05em' }}>Period end</p>
          <p style={{ margin:'4px 0 0', color:'var(--ax-text)' }}>{fmt(sub.currentPeriodEnd)}</p>
        </div>
        {sub.gatewaySubscriptionId && (
          <div>
            <p style={{ margin:0, fontSize:'var(--ax-text-xs)', color:'var(--ax-text-subtle)', textTransform:'uppercase', letterSpacing:'.05em' }}>{sub.gatewayProvider ?? 'Payment'} subscription ID</p>
            <p style={{ margin:'4px 0 0', fontFamily:'var(--ax-font-mono)', fontSize:'var(--ax-text-xs)', color:'var(--ax-text-subtle)' }}>{sub.gatewaySubscriptionId}</p>
          </div>
        )}
      </div>
      {(sub.status === 'active' || sub.status === 'pending') && !sub.cancelAtPeriodEnd && (
        <div className="ax-card__footer ax-cluster" style={{ justifyContent:'flex-end' }}>
          <button
            type="button"
            className={`ax-btn ax-btn--danger ax-btn--ghost${cancelling ? ' is-loading' : ''}`}
            aria-busy={cancelling}
            onClick={onCancel}
          >
            <span className="ax-btn__spinner" aria-hidden="true" />
            {IC_CANCEL}
            <span className="ax-btn__label">Cancel subscription</span>
          </button>
        </div>
      )}
      {sub.cancelAtPeriodEnd && (
        <div className="ax-card__footer">
          <p style={{ margin:0, fontSize:'var(--ax-text-sm)', color:'var(--ax-warning-500)' }}>
            ⚠ {sub.gatewayProvider === 'paypal'
              ? 'Your PayPal subscription has been cancelled.'
              : `Your subscription will cancel at the end of the current billing period (${fmt(sub.currentPeriodEnd)}).`}
          </p>
        </div>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export function Billing() {
  const isPlatformAdmin = useAuthStore((state) => state.userRole === 'admin');
  const [plans, setPlans]           = useState<BillingPlan[]>([]);
  const [sub, setSub]               = useState<Subscription | null>(null);
  const [loading, setLoading]       = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [editingPlan, setEditingPlan] = useState<BillingPlan | null>(null);
  const [checkingOut, setCheckingOut] = useState<string | null>(null);
  const [paymentProviders, setPaymentProviders] = useState<PaymentProvider[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<BillingPlan | null>(null);
  const [cancelling, setCancelling]   = useState(false);
  const [toast, setToast]             = useState('');
  const [loadError, setLoadError]     = useState('');
  const [usage, setUsage] = useState<BillingUsage | null>(null);
  const [billingDetails, setBillingDetails] = useState<BillingDetails>(EMPTY_BILLING_DETAILS);
  const [billingDraft, setBillingDraft] = useState<BillingDetails>(EMPTY_BILLING_DETAILS);
  const [editingDetails, setEditingDetails] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodsResponse | null>(null);
  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);
  const [invoiceAction, setInvoiceAction] = useState('');
  const [changingPlan, setChangingPlan] = useState(false);
  const handleApiError = useApiErrorHandler();

  useEffect(() => {
    if (isPlatformAdmin) {
      listAdminBillingPlans()
        .then(setPlans)
        .catch((error: unknown) => {
          if (error instanceof ApiError && error.status === 401) {
            handleApiError(error);
            return;
          }
          setLoadError(error instanceof Error ? error.message : 'Unable to load plans.');
        })
        .finally(() => setLoading(false));
      return;
    }

    Promise.allSettled([
      listBillingPlans(),
      getCurrentSubscription(),
      listPaymentGateways(),
      getBillingUsage(),
      getBillingDetails(),
      getPaymentMethods(),
      getBillingInvoices(),
    ]).then(([plansResult, subscriptionResult, gatewaysResult, usageResult, detailsResult, methodsResult, invoicesResult]) => {
      if (plansResult.status === 'fulfilled') setPlans(plansResult.value);
      if (subscriptionResult.status === 'fulfilled') setSub(subscriptionResult.value);
      if (gatewaysResult.status === 'fulfilled') setPaymentProviders(gatewaysResult.value);
      if (usageResult.status === 'fulfilled') setUsage(usageResult.value);
      if (detailsResult.status === 'fulfilled') {
        setBillingDetails(detailsResult.value);
        setBillingDraft(detailsResult.value);
      }
      if (methodsResult.status === 'fulfilled') setPaymentMethods(methodsResult.value);
      if (invoicesResult.status === 'fulfilled') setInvoices(invoicesResult.value);

      // Redirect on 401
      for (const result of [plansResult, subscriptionResult, gatewaysResult, usageResult, detailsResult, methodsResult, invoicesResult]) {
        if (result.status === 'rejected' && result.reason instanceof ApiError && result.reason.status === 401) {
          handleApiError(result.reason);
          return;
        }
      }

      const errors = [plansResult, subscriptionResult, gatewaysResult, usageResult, detailsResult, methodsResult, invoicesResult]
        .flatMap((result) => result.status === 'rejected'
          ? [result.reason instanceof Error ? result.reason.message : 'Unable to load billing data.']
          : []);
      setLoadError(errors.join(' '));
    }).finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlatformAdmin]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  }

  function downloadFile(filename: string, content: string, contentType: string) {
    const url = URL.createObjectURL(new Blob([content], { type: contentType }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleSaveBillingDetails(event: React.FormEvent) {
    event.preventDefault();
    setSavingDetails(true);
    try {
      const updated = await updateBillingDetails(billingDraft);
      setBillingDetails(updated);
      setBillingDraft(updated);
      setEditingDetails(false);
      showToast('Billing details saved.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to save billing details.');
    } finally {
      setSavingDetails(false);
    }
  }

  async function handleAddPaymentMethod() {
    try {
      window.location.href = await openPaymentMethodPortal();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to open payment methods.');
    }
  }

  async function handleSetDefault(methodId: string) {
    setInvoiceAction(methodId);
    try {
      await setDefaultPaymentMethod(methodId);
      setPaymentMethods(await getPaymentMethods());
      showToast('Default payment method updated.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to update payment method.');
    } finally {
      setInvoiceAction('');
    }
  }

  async function handleRemoveMethod(methodId: string) {
    if (!window.confirm('Remove this saved payment method?')) return;
    setInvoiceAction(methodId);
    try {
      await removePaymentMethod(methodId);
      setPaymentMethods(await getPaymentMethods());
      showToast('Payment method removed.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to remove payment method.');
    } finally {
      setInvoiceAction('');
    }
  }

  async function handleDownloadStatement() {
    setInvoiceAction('statement');
    try {
      const statement = await getBillingStatement();
      downloadFile(statement.filename, statement.content, statement.contentType);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to download statement.');
    } finally {
      setInvoiceAction('');
    }
  }

  async function handleDownloadReceipt(invoice: BillingInvoice) {
    if (invoice.receiptUrl) {
      window.open(invoice.receiptUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (!invoice.paymentId) {
      showToast('A receipt is not available for this invoice.');
      return;
    }
    setInvoiceAction(invoice.paymentId);
    try {
      const receipt = await getBillingReceipt(invoice.paymentId);
      const content = [
        ['Invoice', receipt.id],
        ['Date', receipt.date],
        ['Description', receipt.description],
        ['Amount', `${receipt.amount.toFixed(2)} ${receipt.currency}`],
        ['Status', receipt.status],
        ['Payment provider', receipt.provider],
      ].map(([label, value]) => `"${label}","${value.replace(/"/g, '""')}"`).join('\r\n');
      downloadFile(`receipt-${receipt.id.replace(/[^a-zA-Z0-9_-]/g, '-')}.csv`, content, 'text/csv');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to download receipt.');
    } finally {
      setInvoiceAction('');
    }
  }

  function onPlanCreated(p: BillingPlan) {
    setPlans((prev) => [...prev, p]);
    setShowCreate(false);
    showToast(`Plan "${p.name}" created successfully.`);
  }

  function onPlanUpdated(updatedPlan: BillingPlan) {
    setPlans((current) => current.map((plan) => plan.id === updatedPlan.id ? updatedPlan : plan));
    setEditingPlan(null);
    showToast(`Plan "${updatedPlan.name}" updated.`);
  }

  async function handlePlanDeactivation(plan: BillingPlan) {
    if (!window.confirm(`Deactivate "${plan.name}"? Organizations on this plan keep access until they change plans.`)) return;
    try {
      await deactivateBillingPlan(plan.id);
      setPlans((current) => current.map((item) => item.id === plan.id ? { ...item, isActive: false } : item));
      showToast(`Plan "${plan.name}" deactivated.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to deactivate this plan.');
    }
  }

  async function handlePlanActivation(plan: BillingPlan) {
    try {
      onPlanUpdated(await updateBillingPlan(plan.id, {
        name: plan.name,
        description: plan.description,
        priceMonthly: plan.priceMonthly,
        priceCurrency: plan.priceCurrency,
        features: plan.features,
        maxEmployees: plan.maxEmployees,
        maxCampaigns: plan.maxCampaigns,
        maxCampaignsPerDay: plan.maxCampaignsPerDay,
        apiQuotaMonthly: plan.apiQuotaMonthly,
      }, true));
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to activate this plan.');
    }
  }

  if (isPlatformAdmin) {
    return (
      <>
        {showCreate && <CreatePlanModal onClose={() => setShowCreate(false)} onSave={onPlanCreated} />}
        {editingPlan && <CreatePlanModal plan={editingPlan} onClose={() => setEditingPlan(null)} onSave={onPlanUpdated} />}
        {toast && (
          <div role="status" aria-live="polite" style={{ position:'fixed', bottom:'var(--ax-space-6)', right:'var(--ax-space-6)', zIndex:2000, background:'var(--ax-surface-raised)', border:'1px solid var(--ax-border)', borderRadius:'var(--ax-radius-lg)', padding:'var(--ax-space-3) var(--ax-space-5)', boxShadow:'var(--ax-shadow-lg)', fontSize:'var(--ax-text-sm)', color:'var(--ax-text-strong)' }}>
            {toast}
          </div>
        )}
        <PageHead
          title="Subscription plans"
          subtitle="Create and review plans offered to organizations. Platform admins do not need an organization subscription."
          actions={
            <button type="button" className="ax-btn ax-btn--primary" onClick={() => setShowCreate(true)}>
              {IC_PLUS}<span className="ax-btn__label">Create plan</span>
            </button>
          }
        />
        {loadError && <div role="alert" className="ax-alert ax-alert--danger"><p className="ax-alert__message">{loadError}</p></div>}
        {loading ? (
          <div className="ax-skeleton" style={{ width:'100%', height:160, borderRadius:'var(--ax-radius-xl)' }} />
        ) : plans.length === 0 ? (
          <div className="ax-card"><div className="ax-card__body">
            No plans have been created yet. Create a plan to make it available in the organization billing page.
          </div></div>
        ) : (
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(280px,1fr))', gap:'var(--ax-space-5)', paddingTop:'var(--ax-space-3)' }}>
            {plans.map((plan) => (
              <article className="ax-card" key={plan.id}>
                <div className="ax-card__body" style={{ display:'grid', gap:'var(--ax-space-3)' }}>
                  <div>
                    <h2 className="ax-card__title">{plan.name}</h2>
                    {plan.description && <p className="ax-card__subtitle">{plan.description}</p>}
                    {!plan.isActive && <span className="ax-badge ax-badge--neutral">Inactive</span>}
                  </div>
                  <strong style={{ fontSize:'var(--ax-text-2xl)' }}>
                    {new Intl.NumberFormat(undefined, { style:'currency', currency:plan.priceCurrency }).format(plan.priceMonthly)}
                    <span style={{ fontSize:'var(--ax-text-sm)', fontWeight:400 }}> / month</span>
                  </strong>
                  <div style={{ fontSize:'var(--ax-text-sm)', color:'var(--ax-text-muted)' }}>
                    {plan.maxEmployees == null ? 'Unlimited seats' : `${plan.maxEmployees} seats`}
                    {' · '}
                    {plan.maxCampaigns == null ? 'Unlimited campaigns' : `${plan.maxCampaigns} campaigns`}
                    {' · '}
                    {plan.maxCampaignsPerDay == null ? 'Unlimited per day' : `${plan.maxCampaignsPerDay}/day`}
                    {' · '}
                    {plan.apiQuotaMonthly == null ? 'Unlimited API' : `${plan.apiQuotaMonthly} API calls/month`}
                  </div>
                  <ul style={{ margin:0, paddingLeft:'var(--ax-space-5)', fontSize:'var(--ax-text-sm)' }}>
                    {plan.features.map((feature) => <li key={feature}>{feature}</li>)}
                  </ul>
                  <div className="ax-cluster">
                    <button type="button" className="ax-btn ax-btn--secondary ax-btn--sm" onClick={() => setEditingPlan(plan)}>
                      Edit
                    </button>
                    {plan.isActive ? (
                                      <button type="button" className="ax-btn ax-btn--danger ax-btn--ghost ax-btn--sm" onClick={() => void handlePlanDeactivation(plan)}>
                                        Delete plan
                      </button>
                    ) : (
                      <button type="button" className="ax-btn ax-btn--primary ax-btn--sm" onClick={() => void handlePlanActivation(plan)}>
                        Activate
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </>
    );
  }

  async function handleCheckout(plan: BillingPlan, provider: PaymentProvider) {
    setCheckingOut(plan.id);
    try {
      const session = await createCheckoutSession(plan.id, provider);
      if (session.url) {
        window.location.href = session.url;
      } else {
        showToast(`No checkout URL returned by ${provider}.`);
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Failed to create checkout session.');
    } finally {
      setCheckingOut(null);
      setSelectedPlan(null);
    }
  }

  async function handlePlanSelection(plan: BillingPlan) {
    if (sub?.status === 'active' && sub.gatewaySubscriptionId) {
      if (plan.priceMonthly <= 0) {
        showToast('Cancel the current paid subscription before moving to the Free plan.');
        return;
      }
      if (sub.gatewayProvider !== 'stripe') {
        showToast(`Plan changes for ${sub.gatewayProvider ?? 'this provider'} are not supported in-app. Contact support or manage the subscription with the provider.`);
        return;
      }
      setChangingPlan(true);
      try {
        await changeBillingPlan(plan.id);
        showToast('Plan change requested. Your subscription updates after Stripe confirms payment.');
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Unable to change plan.');
      } finally {
        setChangingPlan(false);
      }
      return;
    }

    if (plan.priceMonthly <= 0) {
      setChangingPlan(true);
      try {
        await selectFreeBillingPlan(plan.id);
        setSub(await getCurrentSubscription());
        showToast('Free plan selected.');
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Unable to select plan.');
      } finally {
        setChangingPlan(false);
      }
      return;
    }
    setSelectedPlan(plan);
  }

  async function handleCancel() {
    const paypal = sub?.gatewayProvider === 'paypal';
    const confirmation = paypal
      ? 'Are you sure you want to cancel your PayPal subscription? PayPal cancellation takes effect immediately.'
      : 'Are you sure you want to cancel your subscription? It will remain active until the end of the billing period.';
    if (!window.confirm(confirmation)) return;
    setCancelling(true);
    try {
      if (!sub) return;
      const updated = await cancelSubscription(sub.id);
      setSub(updated);
      showToast(paypal
        ? 'PayPal subscription cancelled.'
        : 'Subscription cancellation scheduled at period end.');
    } catch {
      showToast('Failed to cancel subscription. Please try again.');
    } finally {
      setCancelling(false);
    }
  }

  const currentPlanId = sub && ['active', 'trialing', 'past_due'].includes(sub.status) ? sub.planId : null;

  return (
    <>
      {selectedPlan && (
        <PaymentGatewayChooser
          planName={selectedPlan.name}
          providers={paymentProviders}
          checkingOut={checkingOut === selectedPlan.id}
          onChoose={(provider) => void handleCheckout(selectedPlan, provider)}
          onClose={() => setSelectedPlan(null)}
        />
      )}
      {showCreate && <CreatePlanModal onClose={() => setShowCreate(false)} onSave={onPlanCreated} />}

      {/* toast */}
      {toast && (
        <div role="status" aria-live="polite" style={{ position:'fixed', bottom:'var(--ax-space-6)', right:'var(--ax-space-6)', zIndex:2000, background:'var(--ax-surface-raised)', border:'1px solid var(--ax-border)', borderRadius:'var(--ax-radius-lg)', padding:'var(--ax-space-3) var(--ax-space-5)', boxShadow:'var(--ax-shadow-lg)', fontSize:'var(--ax-text-sm)', color:'var(--ax-text-strong)' }}>
          {toast}
        </div>
      )}

      <PageHead
        title="Billing & Plans"
        subtitle="Manage your subscription and available billing plans."
        actions={
          <div className="ax-cluster">
            <button type="button" className="ax-btn ax-btn--secondary" disabled={invoiceAction === 'statement'} onClick={() => void handleDownloadStatement()}>
              <span className="ax-btn__label">Download statements</span>
            </button>
            <button type="button" className="ax-btn ax-btn--primary" onClick={() => document.getElementById('available-billing-plans')?.scrollIntoView({ behavior:'smooth' })}>
              <span className="ax-btn__label">Change plan</span>
            </button>
          </div>
        }
      />
      {loadError && <div role="alert" className="ax-alert ax-alert--danger"><p className="ax-alert__message">{loadError}</p></div>}

      <div style={{ display:'grid', gridTemplateColumns:'minmax(0,2fr) minmax(280px,1fr)', gap:'var(--ax-space-4)', marginBottom:'var(--ax-space-4)' }}>
        <div>
          {loading ? (
            <div className="ax-skeleton" style={{ width:'100%', height:190, borderRadius:'var(--ax-radius-xl)' }} />
          ) : sub ? (
            <SubscriptionCard sub={sub} onCancel={handleCancel} cancelling={cancelling} />
          ) : (
            <div className="ax-card"><div className="ax-card__body">
              <h2 className="ax-card__title">No active plan</h2>
              <p className="ax-card__subtitle">Choose a plan below to get started.</p>
            </div></div>
          )}
        </div>
        <section className="ax-card" aria-labelledby="billing-usage-title">
          <div className="ax-card__header">
            <div className="ax-card__titles">
              <h2 className="ax-card__title" id="billing-usage-title">Usage</h2>
              <p className="ax-card__subtitle">Current plan usage</p>
            </div>
          </div>
          <div className="ax-card__body" style={{ display:'grid', gap:'var(--ax-space-4)' }}>
            {usage ? [
              { label:'Seats', used:usage.usedUsers, max:usage.maxUsers },
              { label:'Campaigns', used:usage.usedCampaigns, max:usage.maxCampaigns },
              { label:'Campaigns today', used:usage.usedCampaignsToday, max:usage.maxCampaignsPerDay },
              { label:'API calls', used:usage.usedApiRequests, max:usage.monthlyApiQuota },
            ].map((metric) => {
              const unlimited = metric.max === 0;
              const percent = unlimited ? 0 : Math.min(100, metric.max > 0 ? metric.used / metric.max * 100 : 0);
              return (
                <div key={metric.label}>
                  <div style={{ display:'flex', justifyContent:'space-between', gap:12, fontSize:'var(--ax-text-sm)' }}>
                    <span>{metric.label}</span>
                    <strong>{metric.used.toLocaleString()} / {unlimited ? 'Unlimited' : metric.max.toLocaleString()}</strong>
                  </div>
                  {!unlimited && <div style={{ height:6, marginTop:6, borderRadius:99, background:'var(--ax-surface-subtle)', overflow:'hidden' }}>
                    <div style={{ width:`${percent}%`, height:'100%', background:percent >= 90 ? 'var(--ax-warning-500)' : 'var(--ax-accent)' }} />
                  </div>}
                </div>
              );
            }) : <p className="ax-card__subtitle">Usage is available after a plan is active.</p>}
            <p style={{ margin:0, fontSize:'var(--ax-text-xs)', color:'var(--ax-text-muted)' }}>
              Storage usage is not currently tracked by the application.
            </p>
          </div>
        </section>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,420px),1fr))', gap:'var(--ax-space-4)', marginBottom:'var(--ax-space-4)' }}>
        <section className="ax-card" aria-labelledby="payment-methods-title">
          <div className="ax-card__header">
            <div className="ax-card__titles">
              <h2 className="ax-card__title" id="payment-methods-title">Payment methods</h2>
              <p className="ax-card__subtitle">Manage how your subscription is paid.</p>
            </div>
            {paymentMethods?.canAdd && (
              <button type="button" className="ax-btn ax-btn--secondary ax-btn--sm" onClick={() => void handleAddPaymentMethod()}>
                {IC_PLUS}<span className="ax-btn__label">Add method</span>
              </button>
            )}
          </div>
          <div className="ax-card__body">
            {!paymentMethods?.methods.length ? (
              <p style={{ margin:0, color:'var(--ax-text-muted)', fontSize:'var(--ax-text-sm)' }}>
                {paymentMethods?.message ?? 'Loading payment methods…'}
              </p>
            ) : paymentMethods.methods.map((method) => (
              <div key={method.id} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:'var(--ax-space-3)', padding:'var(--ax-space-3) 0', borderBottom:'1px solid var(--ax-border)' }}>
                <div>
                  <strong>{method.brand} ending {method.last4}</strong>
                  <div style={{ fontSize:'var(--ax-text-xs)', color:'var(--ax-text-muted)' }}>
                    {method.expMonth && method.expYear ? `Expires ${String(method.expMonth).padStart(2,'0')}/${String(method.expYear).slice(-2)}` : 'Saved card'}
                    {method.isDefault ? ' · Default' : ''}
                  </div>
                </div>
                <div className="ax-cluster">
                  {!method.isDefault && <button type="button" className="ax-btn ax-btn--ghost ax-btn--sm" disabled={Boolean(invoiceAction)} onClick={() => void handleSetDefault(method.id)}>Set default</button>}
                  <button type="button" className="ax-btn ax-btn--ghost ax-btn--sm" aria-label={`Remove ${method.brand} ending ${method.last4}`} disabled={Boolean(invoiceAction)} onClick={() => void handleRemoveMethod(method.id)}>Remove</button>
                </div>
              </div>
            ))}
            {paymentMethods?.methods.length ? (
              <p style={{ margin:'var(--ax-space-3) 0 0', fontSize:'var(--ax-text-xs)', color:'var(--ax-text-muted)' }}>
                Payment cards are securely stored and processed by {paymentMethods.provider}.
              </p>
            ) : null}
          </div>
        </section>

        <section className="ax-card" aria-labelledby="billing-details-title">
          <div className="ax-card__header">
            <div className="ax-card__titles">
              <h2 className="ax-card__title" id="billing-details-title">Billing details</h2>
              <p className="ax-card__subtitle">Address and tax information for invoices.</p>
            </div>
            {!editingDetails && <button type="button" className="ax-btn ax-btn--ghost ax-btn--sm" onClick={() => { setBillingDraft(billingDetails); setEditingDetails(true); }}>Edit</button>}
          </div>
          {editingDetails ? (
            <form className="ax-card__body" onSubmit={(event) => void handleSaveBillingDetails(event)} style={{ display:'grid', gridTemplateColumns:'repeat(2,minmax(0,1fr))', gap:'var(--ax-space-3)' }}>
              {([
                ['billingName','Billing name'],
                ['billingEmail','Billing email'],
                ['billingAddressLine1','Address line 1'],
                ['billingAddressLine2','Address line 2'],
                ['billingCity','City'],
                ['billingPostalCode','Postal code'],
                ['billingCountry','Country code (ISO, e.g. IN)'],
                ['taxId','VAT / tax ID'],
              ] as const).map(([field,label]) => (
                <label key={field} className="ax-field" style={{ gridColumn:field === 'billingAddressLine1' || field === 'billingAddressLine2' ? '1 / -1' : undefined }}>
                  <span className="ax-label">{label}</span>
                  <input
                    className="ax-input"
                    type={field === 'billingEmail' ? 'email' : 'text'}
                    maxLength={field === 'taxId' ? 64 : 254}
                    value={billingDraft[field]}
                    onChange={(event) => setBillingDraft((draft) => ({ ...draft, [field]: event.target.value }))}
                  />
                </label>
              ))}
              <div className="ax-cluster" style={{ gridColumn:'1 / -1', justifyContent:'flex-end' }}>
                <button type="button" className="ax-btn ax-btn--ghost" disabled={savingDetails} onClick={() => setEditingDetails(false)}>Cancel</button>
                <button type="submit" className={`ax-btn ax-btn--primary${savingDetails ? ' is-loading' : ''}`} disabled={savingDetails}>Save details</button>
              </div>
            </form>
          ) : (
            <div className="ax-card__body" style={{ display:'grid', gridTemplateColumns:'repeat(2,minmax(0,1fr))', gap:'var(--ax-space-3)', fontSize:'var(--ax-text-sm)' }}>
              <div style={{ gridColumn:'1 / -1' }}>
                <div style={{ color:'var(--ax-text-muted)', fontSize:'var(--ax-text-xs)' }}>BILLED TO</div>
                <strong>{billingDetails.billingName || 'Billing name not set'}</strong>
                <div>{billingDetails.billingAddressLine1}</div>
                <div>{billingDetails.billingAddressLine2}</div>
                <div>{[billingDetails.billingCity, billingDetails.billingPostalCode, billingDetails.billingCountry].filter(Boolean).join(', ')}</div>
              </div>
              <div><div style={{ color:'var(--ax-text-muted)', fontSize:'var(--ax-text-xs)' }}>BILLING EMAIL</div>{billingDetails.billingEmail || '—'}</div>
              <div><div style={{ color:'var(--ax-text-muted)', fontSize:'var(--ax-text-xs)' }}>VAT / TAX ID</div>{billingDetails.taxId || '—'}</div>
            </div>
          )}
        </section>
      </div>

      <section className="ax-card" aria-labelledby="invoice-history-title" style={{ marginBottom:'var(--ax-space-6)' }}>
        <div className="ax-card__header">
          <div className="ax-card__titles">
            <h2 className="ax-card__title" id="invoice-history-title">Invoice history</h2>
            <p className="ax-card__subtitle">Stripe invoices open as PDF; Razorpay and PayPal receipts download as CSV.</p>
          </div>
          <button type="button" className="ax-btn ax-btn--secondary ax-btn--sm" disabled={invoiceAction === 'statement'} onClick={() => void handleDownloadStatement()}>
            {invoiceAction === 'statement' ? 'Preparing…' : 'Download statement'}
          </button>
        </div>
        <div style={{ overflowX:'auto' }}>
          <table style={{ width:'100%', borderCollapse:'collapse', fontSize:'var(--ax-text-sm)' }}>
            <thead><tr style={{ textAlign:'left', background:'var(--ax-surface-subtle)' }}>
              {['Invoice','Date','Description','Amount','Status','Receipt'].map((header) => <th key={header} style={{ padding:'var(--ax-space-3)', whiteSpace:'nowrap' }}>{header}</th>)}
            </tr></thead>
            <tbody>
              {invoices.map((invoice) => (
                <tr key={`${invoice.provider}-${invoice.id}`} style={{ borderTop:'1px solid var(--ax-border)' }}>
                  <td style={{ padding:'var(--ax-space-3)', fontFamily:'var(--ax-font-mono)' }}>{invoice.id}</td>
                  <td style={{ padding:'var(--ax-space-3)', whiteSpace:'nowrap' }}>{new Date(invoice.date).toLocaleDateString()}</td>
                  <td style={{ padding:'var(--ax-space-3)' }}>{invoice.description}</td>
                  <td style={{ padding:'var(--ax-space-3)', whiteSpace:'nowrap' }}>{new Intl.NumberFormat(undefined,{style:'currency',currency:invoice.currency}).format(invoice.amount)}</td>
                  <td style={{ padding:'var(--ax-space-3)' }}><SubStatusBadge status={invoice.status === 'succeeded' || invoice.status === 'paid' ? 'active' : invoice.status === 'open' ? 'pending' : invoice.status === 'void' ? 'cancelled' : invoice.status === 'uncollectible' ? 'past_due' : invoice.status} /></td>
                  <td style={{ padding:'var(--ax-space-3)' }}>
                    {invoice.receiptUrl || invoice.paymentId ? (
                      <button type="button" className="ax-btn ax-btn--ghost ax-btn--sm" disabled={Boolean(invoiceAction)} onClick={() => void handleDownloadReceipt(invoice)}>
                        {invoiceAction === invoice.paymentId ? 'Loading…' : 'Download'}
                      </button>
                    ) : '—'}
                  </td>
                </tr>
              ))}
              {!invoices.length && <tr><td colSpan={6} style={{ padding:'var(--ax-space-5)', textAlign:'center', color:'var(--ax-text-muted)' }}>No invoices yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── Plans grid ────────────────────────────────────────────────── */}
      <div id="available-billing-plans" style={{ marginBottom:'var(--ax-space-4)' }}>
        <h2 style={{ margin:0, fontSize:'var(--ax-text-xl)', fontWeight:'var(--ax-weight-semibold)', color:'var(--ax-text-strong)' }}>Available Plans</h2>
        <p style={{ margin:'4px 0 0', fontSize:'var(--ax-text-sm)', color:'var(--ax-text-muted)' }}>
          Choose a plan, then select Razorpay, PayPal, or Stripe. Paid plans renew automatically.
        </p>
      </div>

      {loading ? (
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(280px,1fr))', gap:'var(--ax-space-5)' }}>
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="ax-skeleton" style={{ height:320, borderRadius:'var(--ax-radius-xl)' }} />
          ))}
        </div>
      ) : plans.length === 0 ? (
        <div className="ax-card">
          <div className="ax-card__body" style={{ textAlign:'center', padding:'var(--ax-space-10)', color:'var(--ax-text-subtle)' }}>
            No plans are available yet. Contact the platform administrator.
          </div>
        </div>
      ) : (
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(280px,1fr))', gap:'var(--ax-space-5)', paddingTop:'var(--ax-space-4)' }}>
          {plans.map((p) => (
            <PlanCard
              key={p.id}
              plan={p}
              isCurrent={p.id === currentPlanId}
              onCheckout={(plan) => void handlePlanSelection(plan)}
              checkingOut={checkingOut ?? (changingPlan ? 'changing-plan' : null)}
            />
          ))}
        </div>
      )}
    </>
  );
}

export default Billing;

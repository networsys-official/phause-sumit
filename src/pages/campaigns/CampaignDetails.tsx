import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { PageHead } from '../../components/shell/PageHead';
import { CampaignForm } from '../../features/campaigns/CampaignForm';
import { CampaignEmailPreview, CampaignStatusBadge } from '../../features/campaigns/components';
import { TrainingVideo } from '../../features/campaigns/TrainingVideo';
import { useCampaignStore } from '../../stores/campaign.store';
import { useToastFeedback } from '../../hooks/useToastFeedback';
import type { Campaign } from '../../features/campaigns/types';
import './campaign-flow.css';

type ConfirmationAction = 'dispatch' | 'cancel';

function formatDate(value: string | null | undefined) {
  if (!value) return 'Not scheduled';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
}

function audienceDescription(campaign: Campaign) {
  if (campaign.targeting.targetMode === 'percentage') {
    return `${campaign.targeting.targetSamplePercent ?? '—'}% sample of eligible employees`;
  }
  if (campaign.targeting.targetMode === 'segment') {
    return campaign.targeting.targetSegment || 'Selected employee segment';
  }
  return 'All eligible employees';
}

function CampaignConfirmation({
  action,
  campaign,
  template,
  busy,
  shaking,
  onClose,
  onConfirm,
}: {
  action: ConfirmationAction;
  campaign: Campaign;
  template: { id: string; name: string; subject: string; htmlBody?: string } | undefined;
  busy: boolean;
  shaking: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const isCancel = action === 'cancel';

  return (
    <div
      className="campaign-confirm__backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        className={`campaign-confirm${isCancel ? ' campaign-confirm--danger' : ''}${shaking ? ' is-shaking' : ''}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="campaign-confirm-title"
        aria-describedby="campaign-confirm-description"
      >
        <header className="campaign-confirm__header">
          <div className="campaign-confirm__mark" aria-hidden="true">{isCancel ? '!' : '↗'}</div>
          <div>
            <span className="campaign-confirm__eyebrow">{isCancel ? 'Campaign cancellation' : 'Final dispatch review'}</span>
            <h2 id="campaign-confirm-title">{isCancel ? 'Cancel this campaign?' : 'Ready to dispatch?'}</h2>
            <p id="campaign-confirm-description">
              {isCancel
                ? 'Cancellation will stop this campaign. This action cannot be undone.'
                : campaign.scheduledAt
                  ? `This campaign will be queued and sent at ${formatDate(campaign.scheduledAt)}.`
                  : 'Confirming will queue simulation emails for the selected audience.'}
            </p>
          </div>
          <button type="button" className="campaign-confirm__close" onClick={onClose} disabled={busy} aria-label="Close confirmation">×</button>
        </header>

        <div className="campaign-confirm__content">
          <div className="campaign-confirm__summary">
            <div className="campaign-confirm__summary-title">
              <span>Campaign details</span>
              <CampaignStatusBadge status={campaign.status} />
            </div>
            <h3>{campaign.name}</h3>
            <dl>
              <div><dt>Audience</dt><dd>{audienceDescription(campaign)}</dd></div>
              <div><dt>Start</dt><dd>{campaign.scheduledAt ? formatDate(campaign.scheduledAt) : 'Immediately after dispatch'}</dd></div>
              <div><dt>Delivery pace</dt><dd>{campaign.staggerWindowMinutes > 0 ? `${campaign.staggerWindowMinutes} minute window` : 'As quickly as possible'}</dd></div>
              <div><dt>Campaign ID</dt><dd className="campaign-confirm__id">{campaign.id}</dd></div>
            </dl>
          </div>

          <div className="campaign-confirm__template">
            <div className="campaign-confirm__template-heading">
              <div><span>EMAIL CONTENT</span><strong>{template?.name ?? 'Template unavailable'}</strong></div>
              <span>{template?.subject || 'Subject not provided'}</span>
            </div>
            {template
              ? <CampaignEmailPreview template={template} compact />
              : <div className="campaign-confirm__template-empty">The selected template preview is not available. Verify the campaign template before proceeding.</div>}
          </div>
        </div>

        <footer className="campaign-confirm__footer">
          <span>{isCancel ? 'All pending sends will be stopped.' : 'No messages are sent until you confirm below.'}</span>
          <div>
            <button type="button" className="ax-btn ax-btn--secondary" onClick={onClose} disabled={busy}>
              Keep campaign
            </button>
            <button
              type="button"
              className={`ax-btn ${isCancel ? 'ax-btn--danger' : 'ax-btn--primary'}${busy ? ' is-loading' : ''}`}
              onClick={onConfirm}
              disabled={busy}
            >
              <span className="ax-btn__spinner" aria-hidden="true" />
              <span className="ax-btn__label">
                {busy
                  ? isCancel ? 'Cancelling…' : 'Dispatching…'
                  : isCancel ? 'Confirm cancellation' : campaign.status === 'failed' ? 'Retry dispatch' : 'Dispatch campaign'}
              </span>
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}

export function CampaignDetails() {
  const { campaignId } = useParams();
  const location = useLocation();
  const {
    templates,
    load,
    getCampaign,
    updateCampaign,
    dispatchCampaign,
    cancelCampaign,
    error: loadError,
  } = useCampaignStore();
  const [editing, setEditing] = useState(false);
  const [confirmation, setConfirmation] = useState<ConfirmationAction | null>(() =>
    (location.state as { confirmDispatch?: boolean } | null)?.confirmDispatch
      ? 'dispatch'
      : null,
  );
  const [actionBusy, setActionBusy] = useState(false);
  const [cancelShaking, setCancelShaking] = useState(false);
  const [pageReady, setPageReady] = useState(false);
  const cancelTimer = useRef<number | null>(null);
  const [, setActionError] = useToastFeedback('', 'error');
  const [notice, setNotice] = useToastFeedback(
    (location.state as { notice?: string } | null)?.notice ?? '',
    'success',
  );
  const campaign = campaignId ? getCampaign(campaignId) : undefined;
  const template = templates.find((item) => item.id === campaign?.templateId);

  useEffect(() => {
    let active = true;
    void load().finally(() => {
      if (active) setPageReady(true);
    });
    return () => {
      active = false;
      if (cancelTimer.current !== null) window.clearTimeout(cancelTimer.current);
    };
  }, [load]);

  useEffect(() => {
    if (loadError) setActionError(loadError);
  }, [loadError, setActionError]);

  useEffect(() => {
    if (
      notice ||
      (location.state as { confirmDispatch?: boolean } | null)?.confirmDispatch
    ) {
      window.history.replaceState({}, document.title);
    }
  }, [location.state, notice]);

  async function performDispatch() {
    if (!campaign || actionBusy) return;
    setActionError('');
    setActionBusy(true);
    try {
      await dispatchCampaign(campaign.id);
      setConfirmation(null);
      setNotice('Campaign queued for dispatch.');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to dispatch campaign.');
    } finally {
      setActionBusy(false);
    }
  }

  async function performCancel() {
    if (!campaign || actionBusy) return;
    setActionError('');
    setActionBusy(true);
    try {
      await cancelCampaign(campaign.id);
      setConfirmation(null);
      setNotice('Campaign cancelled successfully.');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to cancel campaign.');
    } finally {
      setActionBusy(false);
      setCancelShaking(false);
    }
  }

  function confirmCancel() {
    if (actionBusy || cancelTimer.current !== null) return;
    setCancelShaking(true);
    setActionBusy(true);
    cancelTimer.current = window.setTimeout(() => {
      cancelTimer.current = null;
      setActionBusy(false);
      void performCancel();
    }, 420);
  }

  if (!campaign) {
    return (
      <div className="campaign-detail">
        <PageHead title="Campaign details" subtitle={pageReady ? 'Campaign unavailable' : 'Loading campaign details…'} />
        {pageReady ? (
          <section className="ax-card campaign-detail__not-found">
            <div className="campaign-detail__empty-icon" aria-hidden="true">⌕</div>
            <h2>We couldn’t find this campaign</h2>
            <p>It may have been removed, or you may not have access to it.</p>
            <Link className="ax-btn ax-btn--primary" to="/campaigns">Return to campaigns</Link>
          </section>
        ) : (
          <div className="campaign-detail__loading" aria-label="Loading campaign">
            <span className="ax-skeleton" /><span className="ax-skeleton" /><span className="ax-skeleton" />
          </div>
        )}
      </div>
    );
  }

  const canEdit = campaign.status === 'draft' || campaign.status === 'scheduled';
  const canDispatch = canEdit || campaign.status === 'failed';
  const canCancel = campaign.status === 'draft' || campaign.status === 'scheduled' || campaign.status === 'running';

  return (
    <div className="campaign-detail">
      <PageHead
        title="Campaign overview"
        subtitle="Review the simulation, delivery plan, and lifecycle actions."
        actions={
          <>
            <Link className="ax-btn ax-btn--ghost" to={`/campaigns/${campaign.id}/tracking-events`}>Tracking events</Link>
            <Link className="ax-btn ax-btn--secondary" to="/campaigns">All campaigns</Link>
          </>
        }
      />

      {campaign.failureReason && (
        <div className="campaign-detail__failure" role="status">
          <strong>{campaign.status === 'completed' ? 'Some campaign messages could not be delivered' : 'Campaign needs attention'}</strong>
          <span>{campaign.failureReason}</span>
        </div>
      )}

      {editing ? (
        <div className="campaign-detail__editor">
          <div className="campaign-detail__editor-heading">
            <div><span className="ax-card__eyebrow">Edit draft</span><h2>Update campaign details</h2></div>
            <button type="button" className="ax-btn ax-btn--secondary" onClick={() => setEditing(false)}>Exit editor</button>
          </div>
          <CampaignForm
            initial={{
              name: campaign.name,
              templateId: campaign.templateId,
              ...campaign.targeting,
              staggerWindowMinutes: campaign.staggerWindowMinutes,
              scheduledAt: campaign.scheduledAt,
            }}
            submitLabel="Save changes"
            template={template}
            onSubmit={async (input) => {
              await updateCampaign(campaign.id, input);
              setEditing(false);
              setNotice('Campaign updated successfully.');
            }}
          />
        </div>
      ) : (
        <>
          <section className="campaign-detail__hero">
            <div className="campaign-detail__hero-top">
              <span className="campaign-detail__hero-icon" aria-hidden="true">✦</span>
              <CampaignStatusBadge status={campaign.status} />
              <span className="campaign-detail__created">Created {formatDate(campaign.createdAt)}</span>
            </div>
            <h2>{campaign.name}</h2>
            <p>{template?.name ?? 'Campaign email'}{template?.subject ? ` · ${template.subject}` : ''}</p>
            <div className="campaign-detail__hero-bottom">
              <span>Campaign ID <code>{campaign.id}</code></span>
              {campaign.dispatchedAt && <span>Dispatched {formatDate(campaign.dispatchedAt)}</span>}
            </div>
          </section>

          <div className="campaign-detail__grid">
            <section className="ax-card campaign-detail__card campaign-detail__card--summary" aria-label="Campaign configuration">
              <div className="ax-card__header">
                <div className="ax-card__titles">
                  <span className="ax-card__eyebrow">Configuration</span>
                  <h2 className="ax-card__title">Campaign details</h2>
                </div>
              </div>
              <div className="ax-card__body campaign-detail__summary">
                <div className="campaign-detail__metric">
                  <span className="campaign-detail__metric-icon" aria-hidden="true">◎</span>
                  <span><small>Audience</small><strong>{audienceDescription(campaign)}</strong></span>
                </div>
                <div className="campaign-detail__metric">
                  <span className="campaign-detail__metric-icon" aria-hidden="true">◷</span>
                  <span><small>Start time</small><strong>{campaign.scheduledAt ? formatDate(campaign.scheduledAt) : 'Immediately after dispatch'}</strong></span>
                </div>
                <div className="campaign-detail__metric">
                  <span className="campaign-detail__metric-icon" aria-hidden="true">⇢</span>
                  <span><small>Delivery window</small><strong>{campaign.staggerWindowMinutes > 0 ? `${campaign.staggerWindowMinutes} minutes` : 'As quickly as possible'}</strong></span>
                </div>
                <div className="campaign-detail__metric">
                  <span className="campaign-detail__metric-icon" aria-hidden="true">✉</span>
                  <span><small>Email template</small><strong>{template?.name ?? campaign.templateId}</strong></span>
                </div>
              </div>
            </section>

            <section className="ax-card campaign-detail__card campaign-detail__actions" aria-label="Campaign actions">
              <div className="ax-card__header">
                <div className="ax-card__titles">
                  <span className="ax-card__eyebrow">Next steps</span>
                  <h2 className="ax-card__title">Actions</h2>
                  <p className="ax-card__subtitle">Actions available for this campaign status.</p>
                </div>
              </div>
              <div className="ax-card__body">
                {canEdit && (
                  <button type="button" className="ax-btn ax-btn--secondary ax-btn--block" onClick={() => setEditing(true)}>
                    Edit campaign
                  </button>
                )}
                {canDispatch && (
                  <button type="button" className="ax-btn ax-btn--primary ax-btn--block" onClick={() => setConfirmation('dispatch')}>
                    Dispatch campaign
                  </button>
                )}
                {canCancel && (
                  <button type="button" className="ax-btn ax-btn--danger ax-btn--block" onClick={() => setConfirmation('cancel')}>
                    Cancel campaign
                  </button>
                )}
                {!canEdit && !canDispatch && !canCancel && (
                  <p className="campaign-detail__closed-note">No lifecycle actions are available for this campaign.</p>
                )}
              </div>
            </section>

            <section className="ax-card campaign-detail__card campaign-detail__template" aria-label="Campaign email template">
              <div className="ax-card__header">
                <div className="ax-card__titles">
                  <span className="ax-card__eyebrow">Message</span>
                  <h2 className="ax-card__title">Email template</h2>
                  <p className="ax-card__subtitle">{template?.subject || 'Subject not provided'}</p>
                </div>
                <Link className="ax-btn ax-btn--secondary ax-btn--sm" to="/templates">Browse templates</Link>
              </div>
              <div className="ax-card__body">
                {template ? (
                  <CampaignEmailPreview template={template} />
                ) : (
                  <p className="campaign-detail__closed-note">Template details are no longer available.</p>
                )}
              </div>
            </section>

            <section className="ax-card campaign-detail__card campaign-detail__training" aria-label="Related training">
              <div className="ax-card__header">
                <div className="ax-card__titles">
                  <span className="ax-card__eyebrow">Follow-up learning</span>
                  <h2 className="ax-card__title">{campaign.trainingVideo?.name ?? 'Training module'}</h2>
                  <p className="ax-card__subtitle">
                    {campaign.trainingVideo?.category || 'Support employees with a relevant learning experience.'}
                  </p>
                </div>
                {!campaign.trainingVideo?.contentRef && <Link className="ax-btn ax-btn--secondary ax-btn--sm" to="/training">Explore training</Link>}
              </div>
              <div className="ax-card__body">
                {campaign.trainingVideo?.contentRef ? (
                  <TrainingVideo contentRef={campaign.trainingVideo.contentRef} title={campaign.trainingVideo.name} />
                ) : (
                  <p className="campaign-detail__closed-note">
                    No matching training video is assigned to this campaign yet. You can still add a related module from Training.
                  </p>
                )}
              </div>
            </section>
          </div>
        </>
      )}

      {confirmation && (
        <CampaignConfirmation
          action={confirmation}
          campaign={campaign}
          template={template}
          busy={actionBusy}
          shaking={cancelShaking}
          onClose={() => {
            if (actionBusy) return;
            setConfirmation(null);
            setCancelShaking(false);
          }}
          onConfirm={() => {
            if (confirmation === 'cancel') confirmCancel();
            else void performDispatch();
          }}
        />
      )}
    </div>
  );
}

export default CampaignDetails;

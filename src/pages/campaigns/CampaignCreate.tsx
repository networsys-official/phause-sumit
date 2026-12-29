import { useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PageHead } from '../../components/shell/PageHead';
import { CampaignForm } from '../../features/campaigns/CampaignForm';
import { useCampaignStore } from '../../stores/campaign.store';
import { ApiError } from '../../api/client';
import type { CreateCampaignInput } from '../../features/campaigns/types';
import { Templates } from '../templates/Templates';
import { useToastFeedback } from '../../hooks/useToastFeedback';
import './campaign-flow.css';

export function CampaignCreate() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const templateId = searchParams.get('templateId') ?? '';
  const {
    templates,
    load,
    createCampaign,
    isLoading,
    error: templateLoadError,
  } = useCampaignStore();
  const [, setError] = useToastFeedback('', 'error');

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (templateLoadError) setError(templateLoadError);
  }, [setError, templateLoadError]);

  const selectedTemplate = templates.find((template) => template.id === templateId);

  const selectTemplate = (template: { id: string }) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set('templateId', template.id);
      return next;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const changeTemplate = () => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('templateId');
      return next;
    });
  };

  const submit = async (input: CreateCampaignInput) => {
    try {
      const campaign = await createCampaign(input);
      navigate(`/campaigns/${campaign.id}`, {
        replace: true,
        state: { notice: 'Campaign created successfully.' },
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        setError(
          'Rules of Engagement (RoE) authorization has not been recorded for your organization. Record authorization before creating a campaign.',
        );
      } else if (error instanceof ApiError && error.status === 401) {
        setError('Your session has expired. Please sign in again.');
      } else {
        setError(error instanceof Error ? error.message : 'Failed to create campaign. Please try again.');
      }
    }
  };

  const currentStep = selectedTemplate ? 1 : 0;

  return (
    <div className="campaign-create">
      <PageHead
        title="Create a campaign"
        subtitle="Build a focused simulation, review every detail, then choose when to dispatch."
        actions={<Link className="ax-btn ax-btn--secondary" to="/campaigns">Back to campaigns</Link>}
      />

      <section className="campaign-create__hero" aria-label="Campaign creation overview">
        <div className="campaign-create__hero-copy">
          <span className="campaign-create__eyebrow">Campaign studio</span>
          <h2>A thoughtful simulation starts with a clear plan.</h2>
          <p>Choose an email template, define your audience, and set a delivery schedule. Nothing is sent until you review and dispatch the campaign.</p>
        </div>
        <div className="campaign-create__progress" aria-label={`Setup step ${currentStep + 1} of 2`}>
          <div className={`campaign-create__progress-step${currentStep >= 0 ? ' is-active' : ''}${selectedTemplate ? ' is-complete' : ''}`}>
            <span>{selectedTemplate ? '✓' : '01'}</span>
            <div><strong>Choose template</strong><small>Pick the email</small></div>
          </div>
          <div className="campaign-create__progress-line" />
          <div className={`campaign-create__progress-step${selectedTemplate ? ' is-active' : ''}`}>
            <span>02</span>
            <div><strong>Configure campaign</strong><small>Audience & delivery</small></div>
          </div>
        </div>
      </section>

      {selectedTemplate ? (
        <section className="campaign-create__selected" aria-label="Selected campaign template">
          <div className="campaign-create__selected-copy">
            <span className="campaign-create__selected-icon" aria-hidden="true">✉</span>
            <div>
              <span className="ax-card__eyebrow">Selected template</span>
              <h2>{selectedTemplate.name}</h2>
              <p>{selectedTemplate.subject || 'No subject provided'}</p>
            </div>
          </div>
          <button type="button" className="ax-btn ax-btn--secondary ax-btn--sm" onClick={changeTemplate}>
            Change template
          </button>
        </section>
      ) : (
        <section className="campaign-create__template-section" aria-label="Choose a campaign template">
          <div className="campaign-create__section-heading">
            <div>
              <span className="ax-card__eyebrow">Step 1</span>
              <h2>Choose your email template</h2>
              <p>Preview the message and select the template that best fits your simulation.</p>
            </div>
            {isLoading && <span className="campaign-create__loading"><i /> Loading templates</span>}
          </div>
          {!isLoading && templates.length === 0 && (
            <div className="ax-alert ax-alert--info" role="status">
              No campaign templates are available yet. Add a template before creating a campaign.
              {' '}<Link className="ax-link" to="/templates">Open templates</Link>
            </div>
          )}
          <Templates
            embedded
            onSelectTemplate={selectTemplate}
            selectedTemplateId={templateId}
          />
        </section>
      )}

      {selectedTemplate && (
        <CampaignForm
          key={selectedTemplate.id}
          initial={{ templateId: selectedTemplate.id }}
          template={selectedTemplate}
          onSubmit={submit}
        />
      )}
    </div>
  );
}

export default CampaignCreate;

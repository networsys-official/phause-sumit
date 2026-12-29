import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { createCampaignSchema } from '../../schemas/campaign.schema';
import type { CampaignTemplate, CreateCampaignInput, TargetMode } from './types';
import { CampaignReview } from './components';
import { useToastFeedback } from '../../hooks/useToastFeedback';

interface Props {
  initial?: Partial<CreateCampaignInput>;
  submitLabel?: string;
  template?: CampaignTemplate;
  onSubmit: (input: CreateCampaignInput) => void | Promise<void>;
}

const blank: CreateCampaignInput = {
  name: '',
  templateId: '',
  targetMode: 'segment',
  targetSegment: '',
  targetSamplePercent: null,
  staggerWindowMinutes: 0,
  scheduledAt: null,
};

const STEPS = [
  { title: 'Campaign details', description: 'Name this simulation' },
  { title: 'Audience', description: 'Choose who to reach' },
  { title: 'Delivery', description: 'Set timing and pacing' },
  { title: 'Review', description: 'Confirm before saving' },
];

function localDateTimeAfterOneDay() {
  const date = new Date(Date.now() + 24 * 60 * 60 * 1000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function toLocalDateTimeInput(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

export function CampaignForm({
  initial,
  submitLabel = 'Create campaign',
  template,
  onSubmit,
}: Props) {
  const [form, setForm] = useState<CreateCampaignInput>({ ...blank, ...initial });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [, setSubmitError] = useToastFeedback('', 'error');

  const set = <K extends keyof CreateCampaignInput>(
    key: K,
    value: CreateCampaignInput[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const setNumber = (
    key: 'targetSamplePercent' | 'staggerWindowMinutes',
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    set(
      key,
      event.target.value === ''
        ? key === 'targetSamplePercent' ? null : 0
        : Number(event.target.value),
    );
  };

  function validateStep(currentStep: number) {
    const nextErrors: Record<string, string> = {};

    if (currentStep === 0) {
      if (form.name.trim().length < 2) {
        nextErrors.name = 'Enter a campaign name with at least 2 characters.';
      }
      if (!form.templateId) {
        nextErrors.templateId = 'Select an email template before continuing.';
      }
    }

    if (currentStep === 1) {
      if (form.targetMode === 'segment' && !form.targetSegment.trim()) {
        nextErrors.targetSegment = 'Enter the department or audience segment.';
      }
      if (
        form.targetMode === 'percentage' &&
        (form.targetSamplePercent === null ||
          form.targetSamplePercent < 1 ||
          form.targetSamplePercent > 100)
      ) {
        nextErrors.targetSamplePercent = 'Choose a sample between 1% and 100%.';
      }
    }

    if (currentStep === 2) {
      if (
        !Number.isInteger(form.staggerWindowMinutes) ||
        form.staggerWindowMinutes < 0
      ) {
        nextErrors.staggerWindowMinutes = 'Use a whole number of minutes (0 or more).';
      }
      if (
        form.scheduledAt &&
        (Number.isNaN(Date.parse(form.scheduledAt)) ||
          Date.parse(form.scheduledAt) <= Date.now())
      ) {
        nextErrors.scheduledAt = 'Choose a date and time in the future.';
      }
    }

    if (currentStep === 3) {
      if (
        form.scheduledAt &&
        (Number.isNaN(Date.parse(form.scheduledAt)) ||
          Date.parse(form.scheduledAt) <= Date.now())
      ) {
        nextErrors.scheduledAt = 'Choose a date and time in the future.';
      }
      const parsed = createCampaignSchema.safeParse({
        ...form,
        name: form.name.trim(),
        targetSamplePercent: form.targetMode === 'percentage'
          ? form.targetSamplePercent
          : null,
        targetSegment: form.targetMode === 'segment'
          ? form.targetSegment.trim()
          : 'All employees',
      });
      if (!parsed.success) {
        parsed.error.issues.forEach((issue) => {
          const key = String(issue.path[0]);
          if (!nextErrors[key]) nextErrors[key] = issue.message;
        });
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  function advance() {
    if (!validateStep(step)) return;
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < STEPS.length - 1) {
      advance();
      return;
    }
    if (!validateStep(step)) return;

    const parsed = createCampaignSchema.safeParse({
      ...form,
      name: form.name.trim(),
      targetSamplePercent: form.targetMode === 'percentage'
        ? form.targetSamplePercent
        : null,
      targetSegment: form.targetMode === 'segment'
        ? form.targetSegment.trim()
        : 'All employees',
      scheduledAt: form.scheduledAt
        ? new Date(form.scheduledAt).toISOString()
        : null,
    });
    if (!parsed.success) return;

    setSubmitting(true);
    try {
      await onSubmit(parsed.data);
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : 'Unable to save this campaign.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  const fieldError = (key: string) => errors[key] ? (
    <p className="campaign-wizard__field-error" role="alert">{errors[key]}</p>
  ) : null;

  return (
    <form className="campaign-wizard" onSubmit={submit} noValidate>
      <nav className="campaign-wizard__steps" aria-label="Campaign setup progress">
        {STEPS.map((item, index) => (
          <button
            type="button"
            className={`campaign-wizard__step${index === step ? ' is-active' : ''}${index < step ? ' is-complete' : ''}`}
            key={item.title}
            aria-current={index === step ? 'step' : undefined}
            disabled={index >= step || submitting}
            onClick={() => setStep(index)}
          >
            <span className="campaign-wizard__step-number">
              {index < step ? '✓' : String(index + 1).padStart(2, '0')}
            </span>
            <span className="campaign-wizard__step-copy">
              <strong>{item.title}</strong>
              <small>{item.description}</small>
            </span>
          </button>
        ))}
      </nav>

      <div className="campaign-wizard__layout">
        <section className="ax-card campaign-wizard__main" aria-labelledby="campaign-step-title">
          <div className="ax-card__header">
            <div className="ax-card__titles">
              <span className="ax-card__eyebrow">Step {step + 1} of {STEPS.length}</span>
              <h2 className="ax-card__title" id="campaign-step-title">{STEPS[step].title}</h2>
              <p className="ax-card__subtitle">{STEPS[step].description}</p>
            </div>
          </div>

          <div className="ax-card__body campaign-wizard__fields">
            {step === 0 && (
              <>
                <div className="campaign-wizard__intro">
                  <span className="campaign-wizard__intro-icon" aria-hidden="true">✦</span>
                  <div>
                    <strong>Give this simulation a clear name</strong>
                    <p>Use a name your team can quickly recognize in reports and campaign history.</p>
                  </div>
                </div>
                <div className="ax-field">
                  <label className="ax-label" htmlFor="campaign-name">Campaign name</label>
                  <input
                    id="campaign-name"
                    className="ax-input"
                    value={form.name}
                    onChange={(event) => set('name', event.target.value)}
                    placeholder="e.g. Q3 Security Awareness"
                    maxLength={100}
                    autoFocus
                  />
                  <span className="ax-field__hint">A descriptive name makes performance easier to track.</span>
                  {fieldError('name')}
                </div>
                <div className="campaign-wizard__selected-template">
                  <span className="campaign-wizard__selected-template-icon" aria-hidden="true">✉</span>
                  <div>
                    <small>Selected email template</small>
                    <strong>{template?.name ?? 'Template selected'}</strong>
                    <span>{template?.subject || 'Subject not provided'}</span>
                  </div>
                </div>
              </>
            )}

            {step === 1 && (
              <>
                <div className="campaign-wizard__intro">
                  <span className="campaign-wizard__intro-icon" aria-hidden="true">◎</span>
                  <div>
                    <strong>Choose your audience</strong>
                    <p>Target all eligible employees, a specific group, or a controlled sample.</p>
                  </div>
                </div>
                <fieldset className="campaign-wizard__audiences">
                  <legend className="ax-label">Who should receive this campaign?</legend>
                  {([
                    ['all', 'All employees', 'Reach everyone eligible in your organization.'],
                    ['segment', 'Specific segment', 'Focus on a department or audience group.'],
                    ['percentage', 'Sample percentage', 'Start with a percentage of eligible employees.'],
                  ] as const).map(([value, title, description]) => (
                    <label className={`campaign-wizard__audience${form.targetMode === value ? ' is-selected' : ''}`} key={value}>
                      <input
                        type="radio"
                        name="campaign-target-mode"
                        value={value}
                        checked={form.targetMode === value}
                        onChange={() => {
                          set('targetMode', value as TargetMode);
                          if (value === 'all') set('targetSegment', 'All employees');
                        }}
                      />
                      <span>
                        <strong>{title}</strong>
                        <small>{description}</small>
                      </span>
                    </label>
                  ))}
                </fieldset>
                {form.targetMode === 'segment' && (
                  <div className="ax-field">
                    <label className="ax-label" htmlFor="campaign-target-segment">Department or segment</label>
                    <input
                      id="campaign-target-segment"
                      className="ax-input"
                      value={form.targetSegment}
                      onChange={(event) => set('targetSegment', event.target.value)}
                      placeholder="e.g. Finance"
                    />
                    {fieldError('targetSegment')}
                  </div>
                )}
                {form.targetMode === 'percentage' && (
                  <div className="ax-field">
                    <label className="ax-label" htmlFor="campaign-sample">Audience sample</label>
                    <div className="campaign-wizard__percent-input">
                      <input
                        id="campaign-sample"
                        className="ax-input"
                        type="number"
                        min={1}
                        max={100}
                        value={form.targetSamplePercent ?? ''}
                        onChange={(event) => setNumber('targetSamplePercent', event)}
                        placeholder="25"
                      />
                      <span>% of eligible employees</span>
                    </div>
                    {fieldError('targetSamplePercent')}
                  </div>
                )}
              </>
            )}

            {step === 2 && (
              <>
                <div className="campaign-wizard__intro">
                  <span className="campaign-wizard__intro-icon" aria-hidden="true">◷</span>
                  <div>
                    <strong>Set the delivery plan</strong>
                    <p>Choose when messages start and how gradually they are sent.</p>
                  </div>
                </div>
                <fieldset className="campaign-wizard__schedule">
                  <legend className="ax-label">When should the campaign start?</legend>
                  <label className={`campaign-wizard__schedule-option${form.scheduledAt === null ? ' is-selected' : ''}`}>
                    <input type="radio" name="campaign-schedule" checked={form.scheduledAt === null} onChange={() => set('scheduledAt', null)} />
                    <span><strong>Start immediately</strong><small>Begin as soon as the campaign is dispatched.</small></span>
                  </label>
                  <label className={`campaign-wizard__schedule-option${form.scheduledAt !== null ? ' is-selected' : ''}`}>
                    <input type="radio" name="campaign-schedule" checked={form.scheduledAt !== null} onChange={() => set('scheduledAt', localDateTimeAfterOneDay())} />
                    <span><strong>Schedule for later</strong><small>Choose a future date and time.</small></span>
                  </label>
                </fieldset>
                {form.scheduledAt !== null && (
                  <div className="ax-field">
                    <label className="ax-label" htmlFor="campaign-scheduled">Scheduled start</label>
                    <input
                      id="campaign-scheduled"
                      className="ax-input"
                      type="datetime-local"
                      value={toLocalDateTimeInput(form.scheduledAt)}
                      onChange={(event) => set('scheduledAt', event.target.value || null)}
                    />
                    {fieldError('scheduledAt')}
                  </div>
                )}
                <div className="ax-field">
                  <label className="ax-label" htmlFor="campaign-stagger">Sending pace</label>
                  <div className="campaign-wizard__percent-input">
                    <input
                      id="campaign-stagger"
                      className="ax-input"
                      type="number"
                      min={0}
                      step={1}
                      value={form.staggerWindowMinutes}
                      onChange={(event) => setNumber('staggerWindowMinutes', event)}
                    />
                    <span>minutes to stagger delivery <span className="ax-field__hint">(0 sends as quickly as possible)</span></span>
                  </div>
                  {fieldError('staggerWindowMinutes')}
                </div>
              </>
            )}

            {step === 3 && (
              <div className="campaign-wizard__final-review">
                <span className="campaign-wizard__review-check" aria-hidden="true">✓</span>
                <h3>Everything is ready</h3>
                <p>Review the campaign summary and email preview before saving. You can dispatch it later from the campaign page.</p>
                <div className="campaign-wizard__review-callout">
                  <strong>Creating a campaign does not send emails.</strong>
                  <span>Messages are sent only after you confirm dispatch.</span>
                </div>
              </div>
            )}
          </div>

          <div className="ax-card__footer campaign-wizard__footer">
            <button
              type="button"
              className="ax-btn ax-btn--secondary"
              onClick={() => setStep((current) => Math.max(0, current - 1))}
              disabled={step === 0 || submitting}
            >
              Back
            </button>
            {step < STEPS.length - 1 ? (
              <button type="button" className="ax-btn ax-btn--primary" onClick={advance}>
                Continue <span aria-hidden="true">→</span>
              </button>
            ) : (
              <button type="submit" className={`ax-btn ax-btn--primary${submitting ? ' is-loading' : ''}`} disabled={submitting}>
                <span className="ax-btn__spinner" aria-hidden="true" />
                <span className="ax-btn__label">{submitting ? 'Saving campaign…' : submitLabel}</span>
              </button>
            )}
          </div>
        </section>

        <aside className="campaign-wizard__aside">
          <CampaignReview input={form} template={template} />
          {step === 3 && (
            <p className="campaign-wizard__privacy-note">
              Your campaign remains a draft until you review and dispatch it from its campaign page.
            </p>
          )}
        </aside>
      </div>
    </form>
  );
}

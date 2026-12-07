import { useEffect, useState, type FormEvent } from 'react';
import { PageHead } from '../../components/shell/PageHead';
import { useApiErrorHandler } from '../../hooks/useApiErrorHandler';
import {
  organizationSmtpApi,
  type OrganizationSmtpConfiguration,
  type OrganizationSmtpDomainChallenge,
  type UpdateOrganizationSmtpInput,
} from '../../api/organisations/smtp.api';
import { useAuthStore } from '../../stores/auth.store';

interface SmtpForm {
  host: string;
  port: string;
  username: string;
  password: string;
  fromEmail: string;
  fromName: string;
}

const EMPTY_FORM: SmtpForm = {
  host: '',
  port: '587',
  username: '',
  password: '',
  fromEmail: '',
  fromName: '',
};

function formFromConfiguration(
  configuration: OrganizationSmtpConfiguration,
): SmtpForm {
  return {
    host: configuration.host ?? '',
    port: String(configuration.port ?? 587),
    username: configuration.username ?? '',
    password: '',
    fromEmail: configuration.fromEmail ?? '',
    fromName: configuration.fromName ?? '',
  };
}

export function SmtpConfiguration() {
  const organizationId = useAuthStore((state) => state.orgId);
  const handleApiError = useApiErrorHandler();
  const [form, setForm] = useState<SmtpForm>(EMPTY_FORM);
  const [configuration, setConfiguration] =
    useState<OrganizationSmtpConfiguration | null>(null);
  const [verifiedDomains, setVerifiedDomains] = useState<string[]>([]);
  const [domainInput, setDomainInput] = useState('');
  const [challenge, setChallenge] =
    useState<OrganizationSmtpDomainChallenge | null>(null);
  const [verifyingDomain, setVerifyingDomain] = useState(false);
  const [checkingDomain, setCheckingDomain] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;

    if (!organizationId) {
      setError('Your organization could not be identified. Please sign in again.');
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    Promise.all([
      organizationSmtpApi.get(organizationId),
      organizationSmtpApi.getVerifiedDomains(organizationId),
    ])
      .then(([result, domainResult]) => {
        if (!active) return;
        setConfiguration(result);
        setForm(formFromConfiguration(result));
        setVerifiedDomains(domainResult.verifiedDomains);
      })
      .catch((cause: unknown) => {
        if (active) setError(handleApiError(cause, 'Unable to load SMTP settings.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [handleApiError, organizationId]);

  function updateField(field: keyof SmtpForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setError('');
    setNotice('');
  }

  async function saveConfiguration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organizationId) return;

    setSaving(true);
    setError('');
    setNotice('');
    const payload: UpdateOrganizationSmtpInput = {
      host: form.host.trim(),
      port: Number(form.port),
      username: form.username.trim(),
      fromEmail: form.fromEmail.trim(),
      fromName: form.fromName.trim(),
      ...(form.password ? { password: form.password } : {}),
    };

    try {
      const saved = await organizationSmtpApi.update(organizationId, payload);
      setConfiguration(saved);
      setForm(formFromConfiguration(saved));
      setNotice('SMTP configuration saved. Your password is stored securely.');
    } catch (cause) {
      setError(handleApiError(cause, 'Unable to save SMTP settings.'));
    } finally {
      setSaving(false);
    }
  }

  async function testConnection() {
    if (!organizationId) return;

    setTesting(true);
    setError('');
    setNotice('');
    try {
      const result = await organizationSmtpApi.test(organizationId);
      setNotice(`SMTP is working. A test email was sent to ${result.testEmailTo}.`);
    } catch (cause) {
      setError(handleApiError(cause, 'SMTP test failed. Check your settings.'));
    } finally {
      setTesting(false);
    }
  }

  async function createDomainChallenge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organizationId) return;

    setVerifyingDomain(true);
    setError('');
    setNotice('');
    try {
      const result = await organizationSmtpApi.startDomainVerification(
        organizationId,
        domainInput.trim(),
      );
      setChallenge(result);
      setDomainInput(result.domain);
      setNotice(`Add the TXT record below to verify ${result.domain}.`);
    } catch (cause) {
      setError(handleApiError(cause, 'Unable to create the DNS verification record.'));
    } finally {
      setVerifyingDomain(false);
    }
  }

  async function confirmDomainVerification() {
    if (!organizationId || !challenge) return;

    setCheckingDomain(true);
    setError('');
    setNotice('');
    try {
      const result = await organizationSmtpApi.verifyDomain(
        organizationId,
        challenge.domain,
      );
      setVerifiedDomains(result.verifiedDomains);
      setChallenge(null);
      const updatedConfiguration = await organizationSmtpApi.get(organizationId);
      setConfiguration(updatedConfiguration);
      setNotice(`${result.domain} is verified and can now be used as an SMTP sender domain.`);
    } catch (cause) {
      setError(handleApiError(cause, 'Domain verification failed. Check the TXT record and try again.'));
    } finally {
      setCheckingDomain(false);
    }
  }

  return (
    <>
      <PageHead
        title="SMTP Configuration"
        subtitle="Send your organization’s campaign emails through its own mail server."
      />

      <section className="ax-card ax-col--12" aria-labelledby="smtp-config-title">
        <div className="ax-card__header">
          <div className="ax-card__titles">
            <span className="ax-card__eyebrow">Email delivery</span>
            <h2 className="ax-card__title" id="smtp-config-title">
              Organization SMTP server
            </h2>
            <p className="ax-card__subtitle">
              Configure the sender identity used for phishing simulation campaign
              emails.
            </p>
          </div>
          {configuration?.configured && (
            <span className="ax-badge ax-badge--success">Configured</span>
          )}
        </div>

        <div className="ax-card__body" style={{ display: 'grid', gap: 'var(--ax-space-5)' }}>
          {error && (
            <div className="ax-alert ax-alert--danger" role="alert">
              <div className="ax-alert__content">
                <p className="ax-alert__message">{error}</p>
              </div>
            </div>
          )}
          {notice && (
            <div className="ax-alert ax-alert--success" role="status" aria-live="polite">
              <div className="ax-alert__content">
                <p className="ax-alert__message">{notice}</p>
              </div>
            </div>
          )}

          <div className="ax-alert ax-alert--info">
            <div className="ax-alert__content">
              <p className="ax-alert__message">
                Your SMTP password is encrypted and never shown after saving.
                Sender email must use a domain verified here with a DNS TXT record.
                Test email is sent only to your signed-in admin email.
              </p>
            </div>
          </div>

          <section aria-labelledby="smtp-domain-verification-title">
            <div className="ax-card__titles" style={{ marginBottom: 'var(--ax-space-3)' }}>
              <h3 className="ax-card__title" id="smtp-domain-verification-title">
                Verify sender domain ownership
              </h3>
              <p className="ax-card__subtitle">
                Add a DNS TXT record to prove your organization controls the domain.
                Domains entered before DNS verification are not considered verified.
              </p>
            </div>

            {verifiedDomains.length > 0 ? (
              <div className="ax-cluster" aria-label="DNS-verified domains" style={{ gap: 'var(--ax-space-2)', flexWrap: 'wrap', marginBottom: 'var(--ax-space-3)' }}>
                {verifiedDomains.map((domain) => (
                  <span key={domain} className="ax-badge ax-badge--success ax-badge--pill">
                    {domain}
                  </span>
                ))}
              </div>
            ) : (
              <p className="ax-card__subtitle" style={{ marginBottom: 'var(--ax-space-3)' }}>
                No DNS-verified sender domains yet.
              </p>
            )}

            <form onSubmit={createDomainChallenge}>
              <div className="ax-cluster" style={{ alignItems: 'flex-end', gap: 'var(--ax-space-3)' }}>
                <label className="ax-field" style={{ flex: '1 1 260px' }}>
                  <span className="ax-field__label">Domain to verify</span>
                  <input
                    className="ax-input"
                    type="text"
                    autoComplete="url"
                    placeholder="example.com"
                    value={domainInput}
                    onChange={(event) => setDomainInput(event.target.value)}
                    required
                    disabled={loading || verifyingDomain || checkingDomain}
                  />
                </label>
                <button
                  type="submit"
                  className="ax-btn ax-btn--secondary"
                  disabled={loading || verifyingDomain || checkingDomain}
                >
                  {verifyingDomain ? 'Generating…' : 'Generate TXT record'}
                </button>
              </div>
            </form>

            {challenge && (
              <div className="ax-alert ax-alert--info" style={{ marginTop: 'var(--ax-space-4)' }}>
                <div className="ax-alert__content" style={{ width: '100%' }}>
                  <p className="ax-alert__message">
                    Create this TXT record in your domain DNS settings. Keep the value
                    exact; DNS propagation may take a few minutes.
                  </p>
                  <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: 'var(--ax-space-2) var(--ax-space-4)', margin: 'var(--ax-space-3) 0' }}>
                    <dt>Record type</dt>
                    <dd style={{ margin: 0 }}>{challenge.recordType}</dd>
                    <dt>Host / name</dt>
                    <dd style={{ margin: 0, overflowWrap: 'anywhere' }}><code>{challenge.recordName}</code></dd>
                    <dt>Value</dt>
                    <dd style={{ margin: 0, overflowWrap: 'anywhere' }}><code>{challenge.recordValue}</code></dd>
                    <dt>Expires</dt>
                    <dd style={{ margin: 0 }}>{new Date(challenge.expiresAt).toLocaleString()}</dd>
                  </dl>
                  <button
                    type="button"
                    className="ax-btn ax-btn--primary"
                    onClick={confirmDomainVerification}
                    disabled={checkingDomain || verifyingDomain}
                  >
                    {checkingDomain ? 'Checking DNS…' : 'Verify TXT record'}
                  </button>
                </div>
              </div>
            )}
          </section>

          <form onSubmit={saveConfiguration}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
                gap: 'var(--ax-space-4)',
              }}
            >
              <label className="ax-field">
                <span className="ax-field__label">SMTP host</span>
                <input
                  className="ax-input"
                  type="text"
                  autoComplete="url"
                  placeholder="smtp.example.com"
                  value={form.host}
                  onChange={(event) => updateField('host', event.target.value)}
                  required
                  disabled={loading || saving}
                />
              </label>

              <label className="ax-field">
                <span className="ax-field__label">SMTP port</span>
                <input
                  className="ax-input"
                  type="number"
                  min="1"
                  max="65535"
                  value={form.port}
                  onChange={(event) => updateField('port', event.target.value)}
                  required
                  disabled={loading || saving}
                />
                <span className="ax-field__hint">
                  Port 465 uses secure TLS; other ports use STARTTLS.
                </span>
              </label>

              <label className="ax-field">
                <span className="ax-field__label">SMTP username</span>
                <input
                  className="ax-input"
                  type="text"
                  autoComplete="username"
                  value={form.username}
                  onChange={(event) => updateField('username', event.target.value)}
                  required
                  disabled={loading || saving}
                />
              </label>

              <label className="ax-field">
                <span className="ax-field__label">SMTP password</span>
                <input
                  className="ax-input"
                  type="password"
                  autoComplete="new-password"
                  placeholder={
                    configuration?.passwordConfigured
                      ? 'Leave blank to keep the current password'
                      : 'Enter SMTP password'
                  }
                  value={form.password}
                  onChange={(event) => updateField('password', event.target.value)}
                  required={!configuration?.passwordConfigured}
                  disabled={loading || saving}
                />
              </label>

              <label className="ax-field">
                <span className="ax-field__label">Sender email</span>
                <input
                  className="ax-input"
                  type="email"
                  autoComplete="email"
                  placeholder="security@example.com"
                  value={form.fromEmail}
                  onChange={(event) => updateField('fromEmail', event.target.value)}
                  required
                  disabled={loading || saving}
                />
              </label>

              <label className="ax-field">
                <span className="ax-field__label">Sender name</span>
                <input
                  className="ax-input"
                  type="text"
                  autoComplete="organization"
                  placeholder="Security Team"
                  value={form.fromName}
                  onChange={(event) => updateField('fromName', event.target.value)}
                  maxLength={100}
                  disabled={loading || saving}
                />
              </label>
            </div>

            <div
              className="ax-cluster"
              style={{
                justifyContent: 'flex-end',
                gap: 'var(--ax-space-3)',
                marginTop: 'var(--ax-space-5)',
              }}
            >
              <button
                type="button"
                className="ax-btn"
                onClick={testConnection}
                disabled={loading || saving || testing || !configuration?.configured || !configuration.fromDomainVerified}
              >
                <span className="ax-btn__label">
                  {testing ? 'Testing…' : 'Send test email'}
                </span>
              </button>
              <button
                type="submit"
                className="ax-btn ax-btn--primary"
                disabled={loading || saving || testing}
              >
                <span className="ax-btn__label">
                  {saving ? 'Saving…' : 'Save SMTP settings'}
                </span>
              </button>
            </div>
          </form>

          {loading && (
            <p className="ax-card__subtitle" role="status">
              Loading SMTP settings…
            </p>
          )}
        </div>
      </section>
    </>
  );
}

export default SmtpConfiguration;

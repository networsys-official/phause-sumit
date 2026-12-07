import { apiClient } from '../client';
import { getAppToken } from '../../stores/auth.store';

export interface OrganizationSmtpConfiguration {
  configured: boolean;
  host?: string;
  port?: number;
  username?: string;
  fromEmail?: string;
  fromName?: string | null;
  passwordConfigured: boolean;
}

export interface UpdateOrganizationSmtpInput {
  host: string;
  port: number;
  username: string;
  password?: string;
  fromEmail: string;
  fromName?: string;
}

export interface OrganizationSmtpTestResult {
  connected: true;
  testEmailSent: true;
  testEmailTo: string;
}

const endpoint = (organizationId: string) =>
  `/api/organizations/${encodeURIComponent(organizationId)}/smtp`;

export const organizationSmtpApi = {
  get(organizationId: string): Promise<OrganizationSmtpConfiguration> {
    return apiClient.get(endpoint(organizationId), getAppToken);
  },

  update(
    organizationId: string,
    configuration: UpdateOrganizationSmtpInput,
  ): Promise<OrganizationSmtpConfiguration> {
    return apiClient.patch(endpoint(organizationId), getAppToken, configuration);
  },

  test(organizationId: string): Promise<OrganizationSmtpTestResult> {
    return apiClient.post(`${endpoint(organizationId)}/test`, getAppToken);
  },
};

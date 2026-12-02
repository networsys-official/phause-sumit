/*
 * Phause — Roles API (RBAC).
 *
 * All routes use adminToken (Bearer).
 * Endpoints:
 *   GET    /api/admin/roles              — List roles
 *   POST   /api/admin/roles              — Create role (with permissions array)
 *   GET    /api/admin/permissions        — List permission catalog
 *   POST   /api/admin/permissions        — Add a permission key
 *   POST   /api/admin/roles/assign       — Assign a role to an org user
 *   PATCH  /api/admin/roles/:roleName    — Update a role's permissions
 *   DELETE /api/admin/roles/:roleName    — Delete a role
 */

import { apiClient } from '../client';
import { getAdminToken, useAuthStore } from '../../stores/auth.store';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface Role {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  createdAt: string;
}

export interface RoleAssignment {
  userId: string;
  roleId: string;
  /** Explicit permissions to set on the user — bypasses server-side role lookup */
  permissions?: string[];
}

export type RoleFormValues = Pick<Role, 'name' | 'permissions'>;

export interface PermissionCatalogItem {
  key: string;
  description: string | null;
}

export interface PermissionGroup {
  group: string;
  permissions: Array<{ key: string; label: string }>;
}

const RESOURCE_GROUPS: Record<string, string> = {
  organization: 'Organisations',
  employee: 'Employees',
  campaign: 'Campaigns',
  template: 'Templates',
  report: 'Reports & Risk',
  risk: 'Reports & Risk',
  training: 'Training',
  plan: 'Billing',
  subscription: 'Billing',
  role: 'RBAC',
  'org-user': 'Access Control',
};

const RESOURCE_LABELS: Record<string, { singular: string; plural: string }> = {
  organization: { singular: 'organization', plural: 'organizations' },
  employee: { singular: 'employee', plural: 'employees' },
  campaign: { singular: 'campaign', plural: 'campaigns' },
  template: { singular: 'template', plural: 'templates' },
  report: { singular: 'report', plural: 'reports' },
  risk: { singular: 'risk score', plural: 'risk scores' },
  training: { singular: 'training module', plural: 'training modules' },
  plan: { singular: 'plan', plural: 'plans' },
  subscription: { singular: 'subscription', plural: 'subscriptions' },
  role: { singular: 'role', plural: 'roles' },
  'org-user': { singular: 'organization user', plural: 'organization users' },
};

const ACTION_LABELS: Record<string, string> = {
  read: 'View',
  create: 'Create',
  manage: 'Manage',
  dispatch: 'Dispatch',
  generate: 'Generate',
  authorize: 'Authorize',
  complete: 'Record completion for',
};

function titleCase(value: string): string {
  return value
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ');
}

function permissionLabel(permission: PermissionCatalogItem): string {
  if (permission.description?.trim()) return permission.description.trim();
  const [resource, action] = permission.key.split(':', 2);
  const resourceLabels = RESOURCE_LABELS[resource];
  if (!action || !resourceLabels) return titleCase(resource);
  const verb = ACTION_LABELS[action] ?? titleCase(action);
  const noun = action === 'read' || action === 'manage'
    ? resourceLabels.plural
    : resourceLabels.singular;
  return `${verb} ${noun}`;
}

/** Group catalog entries for role forms without maintaining a hardcoded key list. */
export function groupPermissions(permissions: PermissionCatalogItem[]): PermissionGroup[] {
  const groups = new Map<string, PermissionGroup['permissions']>();
  for (const permission of permissions) {
    const resource = permission.key.split(':', 1)[0];
    const group = RESOURCE_GROUPS[resource] ?? titleCase(resource);
    const items = groups.get(group) ?? [];
    items.push({ key: permission.key, label: permissionLabel(permission) });
    groups.set(group, items);
  }
  return [...groups.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([group, items]) => ({
      group,
      permissions: items.sort((left, right) => left.key.localeCompare(right.key)),
    }));
}

// ── Adapters ──────────────────────────────────────────────────────────────────

function adaptRole(raw: Record<string, unknown>): Role {
  return {
    id:          String(raw.id ?? raw.name ?? ''),
    name:        String(raw.name ?? ''),
    description: String(raw.description ?? ''),
    permissions: Array.isArray(raw.permissions) ? (raw.permissions as string[]) : [],
    createdAt:   String(raw.createdAt ?? raw.created_at ?? ''),
  };
}

// ── API functions ─────────────────────────────────────────────────────────────

/** List all roles — GET /api/admin/roles */
export async function listRoles(): Promise<Role[]> {
  const raw = await apiClient.get<unknown[]>('/api/admin/roles', getAdminToken);
  if (!Array.isArray(raw)) throw new Error('The roles API returned an invalid response.');
  return raw.map((r) => adaptRole(r as Record<string, unknown>));
}

/** List the database-backed permission catalog — GET /api/admin/permissions */
export async function listPermissionCatalog(): Promise<PermissionCatalogItem[]> {
  const raw = await apiClient.get<unknown[]>('/api/admin/permissions', getAdminToken);
  if (!Array.isArray(raw)) throw new Error('The permissions API returned an invalid response.');
  return raw.map((entry) => {
    if (!entry || typeof entry !== 'object' || typeof (entry as Record<string, unknown>).key !== 'string') {
      throw new Error('The permissions API returned an invalid permission entry.');
    }
    const record = entry as Record<string, unknown>;
    return {
      key: record.key as string,
      description: typeof record.description === 'string' ? record.description : null,
    };
  });
}

/** Add a permission key to the catalog — POST /api/admin/permissions */
export async function createPermission(
  key: string,
  description?: string,
): Promise<PermissionCatalogItem> {
  const raw = await apiClient.post<Record<string, unknown>>(
    '/api/admin/permissions',
    getAdminToken,
    { key, description },
  );
  if (typeof raw?.key !== 'string') {
    throw new Error('The permissions API returned an invalid permission entry.');
  }
  return {
    key: raw.key,
    description: typeof raw.description === 'string' ? raw.description : null,
  };
}

/** Create a role — POST /api/admin/roles */
export async function createRole(values: RoleFormValues): Promise<Role> {
  const orgId = useAuthStore.getState().orgId;
  if (!orgId) throw new Error('Select an organization before creating a role.');
  const raw = await apiClient.post<Record<string, unknown>>('/api/admin/roles', getAdminToken, {
    orgId,
    role: values.name,
    permissions: values.permissions,
  });
  return adaptRole(raw);
}

/**
 * Assign a role to an org user — POST /api/admin/roles/assign
 * Requires x-tenant-id header (already set by the api client for admin role).
 * Always sends permissions explicitly so the backend doesn't have to resolve
 * them from the role name (which can fail if normalization differs).
 */
export async function assignRole(assignment: RoleAssignment): Promise<void> {
  const body: Record<string, unknown> = {
    userId: assignment.userId,
    role: assignment.roleId,
  };
  if (assignment.permissions !== undefined) {
    body.permissions = assignment.permissions;
  }
  await apiClient.post<unknown>('/api/admin/roles/assign', getAdminToken, body);
}

/** Update a role's permissions — PATCH /api/admin/roles/:roleName */
export async function updateRole(roleName: string, permissions: string[]): Promise<Role> {
  const orgId = useAuthStore.getState().orgId;
  if (!orgId) throw new Error('Select an organization before updating a role.');
  const raw = await apiClient.patch<Record<string, unknown>>(
    `/api/admin/roles/${encodeURIComponent(roleName)}`,
    getAdminToken,
    { orgId, permissions },
  );
  return adaptRole(raw);
}

/** Delete a role — DELETE /api/admin/roles/:roleName */
export async function deleteRole(roleName: string): Promise<void> {
  await apiClient.delete<void>(
    `/api/admin/roles/${encodeURIComponent(roleName)}`,
    getAdminToken,
  );
}

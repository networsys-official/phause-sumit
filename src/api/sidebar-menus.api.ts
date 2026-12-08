import { apiClient } from './client';
import { getAdminToken, getAppToken } from '../stores/auth.store';
import type { ManagedSidebarMenu } from '../lib/sidebar-menus';

export type SidebarMenuInput = Pick<
  ManagedSidebarMenu,
  'label' | 'section' | 'icon' | 'destinationType' | 'target' | 'permissionKey'
>;

function adaptMenu(value: unknown): ManagedSidebarMenu {
  if (!value || typeof value !== 'object') {
    throw new Error('The sidebar menus API returned an invalid menu.');
  }
  const record = value as Record<string, unknown>;
  if (
    typeof record.id !== 'string' ||
    typeof record.label !== 'string' ||
    typeof record.section !== 'string' ||
    typeof record.icon !== 'string' ||
    (record.destinationType !== 'internal' && record.destinationType !== 'external') ||
    typeof record.target !== 'string' ||
    typeof record.permissionKey !== 'string'
  ) {
    throw new Error('The sidebar menus API returned an invalid menu.');
  }
  return {
    id: record.id,
    label: record.label,
    section: record.section,
    icon: record.icon,
    destinationType: record.destinationType,
    target: record.target,
    permissionKey: record.permissionKey,
    enabled: record.enabled !== false,
    sortOrder: typeof record.sortOrder === 'number' ? record.sortOrder : 0,
  };
}

/** Fetch enabled menu definitions for the signed-in sidebar. */
export async function listAvailableSidebarMenus(): Promise<ManagedSidebarMenu[]> {
  const raw = await apiClient.get<unknown[]>('/api/sidebar-menus', getAppToken);
  if (!Array.isArray(raw)) throw new Error('The sidebar menus API returned an invalid response.');
  return raw.map(adaptMenu);
}

/** Fetch all menu definitions for the Super Admin menu editor. */
export async function listAdminSidebarMenus(): Promise<ManagedSidebarMenu[]> {
  const raw = await apiClient.get<unknown[]>('/api/admin/sidebar-menus', getAdminToken);
  if (!Array.isArray(raw)) throw new Error('The sidebar menus API returned an invalid response.');
  return raw.map(adaptMenu);
}

export async function createSidebarMenu(input: SidebarMenuInput): Promise<ManagedSidebarMenu> {
  return adaptMenu(
    await apiClient.post<unknown>('/api/admin/sidebar-menus', getAdminToken, input),
  );
}

export async function updateSidebarMenu(
  id: string,
  input: SidebarMenuInput,
): Promise<ManagedSidebarMenu> {
  return adaptMenu(
    await apiClient.patch<unknown>(
      `/api/admin/sidebar-menus/${encodeURIComponent(id)}`,
      getAdminToken,
      input,
    ),
  );
}

export async function deleteSidebarMenu(id: string): Promise<void> {
  await apiClient.delete(`/api/admin/sidebar-menus/${encodeURIComponent(id)}`, getAdminToken);
}

export interface SidebarMenuItem {
  slug: string;
  to: string;
  label: string;
  icon: string;
  section: string;
  permission?: string;
  orgAdminOnly?: boolean;
  adminOnly?: boolean;
  alsoActive?: string[];
}

export interface ManagedSidebarMenu {
  id: string;
  label: string;
  section: string;
  icon: string;
  destinationType: 'internal' | 'external';
  target: string;
  permissionKey: string;
  enabled: boolean;
  sortOrder: number;
}

export interface InternalMenuDestination {
  path: string;
  label: string;
  section: string;
  icon: string;
  permission: string;
}

export const INTERNAL_MENU_DESTINATIONS: InternalMenuDestination[] = [
  { path: '/organisations/org', label: 'Org', section: 'Organisations', icon: 'building', permission: 'organization:read' },
  { path: '/organisations/org-user', label: 'Org User', section: '', icon: 'user', permission: 'org-user' },
  { path: '/employees', label: 'Employees', section: 'Employees', icon: 'users-group', permission: 'employee:read' },
  { path: '/templates', label: 'Templates', section: 'Templates', icon: 'article', permission: 'template:read' },
  { path: '/api/campaigns', label: 'Campaigns', section: 'Campaigns', icon: 'article', permission: 'campaign:read' },
  { path: '/api/campaigns/new', label: 'Create Campaign', section: 'Campaigns', icon: 'apps', permission: 'campaign:create' },
  { path: '/tracking-events', label: 'Tracking Events', section: '', icon: 'activity', permission: 'campaign:read' },
  { path: '/reports', label: 'Reports & Risk Scores', section: 'Reports', icon: 'files', permission: 'report:read' },
  { path: '/training', label: 'Training & Remediation', section: 'Training', icon: 'apps', permission: 'training:read' },
  { path: '/billing', label: 'Billing & Plans', section: 'Billing', icon: 'apps', permission: 'subscription:read' },
];

export const MENU_ICON_OPTIONS = [
  'layout-dashboard',
  'apps',
  'shopping-bag',
  'shopping-cart',
  'users-group',
  'mail',
  'folders',
  'currency-bitcoin',
  'diamond',
  'briefcase-2',
  'article',
  'files',
  'lock',
  'alert-triangle',
  'components',
  'activity',
  'building',
  'user',
];

export const MENU_PERMISSIONS = {
  organizations: 'organization:read',
  employees: 'employee:read',
  templates: 'template:read',
  campaigns: 'campaign:read',
  reports: 'report:read',
  training: 'training:read',
  billing: 'subscription:read',
  orgUsers: 'org-user',
} as const;

/** Sidebar entries and their route-level permission keys share one source. */
export const SIDEBAR_MENU_ITEMS: SidebarMenuItem[] = [
  { section: '', slug: 'dashboard', to: '/dashboard', label: 'Dashboard', icon: 'layout-dashboard' },
  { section: 'Organisations', slug: 'organisations/org', to: '/organisations/org', label: 'Org', icon: 'building', permission: MENU_PERMISSIONS.organizations },
  { section: '', slug: 'organisations/org-user', to: '/organisations/org-user', label: 'Org User', icon: 'user', permission: MENU_PERMISSIONS.orgUsers },
  { section: 'Employees', slug: 'employees', to: '/employees', label: 'Employees', icon: 'users-group', permission: MENU_PERMISSIONS.employees },
  { section: 'Templates', slug: 'templates', to: '/templates', label: 'Templates', icon: 'article', permission: MENU_PERMISSIONS.templates },
  { section: 'Campaigns', slug: 'api/campaigns', to: '/api/campaigns', label: 'Campaigns', icon: 'article', permission: MENU_PERMISSIONS.campaigns, alsoActive: ['api/campaigns/new'] },
  { section: '', slug: 'tracking-events', to: '/tracking-events', label: 'Tracking Events', icon: 'activity', permission: MENU_PERMISSIONS.campaigns },
  { section: 'Reports', slug: 'reports', to: '/reports', label: 'Reports & Risk Scores', icon: 'files', permission: MENU_PERMISSIONS.reports },
  { section: 'Training', slug: 'training', to: '/training', label: 'Training & Remediation', icon: 'apps', permission: MENU_PERMISSIONS.training },
  { section: 'Billing', slug: 'billing', to: '/billing', label: 'Billing & Plans', icon: 'credit-card', permission: MENU_PERMISSIONS.billing },
  { section: 'Settings', slug: 'smtp-configuration', to: '/smtp-configuration', label: 'SMTP Configuration', icon: 'mail', orgAdminOnly: true },
  { section: 'Access Control', slug: 'rbac', to: '/rbac', label: 'Roles & Permissions', icon: 'shield-lock', adminOnly: true },
];

/** Menus regular org-user roles may receive by selecting their read permission. */
export const ROLE_ASSIGNABLE_SIDEBAR_MENUS = SIDEBAR_MENU_ITEMS.filter(
  (item): item is SidebarMenuItem & { permission: string } =>
    Boolean(item.permission) && !item.adminOnly && !item.orgAdminOnly,
);

export function hasSidebarMenuPermission(
  permission: string | undefined,
  permissions: string[],
): boolean {
  if (!permission) return true;
  return permissions.includes(permission) || (
    permission === MENU_PERMISSIONS.orgUsers &&
    permissions.includes(`${MENU_PERMISSIONS.orgUsers}:create`)
  );
}

export interface SidebarMenuPermissionOption {
  permission: string;
  labels: string[];
  section: string;
}

export function getSidebarMenuPermissionOptions(
  registeredPermissions: string[],
  managedMenus: ManagedSidebarMenu[] = [],
): SidebarMenuPermissionOption[] {
  const grouped = new Map<string, SidebarMenuPermissionOption>();
  for (const item of ROLE_ASSIGNABLE_SIDEBAR_MENUS) {
    if (!registeredPermissions.includes(item.permission)) continue;
    const option = grouped.get(item.permission) ?? {
      permission: item.permission,
      labels: [],
      section: item.section,
    };
    option.labels.push(item.label);
    grouped.set(item.permission, option);
  }
  for (const item of managedMenus) {
    if (!item.enabled || !registeredPermissions.includes(item.permissionKey)) continue;
    const option = grouped.get(item.permissionKey) ?? {
      permission: item.permissionKey,
      labels: [],
      section: item.section,
    };
    if (!option.labels.includes(item.label)) option.labels.push(item.label);
    if (!option.section && item.section) option.section = item.section;
    grouped.set(item.permissionKey, option);
  }
  return [...grouped.values()];
}

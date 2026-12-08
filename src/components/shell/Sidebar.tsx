/*
 * Phause React — Sidebar (manifest-driven nav tree).
 *
 * RBAC: Admin sees all nav items.
 * Org user sees only items where they hold the required permission.
 * Items with no permission requirement are always visible (e.g. Dashboard).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { slugFromPath } from '../../lib/manifest';
import { Icon } from '../ui/Icon';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useAuthStore, getAppToken } from '../../stores/auth.store';
import { apiClient } from '../../api/client';
import {
  hasSidebarMenuPermission,
  SIDEBAR_MENU_ITEMS,
  type ManagedSidebarMenu,
  type SidebarMenuItem,
} from '../../lib/sidebar-menus';
import { listAvailableSidebarMenus } from '../../api/sidebar-menus.api';

import LogoIcon from '../../image/logo.png';
import LogoText from '../../image/logo-text.png';

// ── Nav item definition ────────────────────────────────────────────────────────
type NavItem = SidebarMenuItem & {
  children?: Array<{ slug: string; to: string; label: string }>;
  external?: boolean;
};

export function Sidebar({ drawerOpen = false }: { drawerOpen?: boolean }) {
  const location   = useLocation();
  const activeSlug = slugFromPath(location.pathname);
  const [filter, setFilter] = useState('');
  const [templatesOpen, setTemplatesOpen] = useState(location.pathname.startsWith('/templates'));
  const rootRef = useRef<HTMLElement>(null);
  useFocusTrap(rootRef, drawerOpen, '.ax-sidebar__filter');

  useEffect(() => {
    if (location.pathname.startsWith('/templates')) setTemplatesOpen(true);
  }, [location.pathname]);

  const userRole    = useAuthStore((s) => s.userRole);
  const permissions = useAuthStore((s) => s.permissions);
  const appToken    = useAuthStore((s) => s.appToken);
  const [permissionRefreshFailed, setPermissionRefreshFailed] = useState(false);
  const [configuredMenus, setConfiguredMenus] = useState<ManagedSidebarMenu[]>([]);
  const [menuRefreshFailed, setMenuRefreshFailed] = useState(false);

  const navItems = useMemo<NavItem[]>(() => [
    ...SIDEBAR_MENU_ITEMS,
    ...configuredMenus.map((menu) => ({
      slug: `custom-${menu.id}`,
      to: menu.target,
      label: menu.label,
      icon: menu.icon,
      section: menu.section,
      permission: menu.permissionKey,
      external: menu.destinationType === 'external',
    })),
  ], [configuredMenus]);

  useEffect(() => {
    setConfiguredMenus([]);
    setMenuRefreshFailed(false);
    if (userRole === null) return;
    let active = true;
    listAvailableSidebarMenus()
      .then((menus) => {
        if (!active) return;
        setConfiguredMenus(menus);
        setMenuRefreshFailed(false);
      })
      .catch(() => {
        if (active) setMenuRefreshFailed(true);
      });
    return () => {
      active = false;
    };
  }, [appToken, userRole]);

  // Fetch fresh permissions from the server whenever the Sidebar mounts or
  // the appToken changes. This ensures roles assigned after login are visible
  // immediately without requiring a sign-out/sign-in cycle.
  useEffect(() => {
    if (userRole !== 'org_user' || !appToken) return;
    let active = true;
    const refreshPermissions = () => {
      if (document.visibilityState === 'hidden') return;
      void apiClient
        .get<{ permissions?: string[]; user?: { permissions?: string[] } }>(
          '/api/auth/me',
          getAppToken,
        )
        .then((me) => {
          if (!active) return;
          const fresh = Array.isArray(me.permissions)
            ? me.permissions
            : Array.isArray(me.user?.permissions)
              ? me.user.permissions
              : null;
          if (fresh) {
            useAuthStore.getState().setPermissions(fresh);
            setPermissionRefreshFailed(false);
          } else {
            setPermissionRefreshFailed(true);
          }
        })
        .catch(() => {
          if (active) setPermissionRefreshFailed(true);
        });
    };

    refreshPermissions();
    window.addEventListener('focus', refreshPermissions);
    document.addEventListener('visibilitychange', refreshPermissions);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshPermissions);
      document.removeEventListener('visibilitychange', refreshPermissions);
    };
  }, [appToken, userRole]);

  const isAdmin = userRole === 'admin' || userRole === null; // null = not logged in, show all (guard elsewhere)

  /** Decide whether an item should be shown */
  function canSee(item: NavItem): boolean {
    if (item.orgAdminOnly) {
      return !isAdmin && permissions.includes('organization:manage');
    }
    if (item.adminOnly) return isAdmin;
    if (!item.permission) return true;
    if (isAdmin) return true;                // admin sees everything
    return hasSidebarMenuPermission(item.permission, permissions);
  }

  // Derive which sections to render (only sections that have ≥1 visible item)
  const visibleItems = navItems.filter(canSee).filter((item) => {
    if (!filter.trim()) return true;
    const query = filter.toLowerCase();
    return item.label.toLowerCase().includes(query) ||
           item.slug.includes(query) ||
           item.children?.some((child) =>
             child.label.toLowerCase().includes(query) || child.slug.includes(query),
           );
  });

  // Group by section preserving order, collapsing empty sections
  const rendered: React.ReactNode[] = [];
  let lastSection = '';

  for (const item of visibleItems) {
    if (item.section && item.section !== lastSection) {
      rendered.push(
        <p key={`sec-${item.section}`} className="ax-sidebar__section" role="presentation">
          {item.section}
        </p>,
      );
      lastSection = item.section;
    }

    const slugs = [item.slug, ...(item.alsoActive ?? [])];
    const isActive = !item.external && slugs.some((s) =>
      s.includes('*') ? activeSlug.startsWith(s.replace('*', '')) : activeSlug === s,
    );

    if (item.children) {
      const parentMatchesFilter = !filter.trim() ||
        item.label.toLowerCase().includes(filter.toLowerCase()) ||
        item.slug.includes(filter.toLowerCase());
      const visibleChildren = item.children.filter((child) =>
        parentMatchesFilter ||
        child.label.toLowerCase().includes(filter.toLowerCase()) ||
        child.slug.includes(filter.toLowerCase()),
      );
      const childIsActive = item.children.some((child) => activeSlug === child.slug);
      const groupId = `ax-nav-children-${item.slug.replaceAll('/', '-')}`;

      rendered.push(
        <div className="ax-nav__group" key={item.slug}>
          <button
            type="button"
            className={`ax-nav__item ax-nav__item--parent${childIsActive ? ' ax-nav__item--active is-active' : ''}`}
            role="treeitem"
            aria-level={2}
            aria-expanded={templatesOpen}
            aria-controls={groupId}
            onClick={() => setTemplatesOpen((open) => !open)}
          >
            <Icon name={item.icon} className="ax-nav__icon" />
            <span className="ax-nav__label">{item.label}</span>
            <svg className="ax-nav__caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
          <div className="ax-nav__children" id={groupId} role="group" hidden={!templatesOpen}>
            {visibleChildren.map((child) => {
              const childActive = activeSlug === child.slug;
              return (
                <Link
                  key={child.slug}
                  className={`ax-nav__item ax-nav__item--child${childActive ? ' ax-nav__item--active is-active' : ''}`}
                  role="treeitem"
                  aria-level={3}
                  aria-current={childActive ? 'page' : undefined}
                  to={child.to}
                  tabIndex={childActive ? 0 : -1}
                >
                  <span className="ax-nav__label">{child.label}</span>
                </Link>
              );
            })}
          </div>
        </div>,
      );
      continue;
    }

    const linkClass = `ax-nav__item ax-nav__item--child${isActive ? ' ax-nav__item--active is-active' : ''}`;
    rendered.push(item.external ? (
      <a
        key={item.slug}
        className={linkClass}
        role="treeitem"
        aria-level={item.section ? 2 : 1}
        href={item.to}
        target="_blank"
        rel="noopener noreferrer"
        tabIndex={-1}
      >
        <Icon name={item.icon} className="ax-nav__icon" />
        <span className="ax-nav__label">{item.label}</span>
      </a>
    ) : (
      <Link
        key={item.slug}
        className={linkClass}
        role="treeitem"
        aria-level={item.section ? 2 : 1}
        aria-current={isActive ? 'page' : undefined}
        to={item.to}
        tabIndex={isActive ? 0 : -1}
      >
        <Icon name={item.icon} className="ax-nav__icon" />
        <span className="ax-nav__label">{item.label}</span>
      </Link>
    ));
  }

  // Dashboard always gets its own top-level style
  // (already handled above via aria-level but keep the parent class for the first item)

  return (
    <aside className="ax-sidebar" role="navigation" aria-label="Primary" ref={rootRef}>
      {/* ===== BRAND ===== */}
      <div className="ax-sidebar__brand">
        <Link className="ax-sidebar__logo" to="/" aria-label="Phause home">
          <span className="ax-sidebar__mark" aria-hidden="true">
            <img className="ax-icon w-40" src={LogoIcon} alt="" />
          </span>
          <span className="ax-sidebar__wordmark"><img src={LogoText} alt="" className="w-36" /></span>
        </Link>
      </div>

      {/* ===== MENU FILTER ===== */}
      <div className="ax-sidebar__search">
        <svg className="ax-icon ax-sidebar__search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" width={24} height={24} aria-hidden="true">
          <path d="M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0" />
          <path d="M21 21l-6 -6" />
        </svg>
        <input
          type="search"
          className="ax-sidebar__filter"
          placeholder="Filter menu…"
          aria-label="Filter menu"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setFilter('')}
        />
        {filter && (
          <button type="button" className="ax-sidebar__filter-clear" onClick={() => setFilter('')} aria-label="Clear filter">
            <svg className="ax-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" width={24} height={24} aria-hidden="true">
              <path d="M18 6l-12 12" /><path d="M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {/* ===== NAV TREE ===== */}
      <nav className="ax-sidebar__nav" role="tree" aria-label="Main menu">
        {(permissionRefreshFailed && userRole === 'org_user') || menuRefreshFailed ? (
          <p role="status" style={{ padding:'var(--ax-space-3) var(--ax-space-4)', fontSize:'var(--ax-text-2xs)', color:'var(--ax-viz-amber)', lineHeight:1.5 }}>
            {permissionRefreshFailed && userRole === 'org_user'
              ? 'Sidebar access could not be refreshed. Reload the page to retry.'
              : 'Custom sidebar menus could not be loaded. Reload the page to retry.'}
          </p>
        ) : null}

        {/* Dashboard (top-level, always visible) */}
        {canSee(navItems[0]) && (
          <Link
            className={`ax-nav__item ax-nav__item--parent${activeSlug === 'dashboard' || activeSlug === '' ? ' ax-nav__item--active is-active' : ''}`}
            role="treeitem"
            aria-level={1}
            aria-current={activeSlug === 'dashboard' || activeSlug === '' ? 'page' : undefined}
            to="/dashboard"
            tabIndex={activeSlug === 'dashboard' || activeSlug === '' ? 0 : -1}
          >
            <Icon name="layout-dashboard" className="ax-nav__icon" />
            <span className="ax-nav__label">Phause Dashboard </span>
          </Link>
        )}

        {/* All other items (skip dashboard — index 0) */}
        {visibleItems[0] === navItems[0] ? rendered.slice(1) : rendered}

        {/* No access message for org users with no permissions */}
        {!isAdmin && visibleItems.length <= 1 && (
          <div style={{ padding: 'var(--ax-space-4) var(--ax-space-5)', fontSize: 'var(--ax-text-xs)', color: 'var(--ax-text-subtle)', lineHeight: 1.6 }}>
            No modules assigned yet. Contact your admin to request access.
          </div>
        )}
      </nav>
    </aside>
  );
}

export default Sidebar;

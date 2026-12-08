import { useState } from 'react';
import {
  createSidebarMenu,
  deleteSidebarMenu,
  updateSidebarMenu,
  type SidebarMenuInput,
} from '../../api/sidebar-menus.api';
import type { PermissionCatalogItem } from '../../api/roles/roles.api';
import {
  INTERNAL_MENU_DESTINATIONS,
  MENU_ICON_OPTIONS,
  type ManagedSidebarMenu,
} from '../../lib/sidebar-menus';

export function SidebarMenuCatalog({
  menus,
  permissions,
  loading,
  error,
  onCreated,
  onUpdated,
  onDeleted,
}: {
  menus: ManagedSidebarMenu[];
  permissions: PermissionCatalogItem[];
  loading: boolean;
  error: string;
  onCreated: (menu: ManagedSidebarMenu) => void;
  onUpdated: (menu: ManagedSidebarMenu) => void;
  onDeleted: (id: string) => void;
}) {
  const [destinationType, setDestinationType] = useState<'internal' | 'external'>('internal');
  const [target, setTarget] = useState(INTERNAL_MENU_DESTINATIONS[0]?.path ?? '');
  const [label, setLabel] = useState(INTERNAL_MENU_DESTINATIONS[0]?.label ?? '');
  const [section, setSection] = useState(INTERNAL_MENU_DESTINATIONS[0]?.section ?? '');
  const [icon, setIcon] = useState(INTERNAL_MENU_DESTINATIONS[0]?.icon ?? MENU_ICON_OPTIONS[0]);
  const [permissionKey, setPermissionKey] = useState(INTERNAL_MENU_DESTINATIONS[0]?.permission ?? '');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  function changeDestinationType(value: 'internal' | 'external') {
    setDestinationType(value);
    setFormError('');
    if (value === 'internal') {
      const first = INTERNAL_MENU_DESTINATIONS[0];
      setTarget(first.path);
      setLabel(first.label);
      setSection(first.section);
      setIcon(first.icon);
      setPermissionKey(first.permission);
    } else {
      setTarget('');
      setLabel('');
      setSection('External links');
      setIcon('apps');
      setPermissionKey(permissions[0]?.key ?? '');
    }
  }

  function selectInternalDestination(path: string) {
    const destination = INTERNAL_MENU_DESTINATIONS.find((item) => item.path === path);
    if (!destination) return;
    setTarget(destination.path);
    setLabel(destination.label);
    setSection(destination.section);
    setIcon(destination.icon);
    setPermissionKey(destination.permission);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const input: SidebarMenuInput = {
        label: label.trim(),
        section: section.trim(),
        icon,
        destinationType,
        target: target.trim(),
        permissionKey,
      };
      if (editingId) {
        onUpdated(await updateSidebarMenu(editingId, input));
        setEditingId(null);
      } else {
        onCreated(await createSidebarMenu(input));
      }
      if (destinationType === 'external') {
        setTarget('');
        setLabel('');
      }
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : 'Unable to create the menu.');
    } finally {
      setSaving(false);
    }
  }

  function editMenu(menu: ManagedSidebarMenu) {
    setEditingId(menu.id);
    setDestinationType(menu.destinationType);
    setTarget(menu.target);
    setLabel(menu.label);
    setSection(menu.section);
    setIcon(menu.icon);
    setPermissionKey(menu.permissionKey);
    setFormError('');
  }

  function cancelEdit() {
    setEditingId(null);
    setFormError('');
    changeDestinationType('internal');
  }

  async function removeMenu(menu: ManagedSidebarMenu) {
    setFormError('');
    setDeletingId(menu.id);
    try {
      await deleteSidebarMenu(menu.id);
      onDeleted(menu.id);
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : 'Unable to remove the menu.');
    } finally {
      setDeletingId(null);
    }
  }

  const externalPermissions = permissions.filter(({ key }) => key.trim());

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(340px,100%),1fr))', gap: 'var(--ax-space-5)' }}>
      <section className="ax-card" aria-labelledby="menu-create-title">
        <div className="ax-card__header">
          <div className="ax-card__titles">
            <h2 className="ax-card__title" id="menu-create-title">{editingId ? 'Edit sidebar menu' : 'Add a sidebar menu'}</h2>
            <p className="ax-card__subtitle">Link an existing app page or an external HTTP(S) destination.</p>
          </div>
        </div>
        <form className="ax-card__body" onSubmit={submit} style={{ display: 'grid', gap: 'var(--ax-space-4)' }}>
          <div className="ax-field">
            <label className="ax-label" htmlFor="menu-destination-type">Destination type</label>
            <select
              id="menu-destination-type"
              className="ax-select"
              value={destinationType}
              onChange={(event) => changeDestinationType(event.target.value as 'internal' | 'external')}
            >
              <option value="internal">Existing app page</option>
              <option value="external">External URL</option>
            </select>
          </div>

          {destinationType === 'internal' ? (
            <div className="ax-field">
              <label className="ax-label" htmlFor="menu-internal-target">App page</label>
              <select
                id="menu-internal-target"
                className="ax-select"
                value={target}
                onChange={(event) => selectInternalDestination(event.target.value)}
              >
                {INTERNAL_MENU_DESTINATIONS.map((destination) => (
                  <option key={destination.path} value={destination.path}>{destination.label} · {destination.path}</option>
                ))}
              </select>
            </div>
          ) : (
            <div className="ax-field">
              <label className="ax-label" htmlFor="menu-external-target">Destination URL</label>
              <input
                id="menu-external-target"
                className="ax-input"
                type="url"
                value={target}
                onChange={(event) => setTarget(event.target.value)}
                placeholder="https://example.com"
                required
              />
            </div>
          )}

          <div className="ax-field">
            <label className="ax-label" htmlFor="menu-label">Menu label</label>
            <input id="menu-label" className="ax-input" value={label} onChange={(event) => setLabel(event.target.value)} maxLength={60} required />
          </div>

          <div className="ax-field">
            <label className="ax-label" htmlFor="menu-section">Sidebar section</label>
            <input id="menu-section" className="ax-input" value={section} onChange={(event) => setSection(event.target.value)} maxLength={60} placeholder="Workspace" />
          </div>

          <div className="ax-field">
            <label className="ax-label" htmlFor="menu-icon">Icon</label>
            <select id="menu-icon" className="ax-select" value={icon} onChange={(event) => setIcon(event.target.value)}>
              {MENU_ICON_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </div>

          <div className="ax-field">
            <label className="ax-label" htmlFor="menu-permission">Required permission</label>
            {destinationType === 'internal' ? (
              <input id="menu-permission" className="ax-input" value={permissionKey} readOnly aria-readonly="true" />
            ) : (
              <select
                id="menu-permission"
                className="ax-select"
                value={permissionKey}
                onChange={(event) => setPermissionKey(event.target.value)}
                required
                disabled={!externalPermissions.length}
              >
                {externalPermissions.map(({ key }) => <option key={key} value={key}>{key}</option>)}
              </select>
            )}
            {destinationType === 'external' && !externalPermissions.length && (
              <p className="ax-field__hint">Add a permission in the Permissions tab before creating an external menu.</p>
            )}
            <p className="ax-field__hint">Only users with this permission will see the menu.</p>
          </div>

          {formError && <p role="alert" className="ax-field__error">{formError}</p>}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--ax-space-2)' }}>
            <button type="submit" className="ax-btn ax-btn--primary" disabled={saving || (destinationType === 'external' && !externalPermissions.length)}>
              {saving ? (editingId ? 'Saving…' : 'Adding…') : (editingId ? 'Save changes' : 'Add menu')}
            </button>
            {editingId && <button type="button" className="ax-btn ax-btn--secondary" onClick={cancelEdit} disabled={saving}>Cancel edit</button>}
          </div>
          {destinationType === 'external' && (
            <p style={{ margin: 0, color: 'var(--ax-text-muted)', fontSize: 'var(--ax-text-xs)', lineHeight: 1.5 }}>
              External destinations open in a new tab. Their destination must enforce its own access control.
            </p>
          )}
        </form>
      </section>

      <section className="ax-card" aria-labelledby="menu-list-title">
        <div className="ax-card__header">
          <div className="ax-card__titles">
            <h2 className="ax-card__title" id="menu-list-title">Configured menus</h2>
            <p className="ax-card__subtitle">{menus.length} custom {menus.length === 1 ? 'menu' : 'menus'} available across organizations.</p>
          </div>
        </div>
        <div className="ax-card__body" style={{ display: 'grid', gap: 'var(--ax-space-3)' }}>
          {error && <div role="alert" className="ax-alert ax-alert--danger"><p className="ax-alert__message">{error}</p></div>}
          {loading ? (
            <p role="status" style={{ color: 'var(--ax-text-muted)' }}>Loading menu catalog…</p>
          ) : menus.length === 0 ? (
            <p style={{ color: 'var(--ax-text-muted)' }}>No custom menus yet. Add one to make it available for role assignment.</p>
          ) : menus.map((menu) => (
            <article key={menu.id} style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: 'var(--ax-space-2)', alignItems: 'center', padding: 'var(--ax-space-3)', border: '1px solid var(--ax-border)', borderRadius: 'var(--ax-radius-md)' }}>
              <div style={{ minWidth: 0 }}>
                <strong style={{ display: 'block', color: 'var(--ax-text-strong)' }}>{menu.label}</strong>
                <span style={{ display: 'block', color: 'var(--ax-text-muted)', fontSize: 'var(--ax-text-xs)', overflowWrap: 'anywhere' }}>
                  {menu.destinationType === 'internal' ? 'App page' : 'External link'} · {menu.target}
                </span>
                <code style={{ display: 'inline-block', marginTop: 'var(--ax-space-1)', color: 'var(--ax-accent)', fontSize: 'var(--ax-text-2xs)' }}>
                  {menu.permissionKey}
                </code>
              </div>
              <button
                type="button"
                className="ax-btn ax-btn--secondary ax-btn--sm"
                onClick={() => editMenu(menu)}
                disabled={Boolean(deletingId) || saving}
                aria-label={`Edit ${menu.label} menu`}
              >
                Edit
              </button>
              <button
                type="button"
                className="ax-btn ax-btn--ghost ax-btn--sm"
                onClick={() => void removeMenu(menu)}
                disabled={Boolean(deletingId) || saving}
                aria-label={`Remove ${menu.label} menu`}
              >
                {deletingId === menu.id ? 'Removing…' : 'Remove'}
              </button>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

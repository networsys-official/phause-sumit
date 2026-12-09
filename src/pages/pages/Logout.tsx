/*
 * Phause — Logout route.
 *
 * Reuses the same API-backed logout handler as the header action.
 */
import { useEffect } from 'react';
import { logoutUser } from '../../api/auth/auth.api';

export function Logout() {
  useEffect(() => {
    void logoutUser();
  }, []);

  return (
    <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: 'var(--ax-canvas)', color: 'var(--ax-text-strong)' }}>
      <p role="status" aria-live="polite">Signing out…</p>
    </main>
  );
}

export default Logout;

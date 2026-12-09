import { useEffect } from 'react';
import { ApiError, apiClient } from '../api/client';
import { logoutUser } from '../api/auth/auth.api';
import { getAppToken } from '../stores/auth.store';

export function useAuthSync() {
  useEffect(() => {
    let active = true;
    let checking = false;

    const checkSession = async () => {
      if (!active || checking || document.visibilityState !== 'visible' || !getAppToken()) return;

      checking = true;
      try {
        await apiClient.get<unknown>('/api/auth/profile', getAppToken);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          if (active) await logoutUser();
          return;
        }

        console.error('Unable to verify the current session:', error);
      } finally {
        checking = false;
      }
    };

    void checkSession();
    const interval = window.setInterval(() => void checkSession(), 15_000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') void checkSession();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);
}

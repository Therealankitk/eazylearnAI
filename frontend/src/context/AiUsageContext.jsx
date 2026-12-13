import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import aiService from '../services/aiService';

/*
 * Today's AI credits for the signed-in user (GET /api/ai/usage). Refreshed after AI actions
 * (utils/api.js fires "ai-usage:changed"), when the tab comes back into view, every two
 * minutes, and right after the daily reset. Until it loads, everything is allowed: the server
 * makes the real decision anyway.
 */
const AiUsageContext = createContext(null);
const OPEN = { canChat: true, canCreate: true, showMeter: false, isAdmin: false };

export const AiUsageProvider = ({ children }) => {
  const [usage, setUsage] = useState(null);
  const refresh = useCallback(() => aiService.usage().then(setUsage).catch(() => {}), []);

  useEffect(() => {
    refresh();
    let soon;
    const onChange = () => {
      clearTimeout(soon);
      soon = setTimeout(refresh, 600);
    };
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    const interval = setInterval(onVisible, 2 * 60 * 1000);
    window.addEventListener('ai-usage:changed', onChange);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(soon);
      clearInterval(interval);
      window.removeEventListener('ai-usage:changed', onChange);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  // Credits refresh at the daily reset.
  useEffect(() => {
    if (!usage?.resetsAt) return;
    const wait = new Date(usage.resetsAt).getTime() - Date.now() + 5000;
    if (wait <= 0 || wait > 25 * 60 * 60 * 1000) return;
    const timer = setTimeout(refresh, wait);
    return () => clearTimeout(timer);
  }, [usage?.resetsAt, refresh]);

  const value = useMemo(() => ({ ...OPEN, ...usage, loaded: Boolean(usage), refresh }), [usage, refresh]);
  return <AiUsageContext.Provider value={value}>{children}</AiUsageContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAiUsage = () => useContext(AiUsageContext) || { ...OPEN, loaded: false, refresh: () => {} };

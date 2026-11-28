import { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import AppRoutes from './routes/AppRoutes';
import './styles/globals.css';
import { initAppearance } from './utils/Theme';
import { AlertProvider } from './context/AlertContext';
import { LanguageProvider } from './i18n';
import ErrorBoundary from './components/common/ErrorBoundary';
import api from './services/api';
import authService from './services/authService';
import settingService from './services/settingService';

function BlockedIpScreen({ info }) {
  return (
    <div className="min-h-screen w-full bg-gray-50 dark:bg-[#09090b] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white dark:bg-[#18181b] border border-red-200 dark:border-red-900/50 rounded-md shadow-xl p-6 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-md bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 flex items-center justify-center">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-red-600 dark:text-red-400">
            403 Forbidden
          </p>
          <h1 className="text-lg font-bold text-gray-900 dark:text-white">
            Access Denied
          </h1>
          <p className="text-sm text-gray-600 dark:text-zinc-400 leading-relaxed">
            {info?.message || 'Your IP address has been blocked by system administrators.'}
          </p>
        </div>
        {info?.ip && (
          <div className="px-3 py-2 rounded-md bg-red-50 dark:bg-red-950/30 border border-red-200/70 dark:border-red-900/40 text-xs font-mono text-red-700 dark:text-red-300">
            IP: {info.ip}
          </div>
        )}
      </div>
    </div>
  );
}

function App() {
  const [ipChecking, setIpChecking] = useState(true);
  const [blockedIpInfo, setBlockedIpInfo] = useState(null);

  useEffect(() => {
    initAppearance();

    let cancelled = false;
    if (authService.getToken()) {
      settingService.syncAppearanceSettings().catch(() => {});
    }
    const handleIpBlocked = (event) => {
      if (!cancelled) {
        setBlockedIpInfo(event?.detail || { message: 'Your IP address has been blocked by system administrators.' });
        setIpChecking(false);
      }
    };

    window.addEventListener('ip-blocked', handleIpBlocked);

    api.get('/health', { noCache: true })
      .catch((err) => {
        if (!cancelled && (err?.ip_blocked || err?.error === 'IP_BLOCKED')) {
          setBlockedIpInfo({
            ip: err?.ip || null,
            message: err?.message,
          });
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIpChecking(false);
        }
      });

    return () => {
      cancelled = true;
      window.removeEventListener('ip-blocked', handleIpBlocked);
    };
  }, []);

  if (ipChecking) {
    return <div className="min-h-screen bg-gray-50 dark:bg-[#09090b]" />;
  }

  if (blockedIpInfo) {
    return <BlockedIpScreen info={blockedIpInfo} />;
  }

  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AlertProvider>
          <div className="min-h-screen bg-gray-50 dark:bg-[#09090b] text-gray-900 dark:text-zinc-100 transition-colors duration-200">
            <AppRoutes />
          </div>
        </AlertProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}

export default App;

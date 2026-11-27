import { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import AppRoutes from './routes/AppRoutes';
import ErrorBoundary from './components/common/ErrorBoundary';
import tourism_logo from './assets/images/tourism_logo.png';
import AngkorVerseAdModal from './components/common/AngkorVerseAdModal';
import api, { ROOT_API_URL } from './services/api';

function BlockedIpScreen({ info }) {
  return (
    <div className="min-h-screen w-full bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-red-200 rounded-md shadow-xl p-6 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-md bg-red-500/10 text-red-600 border border-red-500/20 flex items-center justify-center">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-red-600">
            403 Forbidden
          </p>
          <h1 className="text-lg font-bold text-gray-900">
            Access Denied
          </h1>
          <p className="text-sm text-gray-600 leading-relaxed">
            {info?.message || 'Your IP address has been blocked by system administrators.'}
          </p>
        </div>
        {info?.ip && (
          <div className="px-3 py-2 rounded-md bg-red-50 border border-red-200 text-xs font-mono text-red-700">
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
    let cancelled = false;
    const handleIpBlocked = (event) => {
      if (!cancelled) {
        setBlockedIpInfo(event?.detail || { message: 'Your IP address has been blocked by system administrators.' });
        setIpChecking(false);
      }
    };

    window.addEventListener('ip-blocked', handleIpBlocked);

    api.get(`${ROOT_API_URL}/health`)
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
    return <div className="min-h-screen bg-gray-50" />;
  }

  if (blockedIpInfo) {
    return <BlockedIpScreen info={blockedIpInfo} />;
  }

  return (
    <ErrorBoundary>
      <link rel="icon" type="image/png" href={tourism_logo} />
      <AppRoutes />
      <AngkorVerseAdModal />
    </ErrorBoundary>
  );
}

export default App;

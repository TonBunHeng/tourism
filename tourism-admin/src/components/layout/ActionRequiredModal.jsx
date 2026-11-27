import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Building2, CalendarCheck, X } from 'lucide-react';
import dashboardService from '../../services/dashboardService';
import authService, { isFullAdminRole } from '../../services/authService';
import { useLanguage } from '../../i18n';

const DISMISSED_KEY = 'action_required_dismissed';

export default function ActionRequiredModal() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [counts, setCounts] = useState({ bookings: 0, verifications: 0 });

  const role = authService.getCurrentUser()?.role;
  const isPrivileged = isFullAdminRole(role);

  useEffect(() => {
    let cancelled = false;

    try {
      if (sessionStorage.getItem(DISMISSED_KEY) === 'true') {
        return;
      }
    } catch {
      // Proceed if sessionStorage is restricted.
    }

    const checkPendingActions = async () => {
      try {
        const res = await dashboardService.getStats('yearly');
        if (cancelled) return;

        const bookings = Number(res?.data?.stats?.pending_bookings || 0);
        const verifications = isPrivileged ? Number(res?.data?.stats?.pending_verifications || 0) : 0;

        if (bookings > 0 || verifications > 0) {
          setCounts({ bookings, verifications });
          setIsOpen(true);
        }
      } catch {
        // Silently ignore if stats fail to load on startup.
      }
    };

    checkPendingActions();
    return () => {
      cancelled = true;
    };
  }, [isPrivileged]);

  const handleDismiss = () => {
    setIsOpen(false);
    try {
      sessionStorage.setItem(DISMISSED_KEY, 'true');
    } catch {
      // Ignore storage error.
    }
  };

  const handleNavigate = (path) => {
    handleDismiss();
    navigate(path);
  };

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') handleDismiss();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-alert-backdrop"
      onClick={handleDismiss}
      role="dialog"
      aria-modal="true"
      aria-labelledby="action-required-modal-title"
    >
      <div
        className="w-full max-w-md bg-[var(--color-white)] dark:bg-[var(--color-bg-dark-modal)] border border-gray-200 dark:border-zinc-800 rounded-md shadow-2xl overflow-hidden animate-alert-popup relative"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6 text-center">
          <div className="flex justify-center mb-4 animate-alert-icon">
            <div className="w-14 h-14 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25 flex items-center justify-center">
              <AlertTriangle className="w-7 h-7" />
            </div>
          </div>

          <h3
            id="action-required-modal-title"
            className="text-lg font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] tracking-tight"
          >
            {t('dashboard.actionRequired', 'Action Required in Tourism System')}
          </h3>

          <p className="text-sm text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-2 leading-relaxed">
            {t('dashboard.youHave', 'You have')}{' '}
            {counts.bookings > 0 && (
              <strong className="text-amber-700 dark:text-amber-300">
                {t('dashboard.pendingBookingsCount', '{count} pending booking(s)').replace('{count}', counts.bookings)}
              </strong>
            )}
            {counts.bookings > 0 && counts.verifications > 0 && t('dashboard.andText', ' and ')}
            {counts.verifications > 0 && (
              <strong className="text-amber-700 dark:text-amber-300">
                {t('dashboard.verificationRequestsCount', '{count} verification request(s)').replace('{count}', counts.verifications)}
              </strong>
            )}{' '}
            {t('dashboard.requiringAttention', 'requiring administrator attention.')}
          </p>

          <div className="mt-5 space-y-2.5 text-left">
            {counts.bookings > 0 && (
              <button
                type="button"
                onClick={() => handleNavigate('/bookings')}
                className="w-full px-4 py-2.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <CalendarCheck className="w-4 h-4 shrink-0" />
                  <span>{t('dashboard.reviewBookingsBtn', 'Review Bookings ({count})').replace('{count}', counts.bookings)}</span>
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            )}

            {isPrivileged && counts.verifications > 0 && (
              <button
                type="button"
                onClick={() => handleNavigate('/businesses')}
                className="w-full px-4 py-2.5 rounded-md border border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/80 dark:hover:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-xs sm:text-sm font-semibold transition-colors flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 shrink-0" />
                  <span>{t('dashboard.verifyRequestsBtn', 'Verify Requests ({count})').replace('{count}', counts.verifications)}</span>
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            )}
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] bg-gray-50/60 dark:bg-zinc-900/50 flex justify-end">
          <button
            type="button"
            onClick={handleDismiss}
            className="px-4 py-2 rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-gray-100 dark:hover:bg-zinc-700 text-gray-700 dark:text-zinc-200 text-xs font-medium transition-colors cursor-pointer"
          >
            {t('common.close', 'Close')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

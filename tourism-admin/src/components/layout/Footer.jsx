import { useEffect, useState } from 'react';
import { useLanguage } from '../../i18n';
import { SIDEBAR_STYLE_CHANGE_EVENT, getInitialSidebarStyle } from '../../utils/Theme';

const FOOTER_THEMES = {
  light: {
    footer: 'bg-white dark:bg-zinc-900 border-t border-gray-200 dark:border-zinc-800',
    text: 'text-gray-500 dark:text-zinc-400',
    badge: 'bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-zinc-300',
  },
  brand: {
    footer: 'bg-[#003E83] border-t border-[#002e62]',
    text: 'text-blue-100/90',
    badge: 'bg-white/15 text-white border border-white/20',
  },
  modern: {
    footer: 'bg-slate-900 dark:bg-zinc-950 border-t border-slate-800 dark:border-zinc-800',
    text: 'text-zinc-400',
    badge: 'bg-zinc-800 text-zinc-200 border border-zinc-700',
  },
};

export default function Footer() {
  const { t } = useLanguage();
  const currentYear = new Date().getFullYear();
  const [layoutStyle, setLayoutStyle] = useState(getInitialSidebarStyle);
  const theme = FOOTER_THEMES[layoutStyle] || FOOTER_THEMES.light;

  useEffect(() => {
    const onStyleChange = (e) => {
      if (e?.detail?.sidebarStyle) {
        setLayoutStyle(e.detail.sidebarStyle);
      }
    };
    window.addEventListener(SIDEBAR_STYLE_CHANGE_EVENT, onStyleChange);
    return () => window.removeEventListener(SIDEBAR_STYLE_CHANGE_EVENT, onStyleChange);
  }, []);

  return (
    <footer className={`h-14 w-full px-4 sm:px-6 flex items-center justify-between shrink-0 transition-colors duration-200 ${theme.footer}`}>
      <div className={`flex items-center gap-2 text-xs sm:text-sm ${theme.text}`}>
        <span>© {currentYear} AngkorVerses</span>
        <span className={`px-2 py-0.5 rounded-md text-[10px] sm:text-xs font-semibold ${theme.badge}`}>
          v1.5
        </span>
      </div>

      <div className={`text-xs font-medium ${theme.text}`}>
        <span>{t('common.adminPortal', 'Admin Portal')}</span>
      </div>
    </footer>
  );
}

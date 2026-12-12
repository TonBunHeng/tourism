import { useState, useRef, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell, User, Settings, LogOut, Menu,
  X, Globe, Sun, Moon, Loader2
} from "lucide-react";
import {
  getInitialTheme,
  applyThemeWithTransition,
  THEME_CHANGE_EVENT,
  isDarkTheme,
  SIDEBAR_STYLE_CHANGE_EVENT,
  getInitialSidebarStyle
} from '../../utils/Theme';
import LogoutAlert from './LogoutAlert';
import notificationService, { dedupeNotifications } from '../../services/notificationService';
import { useLanguage } from '../../i18n';
import realtimeHub from '../../utils/realtimeHub';

const HEADER_THEMES = {
  light: {
    header: 'bg-white dark:bg-zinc-900 border-b border-gray-200 dark:border-zinc-800',
    iconBtn: 'hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-600 dark:text-zinc-300',
    activeBtn: 'bg-gray-100 dark:bg-zinc-800 text-[#003E83] dark:text-blue-400',
    btnBorder: 'border border-gray-200 dark:border-zinc-700',
    sunIcon: 'text-amber-500',
    moonIcon: 'text-blue-400',
    avatarWrap: 'hover:bg-gray-100 dark:hover:bg-zinc-800',
    avatarBox: 'bg-blue-100 dark:bg-zinc-800 text-blue-700 dark:text-blue-400',
    avatarIdleBorder: 'border-gray-200 dark:border-zinc-700',
    avatarActiveBorder: 'border-[#003E83] ring-2 ring-blue-200 dark:ring-blue-900/50',
  },
  brand: {
    header: 'bg-[#003E83] border-b border-[#002e62]',
    iconBtn: 'hover:bg-white/10 text-blue-100 hover:text-white',
    activeBtn: 'bg-white/15 text-white',
    btnBorder: 'border border-white/25',
    sunIcon: 'text-amber-300',
    moonIcon: 'text-blue-200',
    avatarWrap: 'hover:bg-white/10',
    avatarBox: 'bg-white/15 text-white',
    avatarIdleBorder: 'border-white/25',
    avatarActiveBorder: 'border-white ring-2 ring-white/30',
  },
  modern: {
    header: 'bg-slate-900 dark:bg-zinc-950 border-b border-slate-800 dark:border-zinc-800',
    iconBtn: 'hover:bg-zinc-800 text-zinc-300 hover:text-white',
    activeBtn: 'bg-zinc-800 text-blue-400',
    btnBorder: 'border border-zinc-700',
    sunIcon: 'text-amber-400',
    moonIcon: 'text-blue-400',
    avatarWrap: 'hover:bg-zinc-800',
    avatarBox: 'bg-zinc-800 text-blue-400',
    avatarIdleBorder: 'border-zinc-700',
    avatarActiveBorder: 'border-blue-500 ring-2 ring-blue-500/30',
  },
};

export default function Header({ toggleSidebar, isSidebarOpen, isExpanded, toggleExpand }) {
  const navigate = useNavigate();
  const { currentLang, setLanguage, t } = useLanguage();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [showLogoutAlert, setShowLogoutAlert] = useState(false);

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingNotifs, setLoadingNotifs] = useState(false);

  const [userName, setUserName] = useState(() => {
    try {
      const u = JSON.parse(localStorage.getItem('user') || '{}');
      return u.name || u.username || 'User';
    } catch (e) {
      return 'User';
    }
  });

  const [userEmail, setUserEmail] = useState(() => {
    try {
      const u = JSON.parse(localStorage.getItem('user') || '{}');
      return u.email || '';
    } catch (e) {
      return '';
    }
  });

  const [userAvatar, setUserAvatar] = useState(() => {
    try {
      const u = JSON.parse(localStorage.getItem('user') || '{}');
      return u.image || u.avatar || u.profile_photo_url || null;
    } catch (e) {
      return null;
    }
  });

  const [isDarkMode, setIsDarkMode] = useState(() => isDarkTheme(getInitialTheme()));
  const [layoutStyle, setLayoutStyle] = useState(getInitialSidebarStyle);
  const headerTheme = HEADER_THEMES[layoutStyle] || HEADER_THEMES.light;

  const notificationRef = useRef(null);
  const profileRef = useRef(null);
  const langRef = useRef(null);

  const formatTimeAgo = (dateString) => {
    if (!dateString) return '—';
    try {
      const now = new Date();
      const date = new Date(dateString);
      const diffSec = Math.floor((now - date) / 1000);
      if (Number.isNaN(date.getTime())) return '—';
      if (diffSec < 0) return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

      if (diffSec < 60) return 'Just now';
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return `${diffMin}m ago`;
      const diffHour = Math.floor(diffMin / 60);
      if (diffHour < 24) return `${diffHour}h ago`;
      const diffDays = Math.floor(diffHour / 24);
      if (diffDays === 1) return 'Yesterday';
      if (diffDays < 7) return `${diffDays}d ago`;
      return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    } catch {
      return dateString;
    }
  };

  const fetchHeaderNotifications = useCallback(async () => {
    try {
      const res = await notificationService.getNotifications({ limit: 6 });
      const data = res?.data || res || [];
      const notifs = dedupeNotifications(Array.isArray(data) ? data : (data.data || []));
      setNotifications(notifs);

      const unreadMeta = res?.meta?.unread_count ?? res?.data?.meta?.unread_count;
      if (unreadMeta !== undefined) {
        setUnreadCount(Number(unreadMeta) || 0);
      } else {
        const unreadRes = await notificationService.getUnreadCount();
        const unread = unreadRes?.unread_count ?? unreadRes?.data?.unread_count;
        setUnreadCount(unread !== undefined ? (Number(unread) || 0) : notifs.filter(n => !n.read).length);
      }
    } catch (e) {
      // Graceful silence on network error
    }
  }, []);

  useEffect(() => {
    fetchHeaderNotifications();

    const handleUpdate = () => fetchHeaderNotifications();
    window.addEventListener('notifications-updated', handleUpdate);

    // Subscribe to realtime hub notification and booking events
    const unsub1 = realtimeHub.subscribe('notification_received', handleUpdate);
    const unsub2 = realtimeHub.subscribe('booking_updated', handleUpdate);

    // Light background poll every 8s
    const interval = setInterval(() => {
      if (!document.hidden) fetchHeaderNotifications();
    }, 8000);

    return () => {
      window.removeEventListener('notifications-updated', handleUpdate);
      unsub1();
      unsub2();
      clearInterval(interval);
    };
  }, [fetchHeaderNotifications]);

  // Sync profile info if updated elsewhere
  useEffect(() => {
    const handleProfileUpdate = () => {
      try {
        const u = JSON.parse(localStorage.getItem('user') || '{}');
        setUserName(u.name || u.username || 'User');
        setUserEmail(u.email || '');
        setUserAvatar(u.image || u.avatar || u.profile_photo_url || null);
      } catch (e) {
        setUserName('User');
        setUserEmail('');
        setUserAvatar(null);
      }
    };

    window.addEventListener('profile-updated', handleProfileUpdate);
    window.addEventListener('user-profile-updated', handleProfileUpdate);
    return () => {
      window.removeEventListener('profile-updated', handleProfileUpdate);
      window.removeEventListener('user-profile-updated', handleProfileUpdate);
    };
  }, []);

  // Theme Sync
  useEffect(() => {
    const handleThemeChange = (e) => {
      if (e?.detail?.theme) {
        setIsDarkMode(isDarkTheme(e.detail.theme));
      } else {
        setIsDarkMode(document.documentElement.classList.contains('dark'));
      }
    };

    window.addEventListener(THEME_CHANGE_EVENT, handleThemeChange);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, handleThemeChange);
  }, []);

  useEffect(() => {
    const onStyleChange = (e) => {
      if (e?.detail?.sidebarStyle) {
        setLayoutStyle(e.detail.sidebarStyle);
      }
    };
    window.addEventListener(SIDEBAR_STYLE_CHANGE_EVENT, onStyleChange);
    return () => window.removeEventListener(SIDEBAR_STYLE_CHANGE_EVENT, onStyleChange);
  }, []);

  const handleToggleTheme = (event) => {
    const nextMode = !isDarkMode;
    applyThemeWithTransition(nextMode ? 'dark' : 'light', event);
  };

  useEffect(() => {
    function handleClickOutside(event) {
      if (notificationRef.current && !notificationRef.current.contains(event.target)) {
        setShowNotifications(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setShowProfileMenu(false);
      }
      if (langRef.current && !langRef.current.contains(event.target)) {
        setShowLangMenu(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSidebarToggle = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      if (toggleSidebar) toggleSidebar();
    } else {
      if (toggleExpand) toggleExpand();
    }
  };

  const handleMarkAllRead = async (e) => {
    e?.stopPropagation();
    try {
      await notificationService.markAllRead();
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      setUnreadCount(0);
      window.dispatchEvent(new CustomEvent('notifications-updated'));
    } catch (err) {
      console.error('Failed to mark all as read:', err);
    }
  };

  const handleNotificationClick = async (notif) => {
    setShowNotifications(false);
    if (!notif.read) {
      try {
        await notificationService.markAsRead(notif.id);
        setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, read: true } : n));
        setUnreadCount(prev => Math.max(0, prev - 1));
        window.dispatchEvent(new CustomEvent('notifications-updated'));
      } catch (err) {
        console.error(err);
      }
    }
    if (notif.link) {
      navigate(notif.link);
    }
  };

  const toggleNotifications = () => {
    setShowNotifications((prev) => !prev);
    setShowProfileMenu(false);
    setShowLangMenu(false);
  };

  const toggleProfileMenu = () => {
    setShowProfileMenu((prev) => !prev);
    setShowNotifications(false);
    setShowLangMenu(false);
  };

  const toggleLangMenu = () => {
    setShowLangMenu((prev) => !prev);
    setShowNotifications(false);
    setShowProfileMenu(false);
  };

  const handleSelectLang = (lang) => {
    setLanguage(lang);
    setShowLangMenu(false);
  };

  return (
    <header className={`h-16 sticky top-0 z-30 transition-colors duration-200 w-full flex items-center shrink-0 ${headerTheme.header}`}>
      <div className="px-3 sm:px-6 lg:px-8 w-full">
        <div className="flex items-center justify-between">
          {/* Left section - Unified Sidebar Toggle Button */}
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <button
              type="button"
              onClick={handleSidebarToggle}
              className={`h-9 w-9 rounded-md active:scale-95 transition-all duration-150 shrink-0 cursor-pointer flex items-center justify-center ${headerTheme.iconBtn} ${headerTheme.btnBorder}`}
              title={isSidebarOpen ? "Close Sidebar" : isExpanded ? "Collapse Sidebar" : "Expand Sidebar"}
              aria-label="Toggle Sidebar Navigation"
            >
              {/* Mobile Icon */}
              <span className="md:hidden">
                {isSidebarOpen ? <X size={20} /> : <Menu size={20} />}
              </span>

              {/* Desktop Icon */}
              <span className="hidden md:inline-flex">
                <Menu size={20} />
              </span>
            </button>
          </div>

          {/* Right section - Actions */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Dark / Light Mode Toggle */}
            <button
              type="button"
              onClick={handleToggleTheme}
              className={`h-9 w-9 rounded-md flex items-center justify-center active:scale-95 transition-all duration-150 cursor-pointer ${headerTheme.iconBtn} ${headerTheme.btnBorder}`}
              aria-label="Toggle dark mode"
              title={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
            >
              {isDarkMode ? (
                <Moon size={18} className={`${headerTheme.moonIcon} transition-transform duration-200`} />
              ) : (
                <Sun size={18} className={`${headerTheme.sunIcon} transition-transform duration-200`} />
              )}
            </button>

            {/* Language Switcher */}
            <div ref={langRef} className="relative">
              <button
                type="button"
                onClick={toggleLangMenu}
                className={`h-9 px-3 flex items-center justify-center gap-1.5 rounded-md active:scale-95 transition-all duration-150 cursor-pointer ${
                  showLangMenu ? headerTheme.activeBtn : headerTheme.iconBtn
                } ${headerTheme.btnBorder}`}
                aria-label={t('header.selectLanguage', 'Select Language')}
                title={`${t('header.selectLanguage', 'Select Language')} (${t('header.english', 'English')} / ${t('header.khmer', 'ភាសាខ្មែរ')})`}
              >
                <Globe size={17} className="shrink-0 transition-transform duration-200" />
                <span className="text-xs font-semibold uppercase tracking-wider">{currentLang}</span>
              </button>

              {showLangMenu && (
                <div className="absolute right-0 mt-2 w-44 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md rounded-md shadow-xl border border-gray-200 dark:border-zinc-800 py-1.5 z-50 animate-dropdown overflow-hidden">
                  <div className="px-3.5 py-1.5 text-[11px] font-semibold text-gray-400 dark:text-zinc-500 uppercase tracking-wider">
                    {t('header.selectLanguage', 'Select Language')}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectLang('EN')}
                    className={`w-full text-left px-3.5 py-2 text-sm flex items-center justify-between transition-colors duration-150 cursor-pointer ${
                      currentLang === 'EN'
                        ? 'bg-blue-50/80 dark:bg-zinc-800/80 text-[#003E83] dark:text-blue-400 font-medium'
                        : 'text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    <span>{t('header.english', 'English')}</span>
                    <span className="text-xs uppercase px-1.5 py-0.5 bg-gray-100 dark:bg-zinc-800 rounded-md font-mono text-gray-500 dark:text-zinc-400">EN</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectLang('KH')}
                    className={`w-full text-left px-3.5 py-2 text-sm flex items-center justify-between transition-colors duration-150 cursor-pointer ${
                      currentLang === 'KH'
                        ? 'bg-blue-50/80 dark:bg-zinc-800/80 text-[#003E83] dark:text-blue-400 font-medium'
                        : 'text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    <span className="font-medium">{t('header.khmer', 'ភាសាខ្មែរ')}</span>
                    <span className="text-xs uppercase px-1.5 py-0.5 bg-gray-100 dark:bg-zinc-800 rounded-md font-mono text-gray-500 dark:text-zinc-400">KH</span>
                  </button>
                </div>
              )}
            </div>

            {/* Notifications */}
            <div ref={notificationRef} className="relative">
              <button
                type="button"
                onClick={toggleNotifications}
                className={`relative h-9 w-9 rounded-md flex items-center justify-center active:scale-95 transition-all duration-150 cursor-pointer ${
                  showNotifications ? headerTheme.activeBtn : headerTheme.iconBtn
                } ${headerTheme.btnBorder}`}
                aria-label="Notifications"
                title="Notifications"
              >
                <Bell size={18} className="transition-transform duration-200" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 flex items-center justify-center min-w-[16px] h-4 px-1 text-[10px] font-bold text-white bg-red-600 rounded-md shadow-xs">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-72 sm:w-96 max-w-[calc(100vw-2rem)] bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md rounded-md shadow-xl border border-gray-200 dark:border-zinc-800 overflow-hidden z-50 animate-dropdown">
                  <div className="p-3.5 border-b border-gray-200 dark:border-zinc-800 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-sm text-gray-800 dark:text-zinc-100">{t('header.notifications', 'Notifications')}</h3>
                      {unreadCount > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-blue-100 text-[#003E83] dark:bg-blue-950/60 dark:text-blue-400 rounded-md">
                          {unreadCount} {t('header.unread', 'unread')}
                        </span>
                      )}
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs text-[#003E83] dark:text-blue-400 hover:underline font-medium cursor-pointer"
                      >
                        {t('header.markAllRead', 'Mark all read')}
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-gray-100 dark:divide-zinc-800">
                    {loadingNotifs ? (
                      <div className="p-6 text-center text-gray-400 flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                        <span className="text-xs">{t('common.loading', 'Loading notifications...')}</span>
                      </div>
                    ) : notifications.length === 0 ? (
                      <div className="p-6 text-center text-gray-400 dark:text-zinc-500 text-xs">
                        {t('header.noNotifications', 'No notifications found.')}
                      </div>
                    ) : (
                      notifications.map(n => (
                        <div
                          key={n.id}
                          onClick={() => handleNotificationClick(n)}
                          className={`p-3 text-xs flex items-start gap-2.5 transition-colors duration-150 cursor-pointer hover:bg-gray-50 dark:hover:bg-zinc-800/60 ${
                            !n.read ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                          }`}
                        >
                          <div className={`w-2 h-2 mt-1 rounded-md shrink-0 ${!n.read ? 'bg-blue-600' : 'bg-transparent'}`} />
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-gray-800 dark:text-zinc-200 truncate">{n.title || n.subject || 'System Notification'}</p>
                            <p className="text-gray-500 dark:text-zinc-400 truncate mt-0.5">{n.message || n.body}</p>
                            <p className="text-[10px] text-gray-400 dark:text-zinc-500 mt-1">{formatTimeAgo(n.created_at)}</p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="p-2.5 border-t border-gray-200 dark:border-zinc-800 text-center bg-gray-50/50 dark:bg-zinc-900/50">
                    <Link
                      to="/notifications"
                      onClick={() => setShowNotifications(false)}
                      className="text-xs text-[#003E83] dark:text-blue-400 hover:underline font-medium"
                    >
                      {t('header.viewAllNotifications', 'View all in Notifications Center →')}
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Profile */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={toggleProfileMenu}
                className={`h-9 w-9 rounded-md border flex items-center justify-center font-bold text-xs overflow-hidden active:scale-95 transition-all duration-150 cursor-pointer ${headerTheme.avatarBox} ${
                  showProfileMenu ? headerTheme.avatarActiveBorder : headerTheme.avatarIdleBorder
                }`}
                aria-label={t('header.myProfile', 'My Profile')}
                title={t('header.myProfile', 'My Profile')}
              >
                {userAvatar ? (
                  <img
                    src={userAvatar}
                    alt={userName}
                    className="w-full h-full object-cover"
                    onError={() => setUserAvatar(null)}
                  />
                ) : (
                  userName ? userName.charAt(0).toUpperCase() : <User size={16} />
                )}
              </button>

              {showProfileMenu && (
                <div className="absolute right-0 mt-2 w-56 max-w-[calc(100vw-2rem)] bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md rounded-md shadow-xl border border-gray-200 dark:border-zinc-800 overflow-hidden z-50 animate-dropdown">
                  <div className="px-3.5 py-3 border-b border-gray-200 dark:border-zinc-800 flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-md bg-blue-100 dark:bg-zinc-800 text-blue-700 dark:text-blue-400 border border-gray-200 dark:border-zinc-700 flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden">
                      {userAvatar ? (
                        <img
                          src={userAvatar}
                          alt={userName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        userName ? userName.charAt(0).toUpperCase() : <User size={16} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-gray-900 dark:text-zinc-100 truncate">{userName}</p>
                      <p className="text-[11px] text-gray-500 dark:text-zinc-400 truncate">{userEmail}</p>
                    </div>
                  </div>

                  <div className="p-1.5">
                    <Link to="/profile" onClick={() => setShowProfileMenu(false)} className="border-0 flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-gray-700 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-md transition-colors duration-150">
                      <User size={16} className="text-gray-400" />
                      {t('header.myProfile', 'My Profile')}
                    </Link>
                    {(() => {
                      const role = JSON.parse(localStorage.getItem('user') || '{}')?.role;
                      if (['super_admin', 'admin', 'Super Admin', 'Admin', 'administrator', 'superadmin'].includes(String(role).toLowerCase().trim().replace(/ /g, '_')) || ['Super Admin', 'Admin'].includes(role)) {
                        return (
                          <Link to="/settings" onClick={() => setShowProfileMenu(false)} className="border-0 flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-gray-700 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-md transition-colors duration-150">
                            <Settings size={16} className="text-gray-400" />
                            {t('header.settings', 'Settings')}
                          </Link>
                        );
                      }
                      return null;
                    })()}

                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        setShowLogoutAlert(true);
                      }}
                      className="border-0 flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md transition-colors duration-150 w-full text-left cursor-pointer"
                    >
                      <LogOut size={16} className="text-red-500 dark:text-red-400" />
                      {t('header.logout', 'Log Out')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Logout Confirmation Modal */}
      <LogoutAlert
        isOpen={showLogoutAlert}
        onClose={() => setShowLogoutAlert(false)}
      />
    </header>
  );
}

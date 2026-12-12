import { useState, useRef, useEffect, useMemo, useCallback, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, Link } from 'react-router-dom';
import tourism_app_icon from "../../assets/images/tourism_app_icon.png";
import {
  LayoutGrid, MapPinned, Tags, Images, CalendarDays,
  Star, Heart, Trash2, Settings, LogOut,
  Users, User, X, FileText, FileDown, ShieldCheck, Bell, Globe, Building2,
  CalendarCheck, Sparkles, UserCheck, ChevronDown, Compass, Activity,
  CreditCard, DollarSign, ArrowUpRight, RotateCcw, Percent, LifeBuoy, Megaphone
} from "lucide-react";
import LogoutAlert from './LogoutAlert';
import { normalizeRole } from '../../services/authService';
import { hasUserPermission, canUserAccessAdminPortal } from '../../utils/permissions';
import { useLanguage } from '../../i18n';
import {
  SIDEBAR_STYLE_CHANGE_EVENT,
  getInitialSidebarStyle,
  BRANDING_CHANGE_EVENT,
  getInitialBranding
} from '../../utils/Theme';

/* -------------------------------------------------------------------------- */
/*  Navigation config                                                         */
/*  requires: 'privileged' | 'super_admin' | 'full_admin' (admin roles,      */
/*            checked in addition to permission)                            */
/*  match:    extra pathnames that should mark the item as active             */
/*  exclude:  pathnames under `match` that belong to another item              */
/* -------------------------------------------------------------------------- */

const NAV_SECTIONS = [
  {
    title: 'Management',
    titleKey: 'sidebar.management',
    items: [
      { name: 'Dashboard', key: 'sidebar.dashboard', icon: LayoutGrid, path: '/dashboard', permission: 'dashboard' },
      {
        name: 'Tours & Bookings',
        key: 'sidebar.toursBookings',
        icon: Compass,
        children: [
          { name: 'Businesses', key: 'sidebar.businesses', icon: Building2, path: '/businesses', match: ['/businesses', '/business'], permission: 'businesses' },
          { name: 'Bookings', key: 'sidebar.bookings', icon: CalendarCheck, path: '/bookings', permission: 'bookings' },
          { name: 'Tour Packages', key: 'sidebar.tourPackages', icon: Sparkles, path: '/tours', permission: 'tours' },
          { name: 'Tour Guides', key: 'sidebar.tourGuides', icon: UserCheck, path: '/guides', permission: 'guides' },
        ],
      },
      {
        name: 'Finance & Payments',
        key: 'sidebar.financePayments',
        icon: DollarSign,
        permission: 'finance',
        children: [
          { name: 'Payments Ledger', key: 'sidebar.payments', icon: CreditCard, path: '/payments', permission: 'finance' },
          { name: 'Merchant Payouts', key: 'sidebar.payouts', icon: ArrowUpRight, path: '/payouts', permission: 'finance' },
          { name: 'Refund Claims', key: 'sidebar.refunds', icon: RotateCcw, path: '/refunds', permission: 'finance' },
          { name: 'Commission Rates', key: 'sidebar.commissions', icon: Percent, path: '/commissions', permission: 'finance' },
        ],
      },
      {
        name: 'Destinations',
        key: 'sidebar.destinations',
        icon: MapPinned,
        children: [
          { name: 'Categories', key: 'sidebar.categories', icon: Tags, path: '/categories', permission: 'categories' },
          { name: 'Places', key: 'sidebar.places', icon: MapPinned, path: '/places', match: ['/places', '/place'], permission: 'places' },
          { name: 'Provinces', key: 'sidebar.provinces', icon: Globe, path: '/provinces', permission: 'provinces' },
          { name: 'Galleries', key: 'sidebar.galleries', icon: Images, path: '/galleries', permission: 'galleries' },
          { name: 'Events', key: 'sidebar.events', icon: CalendarDays, path: '/events', permission: 'events' },
        ],
      },
    ],
  },
  {
    title: 'Engagement',
    titleKey: 'sidebar.engagement',
    items: [
      { name: 'Ratings & Reviews', key: 'sidebar.ratingsReviews', icon: Star, path: '/ratings', match: ['/ratings', '/reviews'], permission: 'ratings' },
      { name: 'Favorites', key: 'sidebar.favorites', icon: Heart, path: '/favorites', permission: 'favorites' },
      { name: 'Notifications', key: 'sidebar.notifications', icon: Bell, path: '/notifications', permission: 'notifications' },
      { name: 'Announcements', key: 'sidebar.announcements', icon: Megaphone, path: '/announcements', permission: 'notifications', requires: 'full_admin' },
      { name: 'Help Center & Support', key: 'sidebar.helpSupport', icon: LifeBuoy, path: '/support', permission: 'support' },
    ],
  },
  {
    title: 'Preferences',
    titleKey: 'sidebar.preferences',
    items: [
      {
        name: 'Administration',
        key: 'sidebar.administration',
        icon: ShieldCheck,
        children: [
          { name: 'Users', key: 'sidebar.users', icon: Users, path: '/users', match: ['/users', '/user'], permission: 'users' },
          { name: 'Users Tracking', key: 'sidebar.userTracking', icon: Activity, path: '/tracking-users', permission: 'tracking' },
          { name: 'Security Alerts', key: 'sidebar.securityAlerts', icon: ShieldCheck, path: '/security', permission: 'security' },
          { name: 'Deletion Requests', key: 'sidebar.deletionRequests', icon: Trash2, path: '/deletion-requests', permission: 'deletion_requests' },
        ],
      },
      {
        name: 'Reports & Analytics',
        key: 'sidebar.reportsAnalytics',
        icon: FileText,
        permission: ['reports', 'tracking'],
        children: [
          { name: 'Reports', key: 'sidebar.reports', icon: FileText, path: '/reports', match: ['/reports'], exclude: ['/reports/exports'], permission: 'reports' },
          { name: 'Export Center', key: 'sidebar.exportCenter', icon: FileDown, path: '/reports/exports', permission: ['reports', 'tracking'] },
        ],
      },
      { name: 'Profile', key: 'sidebar.profile', icon: User, path: '/profile' },
      { name: 'Settings', key: 'sidebar.settings', icon: Settings, path: '/settings' },
      { name: 'Logout', key: 'sidebar.logout', icon: LogOut, action: 'logout' },
    ],
  },
];

const canAccess = (item, user) => {
  if (item.requires === 'full_admin' && !['super_admin', 'admin'].includes(normalizeRole(user?.role))) return false;
  if (item.permission) return hasUserPermission(user, item.permission);
  if (item.requires === 'super_admin') return normalizeRole(user?.role) === 'super_admin';
  if (item.requires === 'privileged') return canUserAccessAdminPortal(user);
  return true;
};

// Removes items the role/permissions can't see, and drops groups that end up empty.
const filterNav = (items, user) =>
  items
    .filter((item) => canAccess(item, user))
    .map((item) => (item.children ? { ...item, children: filterNav(item.children, user) } : item))
    .filter((item) => !item.children || item.children.length > 0);

const isItemActive = (item, pathname) => {
  if (!item.path) return false;
  const under = (p) => pathname === p || pathname.startsWith(`${p}/`);
  if (item.exclude?.some(under)) return false;
  const patterns = item.match ?? [item.path];
  return patterns.some(under);
};

const getDisplayRole = (normRole) => {
  switch (normRole) {
    case 'super_admin': return 'Super Admin';
    case 'admin': return 'Admin';
    case 'guide_editor':
    case 'tourism_content_editor': return 'Tourism Content Editor';
    case 'business_owner': return 'Business Owner';
    default: return 'User';
  }
};

/* -------------------------------------------------------------------------- */
/*  Hooks                                                                     */
/* -------------------------------------------------------------------------- */

const readStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem('user') || '{}');
  } catch {
    return {};
  }
};

function useStoredUser() {
  const [user, setUser] = useState(readStoredUser);

  useEffect(() => {
    const sync = () => setUser(readStoredUser());
    // 'storage' fires for other tabs; the custom event covers same-tab updates.
    window.addEventListener('storage', sync);
    window.addEventListener('user-profile-updated', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('user-profile-updated', sync);
    };
  }, []);

  return user;
}

function useMediaQuery(query) {
  return useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === 'undefined') return () => {};
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onStoreChange);
      return () => mql.removeEventListener('change', onStoreChange);
    },
    () => (typeof window !== 'undefined' ? window.matchMedia(query).matches : false),
    () => false
  );
}

/* -------------------------------------------------------------------------- */
/*  Flyout: tooltip / submenu rendered in a portal so overflow can't clip it  */
/*  NOTE: it renders into document.body, so your `dark` class must be on      */
/*  <html> (or <body>) for dark: styles to apply inside the portal.           */
/* -------------------------------------------------------------------------- */

const PORTAL_ATTR = 'data-sidebar-portal';

function Flyout({ enabled, interactive = false, panel, className = '', children }) {
  const ref = useRef(null);
  const timer = useRef(null);
  const [rect, setRect] = useState(null);
  const { pathname } = useLocation();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const active = enabled && isDesktop;

  const [prevPath, setPrevPath] = useState(pathname);
  if (prevPath !== pathname) {
    setPrevPath(pathname);
    if (rect) setRect(null);
  }

  const open = () => {
    if (!active) return;
    clearTimeout(timer.current);
    const r = ref.current?.getBoundingClientRect();
    if (r) setRect(r);
  };
  const close = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setRect(null), 180);
  };

  useEffect(() => () => clearTimeout(timer.current), []);

  // Keep position correct if the sidebar scrolls while a flyout is open.
  useEffect(() => {
    if (!rect) return;
    const hide = () => setRect(null);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [rect]);

  const style = rect
    ? interactive
      ? {
        position: 'fixed',
        top: rect.top,
        left: rect.right,
        paddingLeft: 12, // invisible bridge so the pointer can travel to the panel
        maxHeight: `calc(100vh - ${rect.top}px - 8px)`,
      }
      : {
        position: 'fixed',
        top: rect.top + rect.height / 2,
        left: rect.right + 12,
        transform: 'translateY(-50%)',
      }
    : undefined;

  return (
    <div
      ref={ref}
      className={className}
      onMouseEnter={open}
      onMouseLeave={close}
      onFocus={open}
      onBlur={close}
    >
      {children}
      {active && rect &&
        createPortal(
          <div
            {...{ [PORTAL_ATTR]: '' }}
            style={style}
            onMouseEnter={open}
            onMouseLeave={close}
            className={`z-50 ${interactive ? 'overflow-y-auto' : 'pointer-events-none'}`}
          >
            {panel}
          </div>,
          document.body
        )}
    </div>
  );
}

const TooltipBubble = ({ children }) => (
  <div className="px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shadow-md bg-gray-900 dark:bg-zinc-950 border border-gray-800 dark:border-zinc-800 text-white">
    {children}
  </div>
);

/* -------------------------------------------------------------------------- */
/*  Small presentational pieces                                               */
/* -------------------------------------------------------------------------- */

const SIDEBAR_THEMES = {
  light: {
    aside: 'bg-white dark:bg-zinc-900 border-r border-gray-200 dark:border-zinc-800 text-gray-700 dark:text-zinc-300',
    header: 'border-b border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900',
    logoBox: 'bg-blue-50 dark:bg-zinc-800 border border-blue-100 dark:border-zinc-700',
    brandTitle: 'text-gray-900 dark:text-white',
    brandSubtitle: 'text-gray-500 dark:text-zinc-400',
    closeBtn: 'text-gray-500 dark:text-zinc-400 hover:bg-gray-100 dark:hover:bg-zinc-800 hover:text-gray-900 dark:hover:text-white',
    sectionTitle: 'text-gray-400 dark:text-zinc-500',
    leafActive: 'bg-blue-50 dark:bg-blue-600/15 text-[#003E83] dark:text-blue-400 font-semibold shadow-xs',
    leafIdle: 'text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-zinc-800/70',
    groupActive: 'bg-blue-50/70 dark:bg-blue-600/15 text-[#003E83] dark:text-blue-400 font-semibold',
    groupIdle: 'text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-zinc-800/70',
    chevronActive: 'text-blue-600 dark:text-blue-400',
    chevronIdle: 'text-gray-400 dark:text-zinc-500',
    subBorder: 'border-gray-200 dark:border-zinc-800',
    subActive: 'bg-blue-50 dark:bg-blue-600/15 text-[#003E83] dark:text-blue-400 font-semibold',
    subIdle: 'text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100/70 dark:hover:bg-zinc-800/60',
    subIconActive: 'text-[#003E83] dark:text-blue-400',
    subIconIdle: 'text-gray-400 dark:text-zinc-500',
    logout: 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-300',
    footer: 'border-t border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900',
    profileHover: 'hover:bg-gray-100 dark:hover:bg-zinc-800/60',
    avatarBox: 'bg-blue-50 dark:bg-zinc-800 text-[#003E83] dark:text-blue-400 border border-blue-100 dark:border-zinc-700',
    profileName: 'text-gray-900 dark:text-zinc-100',
    profileRole: 'text-gray-500 dark:text-zinc-400',
  },
  brand: {
    aside: 'bg-[#003E83] border-r border-[#002e62] text-blue-100',
    header: 'border-b border-white/10 bg-[#003570]',
    logoBox: 'bg-white/10 border border-white/20',
    brandTitle: 'text-white',
    brandSubtitle: 'text-blue-200',
    closeBtn: 'text-blue-200 hover:bg-white/10 hover:text-white',
    sectionTitle: 'text-blue-200/70',
    leafActive: 'bg-white text-[#003E83] font-semibold shadow-xs',
    leafIdle: 'text-blue-100/90 hover:text-white hover:bg-white/10',
    groupActive: 'bg-white/15 text-white font-semibold',
    groupIdle: 'text-blue-100/90 hover:text-white hover:bg-white/10',
    chevronActive: 'text-white',
    chevronIdle: 'text-blue-200/70',
    subBorder: 'border-white/15',
    subActive: 'bg-white text-[#003E83] font-semibold',
    subIdle: 'text-blue-100/85 hover:text-white hover:bg-white/10',
    subIconActive: 'text-[#003E83]',
    subIconIdle: 'text-blue-200/80',
    logout: 'text-rose-200 hover:bg-red-500/20 hover:text-white',
    footer: 'border-t border-white/10 bg-[#003570]',
    profileHover: 'hover:bg-white/10',
    avatarBox: 'bg-white/15 text-white border border-white/20',
    profileName: 'text-white',
    profileRole: 'text-blue-200',
  },
  modern: {
    aside: 'bg-slate-900 dark:bg-zinc-950 border-r border-slate-800 dark:border-zinc-800 text-zinc-300',
    header: 'border-b border-slate-800 dark:border-zinc-800 bg-slate-900 dark:bg-zinc-950',
    logoBox: 'bg-zinc-800 border border-zinc-700',
    brandTitle: 'text-white',
    brandSubtitle: 'text-zinc-400',
    closeBtn: 'text-zinc-400 hover:bg-zinc-800 hover:text-white',
    sectionTitle: 'text-zinc-500',
    leafActive: 'bg-blue-600/20 text-blue-400 font-semibold shadow-xs',
    leafIdle: 'text-zinc-300 hover:text-white hover:bg-zinc-800/70',
    groupActive: 'bg-blue-600/15 text-blue-400 font-semibold',
    groupIdle: 'text-zinc-300 hover:text-white hover:bg-zinc-800/70',
    chevronActive: 'text-blue-400',
    chevronIdle: 'text-zinc-500',
    subBorder: 'border-zinc-800',
    subActive: 'bg-blue-600/20 text-blue-400 font-semibold',
    subIdle: 'text-zinc-400 hover:text-white hover:bg-zinc-800/60',
    subIconActive: 'text-blue-400',
    subIconIdle: 'text-zinc-500',
    logout: 'text-red-400 hover:bg-red-950/50 hover:text-red-300',
    footer: 'border-t border-slate-800 dark:border-zinc-800 bg-slate-900 dark:bg-zinc-950',
    profileHover: 'hover:bg-zinc-800/70',
    avatarBox: 'bg-zinc-800 text-blue-400 border border-zinc-700',
    profileName: 'text-zinc-100',
    profileRole: 'text-zinc-400',
  },
};

const labelClass = (isExpanded, maxW = 'max-w-[160px]') =>
  `text-sm whitespace-nowrap transition-all duration-200 ${isExpanded
    ? `ml-3 opacity-100 ${maxW}`
    : 'opacity-100 md:opacity-0 md:max-w-0 md:overflow-hidden md:ml-0'
  }`;

function SubLink({ child, active, theme = SIDEBAR_THEMES.light }) {
  const { t } = useLanguage();
  const ChildIcon = child.icon;
  const label = child.key ? t(child.key, child.name) : child.name;

  return (
    <Link
      to={child.path}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md border-0 text-xs transition-colors duration-150 ${active
        ? theme.subActive
        : theme.subIdle
        }`}
    >
      {ChildIcon ? (
        <ChildIcon
          size={14}
          aria-hidden="true"
          className={`shrink-0 ${active ? theme.subIconActive : theme.subIconIdle}`}
        />
      ) : (
        <span
          aria-hidden="true"
          className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors ${active ? 'bg-current' : 'bg-current opacity-40'
            }`}
        />
      )}
      <span className="truncate">{label}</span>
    </Link>
  );
}

function NavLeaf({ item, active, isExpanded, theme }) {
  const { t } = useLanguage();
  const Icon = item.icon;
  const label = item.key ? t(item.key, item.name) : item.name;

  const content = (
    <Link
      to={item.path || '#'}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center px-3 py-1.5 rounded-md cursor-pointer transition-colors duration-150 ${active
        ? theme.leafActive
        : theme.leafIdle
        }`}
    >
      <div className="flex items-center w-full min-w-0">
        <div className="flex items-center justify-center w-5 h-5 shrink-0">
          <Icon size={18} aria-hidden="true" />
        </div>
        <span className={labelClass(isExpanded)}>{label}</span>
      </div>
    </Link>
  );

  if (isExpanded) {
    return <div className="my-0.5">{content}</div>;
  }

  return (
    <Flyout
      enabled={!isExpanded}
      className="my-0.5"
      panel={<TooltipBubble>{label}</TooltipBubble>}
    >
      {content}
    </Flyout>
  );
}

function LogoutButton({ item, isExpanded, onClick, theme }) {
  const { t } = useLanguage();
  const Icon = item.icon;
  const label = item.key ? t(item.key, item.name) : item.name;

  const content = (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`flex items-center w-full px-3 py-1.5 rounded-md cursor-pointer transition-colors duration-150 ${theme.logout}`}
    >
      <div className="flex items-center w-full min-w-0">
        <div className="flex items-center justify-center w-5 h-5 shrink-0">
          <Icon size={18} aria-hidden="true" />
        </div>
        <span className={`${labelClass(isExpanded)} font-medium`}>{label}</span>
      </div>
    </button>
  );

  if (isExpanded) {
    return <div className="my-0.5">{content}</div>;
  }

  return (
    <Flyout
      enabled={!isExpanded}
      className="my-0.5"
      panel={<TooltipBubble>{label}</TooltipBubble>}
    >
      {content}
    </Flyout>
  );
}

function NavGroup({ item, pathname, isExpanded, isMenuOpen, onToggle, onExpandAndOpen, theme }) {
  const { t } = useLanguage();
  const Icon = item.icon;
  const label = item.key ? t(item.key, item.name) : item.name;
  const isChildActive = item.children.some((c) => isItemActive(c, pathname));

  const content = (
    <>
      <button
        type="button"
        onClick={() => (isExpanded ? onToggle(item.name) : onExpandAndOpen(item.name))}
        aria-label={label}
        aria-expanded={isExpanded ? isMenuOpen : undefined}
        aria-haspopup={isExpanded ? undefined : 'menu'}
        className={`flex items-center justify-between w-full px-3 py-1.5 rounded-md cursor-pointer transition-colors duration-150 ${isChildActive
          ? theme.groupActive
          : theme.groupIdle
          }`}
      >
        <div className="flex items-center min-w-0">
          <div className="flex items-center justify-center w-5 h-5 shrink-0">
            <Icon size={18} aria-hidden="true" />
          </div>
          <span className={`${labelClass(isExpanded, 'max-w-[130px]')} ${isExpanded ? 'truncate' : ''}`}>
            {label}
          </span>
        </div>

        <div
          className={`transition-all duration-200 ${isExpanded ? 'opacity-100' : 'opacity-100 md:opacity-0 md:w-0 md:overflow-hidden'
            }`}
        >
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`transition-transform duration-200 shrink-0 ${isMenuOpen ? `rotate-180 ${theme.chevronActive}` : theme.chevronIdle
              }`}
          />
        </div>
      </button>

      {/* Accordion (expanded mode). `invisible` removes closed links from the tab order. */}
      {isExpanded && (
        <div
          className={`grid transition-all duration-200 ease-in-out ${isMenuOpen
            ? 'grid-rows-[1fr] opacity-100 my-0.5 visible'
            : 'grid-rows-[0fr] opacity-0 pointer-events-none invisible'
            }`}
        >
          <div className={`overflow-hidden pl-3 ml-4.5 border-l flex flex-col space-y-0.5 ${theme.subBorder}`}>
            {item.children.map((child) => (
              <SubLink key={child.name} child={child} active={isItemActive(child, pathname)} theme={theme} />
            ))}
          </div>
        </div>
      )}
    </>
  );

  if (isExpanded) {
    return <div className="flex flex-col my-0.5">{content}</div>;
  }

  return (
    <Flyout
      enabled={!isExpanded}
      interactive
      className="flex flex-col my-0.5"
      panel={
        <div className="w-48 py-2 px-1.5 rounded-lg shadow-xl bg-white dark:bg-zinc-950 border border-gray-200 dark:border-zinc-800 text-gray-800 dark:text-zinc-200">
          <div className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-zinc-500 border-b border-gray-100 dark:border-zinc-800/80 mb-1">
            {label}
          </div>
          <div className="flex flex-col space-y-0.5">
            {item.children.map((child) => (
              <SubLink key={child.name} child={child} active={isItemActive(child, pathname)} theme={SIDEBAR_THEMES.light} />
            ))}
          </div>
        </div>
      }
    >
      {content}
    </Flyout>
  );
}

/* -------------------------------------------------------------------------- */
/*  Sidebar                                                                   */
/* -------------------------------------------------------------------------- */

export default function Sidebar({ isOpen, setIsOpen, isExpanded, setIsExpanded }) {
  const { t } = useLanguage();
  const [showLogoutAlert, setShowLogoutAlert] = useState(false);
  const [openMenus, setOpenMenus] = useState({});
  const [sidebarStyle, setSidebarStyle] = useState(getInitialSidebarStyle);
  const [branding, setBranding] = useState(getInitialBranding);
  const sidebarRef = useRef(null);
  const { pathname } = useLocation();
  const user = useStoredUser();
  const theme = SIDEBAR_THEMES[sidebarStyle] || SIDEBAR_THEMES.light;

  useEffect(() => {
    const onStyleChange = (e) => {
      if (e?.detail?.sidebarStyle) {
        setSidebarStyle(e.detail.sidebarStyle);
      }
    };
    const onBrandingChange = (e) => {
      if (e?.detail) {
        setBranding({
          appName: e.detail.appName || '',
          logoUrl: e.detail.logoUrl || '',
          faviconUrl: e.detail.faviconUrl || '',
        });
      }
    };
    window.addEventListener(SIDEBAR_STYLE_CHANGE_EVENT, onStyleChange);
    window.addEventListener(BRANDING_CHANGE_EVENT, onBrandingChange);
    return () => {
      window.removeEventListener(SIDEBAR_STYLE_CHANGE_EVENT, onStyleChange);
      window.removeEventListener(BRANDING_CHANGE_EVENT, onBrandingChange);
    };
  }, []);

  // Least-privilege default: a missing role never shows admin-only items.
  const rawRole = user?.role || 'guest';
  const normRole = normalizeRole(rawRole);
  const displayRole = getDisplayRole(normRole);

  const sections = useMemo(
    () =>
      NAV_SECTIONS.map((s) => ({ ...s, items: filterNav(s.items, user) }))
        .filter((s) => s.items.length > 0),
    [user]
  );

  // Close on outside pointer-down (ignores the portal flyouts).
  useEffect(() => {
    if (!isOpen) return;
    const handler = (event) => {
      if (event.target.closest?.(`[${PORTAL_ATTR}]`)) return;
      if (sidebarRef.current && !sidebarRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('pointerdown', handler);
    return () => document.removeEventListener('pointerdown', handler);
  }, [isOpen, setIsOpen]);

  // Close the mobile drawer on navigation.
  useEffect(() => {
    setIsOpen(false);
  }, [pathname, setIsOpen]);

  // Keep the parent group open when a child route is active.
  useEffect(() => {
    sections.forEach((section) =>
      section.items.forEach((item) => {
        if (item.children?.some((c) => isItemActive(c, pathname))) {
          setOpenMenus((prev) => (prev[item.name] ? prev : { ...prev, [item.name]: true }));
        }
      })
    );
  }, [pathname, sections]);

  const toggleMenu = useCallback((name) => {
    setOpenMenus((prev) => ({ ...prev, [name]: !prev[name] }));
  }, []);

  const expandAndOpen = useCallback(
    (name) => {
      setIsExpanded?.(true);
      setOpenMenus((prev) => ({ ...prev, [name]: true }));
    },
    [setIsExpanded]
  );

  const userName = user?.name || 'Administrator';
  const userAvatar = user?.avatar || null;

  const renderItem = (item) => {
    if (item.action === 'logout') {
      return (
        <LogoutButton
          key={item.name}
          item={item}
          isExpanded={isExpanded}
          onClick={() => setShowLogoutAlert(true)}
          theme={theme}
        />
      );
    }
    if (item.children) {
      return (
        <NavGroup
          key={item.name}
          item={item}
          pathname={pathname}
          isExpanded={isExpanded}
          isMenuOpen={!!openMenus[item.name]}
          onToggle={toggleMenu}
          onExpandAndOpen={expandAndOpen}
          theme={theme}
        />
      );
    }
    return (
      <NavLeaf
        key={item.name}
        item={item}
        active={isItemActive(item, pathname)}
        isExpanded={isExpanded}
        theme={theme}
      />
    );
  };

  return (
    <>
      <div
        className={`fixed inset-0 bg-black/40 z-40 md:hidden transition-opacity duration-200 ${isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        onClick={() => setIsOpen(false)}
        aria-hidden="true"
      />

      <aside
        ref={sidebarRef}
        className={`fixed md:static inset-y-0 left-0 z-40 transition-all duration-200 flex flex-col ${theme.aside} ${isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
          } ${isExpanded ? 'w-56' : 'w-56 md:w-18'}`}
      >
        {/* Brand Header */}
        <div className={`h-16 flex items-center justify-between px-3.5 overflow-hidden shrink-0 transition-colors ${theme.header}`}>
          <div className="flex items-center gap-2.5 w-full min-w-0">
            <div className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 overflow-hidden transition-colors ${theme.logoBox}`}>
              <img
                src={branding.logoUrl || tourism_app_icon}
                alt={branding.appName || 'AngkorVerses'}
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src = tourism_app_icon;
                }}
                className="w-7 h-7 object-contain"
              />
            </div>
            <div
              className={`flex flex-col whitespace-nowrap transition-all duration-200 ${isExpanded ? 'opacity-100 max-w-[160px]' : 'opacity-100 md:opacity-0 md:max-w-0 md:overflow-hidden'
                }`}
            >
              <span className={`font-bold text-sm leading-tight truncate ${theme.brandTitle}`}>{branding.appName || t('common.appName', 'AngkorVerses')}</span>
              <span className={`text-[10px] font-normal ${theme.brandSubtitle}`}>{t('common.adminPortal', 'Admin Portal')}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className={`md:hidden p-1 rounded-md transition-colors shrink-0 ${theme.closeBtn}`}
            aria-label="Close navigation"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Navigation */}
        <nav
          aria-label="Main navigation"
          className="flex-1 overflow-y-auto overflow-x-hidden py-3 px-2 flex flex-col gap-4"
        >
          {sections.map((section) => (
            <div key={section.title}>
              <h3
                className={`px-3 text-[10px] font-semibold uppercase tracking-wider transition-colors ${theme.sectionTitle} ${isExpanded ? 'opacity-100 mb-1' : 'opacity-100 md:opacity-0 md:h-0 md:overflow-hidden'
                  }`}
              >
                {section.titleKey ? t(section.titleKey, section.title) : section.title}
              </h3>
              <div className="flex flex-col">{section.items.map(renderItem)}</div>
            </div>
          ))}
        </nav>

        {/* Profile Card */}
        <div className={`h-14 px-2.5 shrink-0 flex items-center transition-colors ${theme.footer}`}>
          {isExpanded ? (
            <Link
              to="/profile"
              aria-label="User Profile"
              className={`w-full flex items-center gap-2 p-1.5 rounded-md transition-colors overflow-hidden ${theme.profileHover}`}
            >
              <div className={`w-7 h-7 rounded-md flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden ${theme.avatarBox}`}>
                {userAvatar ? (
                  <img src={userAvatar} alt="" className="w-full h-full object-cover" />
                ) : (
                  userName.charAt(0).toUpperCase()
                )}
              </div>
              <div className="flex flex-col min-w-0 transition-all duration-200 opacity-100 max-w-[140px]">
                <span className={`text-xs font-medium truncate ${theme.profileName}`}>{userName}</span>
                <span className={`text-[10px] truncate ${theme.profileRole}`}>{displayRole}</span>
              </div>
            </Link>
          ) : (
            <Flyout
              enabled={!isExpanded}
              className="w-full"
              panel={
                <TooltipBubble>
                  {userName} ({displayRole})
                </TooltipBubble>
              }
            >
              <Link
                to="/profile"
                aria-label="User Profile"
                className={`w-full flex items-center gap-2 p-1.5 rounded-md transition-colors overflow-hidden ${theme.profileHover}`}
              >
                <div className={`w-7 h-7 rounded-md flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden ${theme.avatarBox}`}>
                  {userAvatar ? (
                    <img src={userAvatar} alt="" className="w-full h-full object-cover" />
                  ) : (
                    userName.charAt(0).toUpperCase()
                  )}
                </div>
              </Link>
            </Flyout>
          )}
        </div>
      </aside>

      <LogoutAlert
        isOpen={showLogoutAlert}
        onClose={() => setShowLogoutAlert(false)}
      />
    </>
  );
}

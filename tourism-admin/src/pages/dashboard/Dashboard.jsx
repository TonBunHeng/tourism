import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarCheck, Sparkles, MapPinned,
  UserCheck, Building2, ShieldCheck, ArrowRight,
  Tags, Globe, Images, CalendarDays, Star, Heart,
  Bell, FileText, Users, Trash2, Settings, User,
  CreditCard, ArrowUpRight, RotateCcw, Percent, LifeBuoy, Activity
} from 'lucide-react';
import DashboardHeader from './DashboardHeader';
import DashboardStats from './DashboardStats';
import UserGrowthChart from './UserGrowthChart';
import TopPlaces from './TopPlaces';
import CategoryDistribution from './CategoryDistribution';
import RecentBookings from './RecentBookings';
import RecentActivity from './RecentActivity';
import dashboardService from '../../services/dashboardService';
import { getPageCache, setPageCache } from '../../utils/pageCache';
import { useLanguage } from '../../i18n';
import authService from '../../services/authService';
import { hasUserPermission } from '../../utils/permissions';
import useRealtimeSync from '../../hooks/useRealtimeSync';

export default function Dashboard() {
  const { t } = useLanguage();
  const [timeRange, setTimeRange] = useState('yearly');
  const cachedDash = getPageCache('dashboard_stats_yearly');
  const [isLoading, setIsLoading] = useState(false);
  const [dashboardData, setDashboardData] = useState(() => cachedDash || null);
  const [cache, setCache] = useState(() => cachedDash ? { yearly: cachedDash } : {});

  const fetchStats = async (range = timeRange) => {
    const existing = cache[range] || getPageCache('dashboard_stats_' + range);
    if (!existing && !dashboardData) {
      setIsLoading(true);
    } else if (!dashboardData && existing) {
      setDashboardData(existing);
    }
    try {
      const res = await dashboardService.getStats(range);
      if (res && res.success && res.data) {
        setCache((prev) => ({
          ...prev,
          [range]: res.data,
        }));
        setPageCache('dashboard_stats_' + range, res.data);
        setDashboardData(res.data);
      }
    } catch (e) {
      console.error('Failed to load dashboard stats from API', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchStats(timeRange);
  }, [timeRange]);

  // Real-Time Background Synchronization
  useRealtimeSync(
    () => fetchStats(timeRange),
    15000,
    [
      'booking_updated',
      'review_updated',
      'business_updated',
      'place_updated',
      'tour_updated',
      'event_updated',
      'category_updated',
      'user_updated',
      'payment_updated',
      'notification_received',
    ]
  );

  const currentUser = authService.getCurrentUser();
  const canViewReports = hasUserPermission(currentUser, 'reports');

  // Comprehensive System Shortcuts - All 24 modules (permission-filtered)
  const allShortcuts = [
    { name: 'Bookings Queue', nameKey: 'dashboard.scBookings', path: '/bookings', permission: 'bookings', icon: CalendarCheck, color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-950/40', desc: 'Process reservations', descKey: 'dashboard.scBookingsDesc' },
    { name: 'Tour Packages', nameKey: 'dashboard.scTourPackages', path: '/tours', permission: 'tours', icon: Sparkles, color: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-50 dark:bg-indigo-950/40', desc: 'Tour itineraries', descKey: 'dashboard.scTourPackagesDesc' },
    { name: 'Tour Guides', nameKey: 'dashboard.scTourGuides', path: '/guides', permission: 'guides', icon: UserCheck, color: 'text-purple-600 dark:text-purple-400', bg: 'bg-purple-50 dark:bg-purple-950/40', desc: 'Certified guides', descKey: 'dashboard.scTourGuidesDesc' },
    { name: 'Destinations', nameKey: 'dashboard.scDestinations', path: '/place', permission: 'places', icon: MapPinned, color: 'text-cyan-600 dark:text-cyan-400', bg: 'bg-cyan-50 dark:bg-cyan-950/40', desc: 'Heritage attractions', descKey: 'dashboard.scDestinationsDesc' },
    { name: 'Categories', nameKey: 'dashboard.scCategories', path: '/categories', permission: 'categories', icon: Tags, color: 'text-violet-600 dark:text-violet-400', bg: 'bg-violet-50 dark:bg-violet-950/40', desc: 'Destination types', descKey: 'dashboard.scCategoriesDesc' },
    { name: 'Provinces', nameKey: 'dashboard.scProvinces', path: '/provinces', permission: 'provinces', icon: Globe, color: 'text-teal-600 dark:text-teal-400', bg: 'bg-teal-50 dark:bg-teal-950/40', desc: 'Tourism regions', descKey: 'dashboard.scProvincesDesc' },
    { name: 'Galleries', nameKey: 'dashboard.scGalleries', path: '/galleries', permission: 'galleries', icon: Images, color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/40', desc: 'Photos & videos', descKey: 'dashboard.scGalleriesDesc' },
    { name: 'Events', nameKey: 'dashboard.scEvents', path: '/events', permission: 'events', icon: CalendarDays, color: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-50 dark:bg-rose-950/40', desc: 'Festivals schedule', descKey: 'dashboard.scEventsDesc' },
    { name: 'Businesses', nameKey: 'dashboard.scBusinesses', path: '/businesses', permission: 'businesses', icon: Building2, color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-950/40', desc: 'Commercial partners', descKey: 'dashboard.scBusinessesDesc' },
    { name: 'Payments Ledger', nameKey: 'dashboard.scPayments', path: '/payments', permission: 'finance', icon: CreditCard, color: 'text-sky-600 dark:text-sky-400', bg: 'bg-sky-50 dark:bg-sky-950/40', desc: 'Transactions & bills', descKey: 'dashboard.scPaymentsDesc' },
    { name: 'Merchant Payouts', nameKey: 'dashboard.scPayouts', path: '/payouts', permission: 'finance', icon: ArrowUpRight, color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/40', desc: 'Partner settlements', descKey: 'dashboard.scPayoutsDesc' },
    { name: 'Refund Claims', nameKey: 'dashboard.scRefunds', path: '/refunds', permission: 'finance', icon: RotateCcw, color: 'text-orange-600 dark:text-orange-400', bg: 'bg-orange-50 dark:bg-orange-950/40', desc: 'Dispute resolutions', descKey: 'dashboard.scRefundsDesc' },
    { name: 'Commission Rates', nameKey: 'dashboard.scCommissions', path: '/commissions', permission: 'finance', icon: Percent, color: 'text-fuchsia-600 dark:text-fuchsia-400', bg: 'bg-fuchsia-50 dark:bg-fuchsia-950/40', desc: 'Platform fee rules', descKey: 'dashboard.scCommissionsDesc' },
    { name: 'Ratings & Reviews', nameKey: 'dashboard.scRatingsReviews', path: '/ratings', permission: 'ratings', icon: Star, color: 'text-yellow-500 dark:text-yellow-400', bg: 'bg-yellow-50 dark:bg-yellow-950/40', desc: 'Traveler feedback', descKey: 'dashboard.scRatingsReviewsDesc' },
    { name: 'Saved Favorites', nameKey: 'dashboard.scSavedFavorites', path: '/favorites', permission: 'favorites', icon: Heart, color: 'text-pink-600 dark:text-pink-400', bg: 'bg-pink-50 dark:bg-pink-950/40', desc: 'Wishlist items', descKey: 'dashboard.scSavedFavoritesDesc' },
    { name: 'Notifications', nameKey: 'dashboard.scNotifications', path: '/notifications', permission: 'notifications', icon: Bell, color: 'text-sky-600 dark:text-sky-400', bg: 'bg-sky-50 dark:bg-sky-950/40', desc: 'System alerts', descKey: 'dashboard.scNotificationsDesc' },
    { name: 'Help & Support', nameKey: 'dashboard.scHelpSupport', path: '/support', permission: 'support', icon: LifeBuoy, color: 'text-teal-600 dark:text-teal-400', bg: 'bg-teal-50 dark:bg-teal-950/40', desc: 'FAQs & inquiries', descKey: 'dashboard.scHelpSupportDesc' },
    { name: 'Reports', nameKey: 'dashboard.scReports', path: '/reports', permission: 'reports', icon: FileText, color: 'text-slate-600 dark:text-slate-400', bg: 'bg-slate-100 dark:bg-zinc-800', desc: 'Analytics & exports', descKey: 'dashboard.scReportsDesc' },
    { name: 'Users', nameKey: 'dashboard.scUsers', path: '/users', permission: 'users', icon: Users, color: 'text-blue-700 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-900/40', desc: 'Accounts & roles', descKey: 'dashboard.scUsersDesc' },
    { name: 'Users Tracking', nameKey: 'dashboard.scUserTracking', path: '/tracking-users', permission: 'tracking', icon: Activity, color: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-50 dark:bg-indigo-950/40', desc: 'Activity audit logs', descKey: 'dashboard.scUserTrackingDesc' },
    { name: 'Security Alerts', nameKey: 'dashboard.scSecurity', path: '/security', permission: 'security', icon: ShieldCheck, color: 'text-red-600 dark:text-red-400', bg: 'bg-red-50 dark:bg-red-950/40', desc: 'System protections', descKey: 'dashboard.scSecurityDesc' },
    { name: 'Deletion Requests', nameKey: 'dashboard.scDeletion', path: '/deletion-requests', permission: 'deletion_requests', icon: Trash2, color: 'text-orange-600 dark:text-orange-400', bg: 'bg-orange-50 dark:bg-orange-950/40', desc: 'Account removals', descKey: 'dashboard.scDeletionDesc' },
    { name: 'Settings', nameKey: 'dashboard.scSettings', path: '/settings', icon: Settings, color: 'text-zinc-600 dark:text-zinc-400', bg: 'bg-zinc-100 dark:bg-zinc-800', desc: 'System settings', descKey: 'dashboard.scSettingsDesc' },
    { name: 'Profile', nameKey: 'dashboard.scProfile', path: '/profile', icon: User, color: 'text-indigo-700 dark:text-indigo-400', bg: 'bg-indigo-50 dark:bg-indigo-950/40', desc: 'Admin account', descKey: 'dashboard.scProfileDesc' },
  ];

  const visibleShortcuts = allShortcuts.filter((item) => (
    !item.permission || hasUserPermission(currentUser, item.permission)
  ));

  return (
    <div className="flex flex-col space-y-6">
      {/* 1. Header with Timeframe filter & Live status (Refresh button removed) */}
      <DashboardHeader
        timeRange={timeRange}
        onTimeRangeChange={setTimeRange}
        canViewReports={canViewReports}
      />

      {/* 2. Primary System KPIs & Operational Metrics (Front & Center) */}
      <div>
        <DashboardStats
          apiStats={dashboardData?.stats}
          timeRange={timeRange}
        />
      </div>

      {/* 4. Traveler Growth & Engagement Chart (Full Width) */}
      <div>
        <UserGrowthChart
          growthData={dashboardData?.user_growth}
          timeRange={timeRange}
          isLoading={isLoading}
        />
      </div>

      {/* 5. Destination Analytics: Top Places & Category Distribution (Under User Growth) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Destinations by Rating & Engagement */}
        <TopPlaces
          places={dashboardData?.top_places}
          topPlaces={dashboardData?.top_places}
          timeRange={timeRange}
          isLoading={isLoading}
        />

        {/* Category Distribution Donut Chart */}
        <CategoryDistribution
          distribution={dashboardData?.category_distribution}
          userStatus={dashboardData?.user_status}
          timeRange={timeRange}
          isLoading={isLoading}
        />
      </div>

      {/* 6. Live Operations: Recent Bookings Queue & Recent Activity Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Bookings Queue */}
        <RecentBookings
          bookings={dashboardData?.recent_bookings}
          isLoading={isLoading}
        />

        {/* Live System Activity Feed */}
        <RecentActivity
          activities={dashboardData?.recent_activity}
          recentPlaces={dashboardData?.recent_places}
        />
      </div>

      {/* 7. Quick Management Shortcuts - ALL SYSTEM MODULES */}
      <div className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md shadow-sm border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] p-5">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
          <div>
            <h3 className="font-semibold text-sm md:text-base text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>{t('dashboard.shortcutsTitle', 'Quick Management Shortcuts')}</span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200/60 dark:border-indigo-900/60">
                {t('dashboard.shortcutsBadge', '{count} Modules').replace('{count}', visibleShortcuts.length)}
              </span>
            </h3>
            <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
              {t('dashboard.shortcutsDescription', 'Direct 1-click access to all modules and configurations across the platform')}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {visibleShortcuts.map((item) => {
            const Icon = item.icon;
            const title = t(item.nameKey, item.name);
            const description = t(item.descKey, item.desc);
            return (
              <Link
                key={item.name}
                to={item.path}
                className="flex flex-col p-3 rounded-md border border-gray-100 dark:border-zinc-800/80 hover:border-blue-300 dark:hover:border-blue-700 bg-gray-50/40 dark:bg-zinc-800/30 hover:bg-white dark:hover:bg-zinc-800/80 hover:shadow-xs transition-all group"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className={`p-2 rounded-md ${item.bg} ${item.color} shrink-0 transition-transform group-hover:scale-105`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-gray-300 dark:text-zinc-600 group-hover:text-blue-500 group-hover:translate-x-0.5 transition-all" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-gray-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
                    {title}
                  </p>
                  <p className="text-[10px] text-gray-500 dark:text-zinc-400 truncate mt-0.5">
                    {description}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}

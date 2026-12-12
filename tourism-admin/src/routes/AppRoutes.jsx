import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

// Route Guards
import ProtectedRoute from './ProtectedRoute';
import PublicRoute from './PublicRoute';

// Layout
import Main from '../layouts/Main';

// Auth & Error Pages
import Login from '../pages/auth/Login';
import Forbidden from '../pages/error/Forbidden';

// Content Pages
import Dashboard from '../pages/dashboard/Dashboard';
import Places from '../pages/places/Places';
import Categories from '../pages/categories/Categories';
import Provinces from '../pages/provinces/Provinces';
import Gallery from '../pages/galleries/Gallery';
import Events from '../pages/events/Events';
import Users from '../pages/users/Users';
import Ratings from '../pages/ratings/Ratings';
import RatingsAnalytics from '../pages/ratings/RatingsAnalytics';
import Favorites from '../pages/favorites/Favorites';
import FavoritesAnalytics from '../pages/favorites/FavoritesAnalytics';
import DeletionRequests from '../pages/delete/DeletionRequests';
import Settings from '../pages/settings/Settings';
import Profile from '../pages/profiles/Profile';
import Reports from '../pages/reports/Reports';
import ReportsAnalytics from '../pages/reports/ReportsAnalytics';
import ReportExports from '../pages/reports/exports/ReportExports';
import Notifications from '../pages/notifications/Notifications';
import Announcements from '../pages/announcements/Announcements';
import Security from '../pages/security/Security';
import SecurityAnalytics from '../pages/security/SecurityAnalytics';
import Businesses from '../pages/businesses/Businesses';
import Bookings from '../pages/bookings/Bookings';
import Tours from '../pages/tours/Tours';
import Guides from '../pages/guides/Guides';
import UsersTracking from '../pages/tracking/UsersTracking';
import Payments from '../pages/payments/Payments';
import Payouts from '../pages/payouts/Payouts';
import Refunds from '../pages/refunds/Refunds';
import Commissions from '../pages/commissions/Commissions';
import HelpSupport from '../pages/support/HelpSupport';

import { SearchProvider } from '../context/SearchContext';

const AppRoutes = () => {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <SearchProvider>
        <Routes>

        {/* Public / Guest Routes */}
        <Route element={<PublicRoute />}>
          <Route path="/login" element={<Login />} />
        </Route>

        {/* Root and Auth Redirections */}
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/logout" element={<Navigate to="/login" replace />} />
        <Route path="/forbidden" element={<Forbidden />} />

        {/* Protected Routes - General Admin Portal Access */}
        <Route element={<ProtectedRoute />}>
          <Route element={<Main />}>
            <Route element={<ProtectedRoute requiredPermission="dashboard" />}>
              <Route path="/dashboard" element={<Dashboard />} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="bookings" />}>
              <Route path="/bookings" element={<Bookings />} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="tours" />}>
              <Route path="/tours" element={<Tours />} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="guides" />}>
              <Route path="/guides" element={<Guides />} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="places" />}>
              <Route path="/place" element={<Places />} />
              <Route path="/places" element={<Places />} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="categories" />}>
              <Route path="/categories" element={<Categories />} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="provinces" />}>
              <Route path="/provinces" element={<Provinces />} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="galleries" />}>
              <Route path="/galleries" element={<Gallery />} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="events" />}>
              <Route path="/events" element={<Events />} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="ratings" />}>
              <Route path="/reviews" element={<Ratings />} />
              <Route path="/ratings" element={<Ratings />} />
              <Route path="/ratings/analytics" element={<RatingsAnalytics />} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="favorites" />}>
              <Route path="/favorites" element={<Favorites />} />
              <Route path="/favorites/analytics" element={<FavoritesAnalytics />} />
            </Route>
            <Route path="/profile" element={<Profile />} />
            <Route path="/settings" element={<Settings />} />
            <Route element={<ProtectedRoute requiredPermission="notifications" />}>
              <Route path="/notifications" element={<Notifications />} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="notifications" requireFullAdmin />}>
              <Route path="/announcements" element={<Announcements />} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="support" />}>
              <Route path="/support" element={<HelpSupport />} />
            </Route>

            {/* Module-Permission Protected Admin Pages */}
            <Route element={<ProtectedRoute requiredPermission="businesses" />}>
              <Route path="/businesses" element={<Businesses />} />
              <Route path="/business" element={<Navigate to="/businesses" replace />} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="users" />}>
              <Route path="/users" element={<Users />} />
              <Route path="/user" element={<Navigate to="/users" replace />} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="reports" />}>
              <Route path="/reports" element={<Reports />} />
              <Route path="/reports/analytics" element={<ReportsAnalytics />} />
            </Route>
            {/* Export Center: datasets / detailed reports need "reports", audit-log exports need "tracking" */}
            <Route element={<ProtectedRoute requiredPermission={['reports', 'tracking']} />}>
              <Route path="/reports/exports" element={<ReportExports />} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="security" />}>
              <Route path="/security" element={<Security />} />
              <Route path="/security/analytics" element={<SecurityAnalytics />} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="tracking" />}>
              <Route path="/tracking-users" element={<UsersTracking />} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="finance" />}>
              <Route path="/payments" element={<Payments />} />
              <Route path="/payouts" element={<Payouts />} />
              <Route path="/refunds" element={<Refunds />} />
              <Route path="/commissions" element={<Commissions />} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="deletion_requests" />}>
              <Route path="/deletion-requests" element={<DeletionRequests />} />
            </Route>
          </Route>
        </Route>

        {/* Catch-all fallback */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />

      </Routes>
      </SearchProvider>
    </BrowserRouter>
  );
};

export default AppRoutes;

import authService from '../services/authService';
import { hasUserPermission } from './permissions';
import placeService from '../services/placeService';
import bookingService from '../services/bookingService';
import categoryService from '../services/categoryService';
import provinceService from '../services/provinceService';
import tourService from '../services/tourService';
import guideService from '../services/guideService';
import businessService from '../services/businessService';
import userService from '../services/userService';
import notificationService from '../services/notificationService';
import securityService from '../services/securityService';
import userTrackingService from '../services/userTrackingService';
import reviewService from '../services/reviewService';
import favoriteService from '../services/favoriteService';
import galleryService from '../services/galleryService';

let prewarmed = false;

export function prewarmAdminCaches() {
  if (prewarmed) return;
  const token = authService.getToken();
  if (!token) return;
  prewarmed = true;

  const user = authService.getCurrentUser();

  const tasks = [
    ...(hasUserPermission(user, 'places') ? [() => placeService.getPlaces({ page: 1, per_page: 10 })] : []),
    ...(hasUserPermission(user, 'bookings') ? [() => bookingService.getBookings({ per_page: 100 })] : []),
    ...(hasUserPermission(user, 'categories') ? [() => categoryService.getCategories({ per_page: 100 })] : []),
    ...(hasUserPermission(user, 'provinces') ? [() => provinceService.getProvinces({ per_page: 100 })] : []),
    ...(hasUserPermission(user, 'tours') ? [() => tourService.getTours({ per_page: 100 })] : []),
    ...(hasUserPermission(user, 'guides') ? [() => guideService.getGuides({ per_page: 100 })] : []),
    ...(hasUserPermission(user, 'notifications') ? [() => notificationService.getNotifications({})] : []),
    ...(hasUserPermission(user, 'ratings') ? [() => reviewService.getReviews({ page: 1, per_page: 10 })] : []),
    ...(hasUserPermission(user, 'favorites') ? [() => favoriteService.getFavorites()] : []),
    ...(hasUserPermission(user, 'galleries') ? [() => galleryService.getMedia({ page: 1, per_page: 10 })] : []),
    ...(hasUserPermission(user, 'businesses') ? [() => businessService.getAdminAll({})] : []),
    ...(hasUserPermission(user, 'users') ? [() => userService.getUsers({ page: 1, per_page: 10 })] : []),
    ...(hasUserPermission(user, 'security') ? [() => securityService.getAlerts({ per_page: 100 })] : []),
    ...(hasUserPermission(user, 'tracking') ? [() => userTrackingService.getLogs({ page: 1, per_page: 10 })] : []),
  ];

  tasks.forEach((task, index) => {
    setTimeout(() => {
      task().catch(() => {});
    }, index * 100);
  });
}

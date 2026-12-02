import api from './api';

export const travelService = {
  // Destinations / Places
  async getPlaces(params = {}) {
    return await api.get('/places', { params });
  },

  async getPlace(id) {
    return await api.get(`/places/${id}`);
  },

  // Categories & Provinces
  async getCategories() {
    return await api.get('/categories');
  },

  async getCategory(id) {
    return await api.get(`/categories/${id}`);
  },

  async getProvinces() {
    return await api.get('/provinces');
  },

  async getProvince(id) {
    return await api.get(`/provinces/${id}`);
  },

  // Events & Festivals
  async getEvents(params = {}) {
    return await api.get('/events', { params });
  },

  async getEvent(id) {
    return await api.get(`/events/${id}`);
  },

  // Tour Packages & Guides
  async getTours(params = {}) {
    return await api.get('/tours', { params });
  },

  async getTour(id) {
    return await api.get(`/tours/${id}`);
  },

  async getGuides(params = {}) {
    return await api.get('/guides', { params });
  },

  async getGuide(id) {
    return await api.get(`/guides/${id}`);
  },

  // Galleries
  async getGalleries(params = {}) {
    return await api.get('/galleries', { params });
  },

  async getGallery(id) {
    return await api.get(`/galleries/${id}`);
  },

  async likeGallery(id) {
    return await api.post(`/galleries/${id}/like`);
  },

  async recordGalleryView(id) {
    return await api.post(`/galleries/${id}/view`);
  },

  async getGalleryComments(id) {
    return await api.get(`/galleries/${id}/comments`);
  },

  async postGalleryComment(id, data) {
    return await api.post(`/galleries/${id}/comments`, data);
  },

  async reactGalleryComment(commentId, reaction) {
    return await api.post(`/galleries/comments/${commentId}/react`, { reaction });
  },

  async deleteGalleryComment(commentId) {
    return await api.delete(`/galleries/comments/${commentId}`);
  },

  // Directory Businesses
  async getBusinesses(params = {}) {
    return await api.get('/businesses', { params });
  },

  async getBusiness(id) {
    return await api.get(`/businesses/${id}`);
  },

  async getBusinessServices(id) {
    return await api.get(`/businesses/${id}/services`);
  },

  async getBusinessHours(id) {
    return await api.get(`/businesses/${id}/hours`);
  },

  async getBusinessGallery(id) {
    return await api.get(`/businesses/${id}/gallery`);
  },

  async getBusinessPromotions(id) {
    return await api.get(`/businesses/${id}/promotions`);
  },

  async getBusinessEvents(id) {
    return await api.get(`/businesses/${id}/events`);
  },

  async getBusinessReviews(id) {
    return await api.get(`/businesses/${id}/reviews`);
  },

  async getBusinessInventory(id) {
    return await api.get(`/businesses/${id}/inventory`);
  },

  async getServiceInventory(id) {
    return await this.getBusinessInventory(id);
  },

  async postBusinessReview(id, data) {
    return await api.post(`/businesses/${id}/reviews`, data);
  },

  // Reviews
  async getReviews(params = {}) {
    return await api.get('/reviews', { params });
  },

  async getReview(id) {
    return await api.get(`/reviews/${id}`);
  },

  async createReview(data) {
    return await api.post('/reviews', data);
  },

  async updateReview(id, data) {
    return await api.put(`/reviews/${id}`, data);
  },

  async deleteReview(id) {
    return await api.delete(`/reviews/${id}`);
  },

  // Favorites
  async getFavorites() {
    return await api.get('/favorites');
  },

  async addFavorite(placeId) {
    return await api.post('/favorites', { place_id: placeId });
  },

  async toggleFavorite(placeId) {
    return await api.post(`/favorites/toggle/${placeId}`);
  },

  async removeFavorite(placeId) {
    return await api.delete(`/favorites/${placeId}`);
  },

  async toggleVisited(id) {
    return await api.patch(`/favorites/${id}/toggle-visited`);
  },

  // Bookings (Tourist)
  async getBookings(params = {}) {
    return await api.get('/bookings', { params });
  },

  async getBooking(id) {
    return await api.get(`/bookings/${id}`);
  },

  async createBooking(data) {
    return await api.post('/bookings', data);
  },

  async createBusinessBooking(businessId, data) {
    return await api.post(`/businesses/${businessId}/bookings`, data);
  },

  async cancelBooking(id, reason = '') {
    return await api.post(`/bookings/${id}/cancel`, { cancellation_reason: reason });
  },

  async requestBookingRefund(id, reason = '') {
    return await api.post(`/bookings/${id}/refund-request`, { reason });
  },

  async getBookingVoucher(id) {
    return await api.get(`/bookings/${id}/voucher`);
  },

  // Payments & Checkouts (ABA PayWay Official API Integration)
  async getPaymentConfig() {
    return await api.get('/payments/config');
  },

  async getPayments(params = {}) {
    return await api.get('/payments', { params });
  },

  async getPayment(id) {
    return await api.get(`/payments/${id}`);
  },

  async createPayment(data) {
    return await api.post('/payments/create', data);
  },

  async initiateBookingPayment(bookingId, data) {
    return await api.post(`/bookings/${bookingId}/payments`, data);
  },

  async getPaymentStatus(paymentId) {
    return await api.get(`/payments/${paymentId}/status`);
  },

  async verifyPayment(paymentId, data = {}) {
    return await api.post(`/payments/${paymentId}/verify`, data);
  },

  async retryPayment(paymentId, data = {}) {
    return await api.post(`/payments/${paymentId}/retry`, data);
  },

  // Trip Planner
  async getTrips(params = {}) {
    return await api.get('/trips', { params });
  },

  async getTrip(id) {
    return await api.get(`/trips/${id}`);
  },

  async createTrip(data) {
    return await api.post('/trips', data);
  },

  async updateTrip(id, data) {
    return await api.put(`/trips/${id}`, data);
  },

  async deleteTrip(id) {
    return await api.delete(`/trips/${id}`);
  },

  async duplicateTrip(id) {
    return await api.post(`/trips/${id}/duplicate`);
  },

  async addTripItinerary(tripId, data) {
    return await api.post(`/trips/${tripId}/itineraries`, data);
  },

  async deleteTripItinerary(tripId, itineraryId) {
    return await api.delete(`/trips/${tripId}/itineraries/${itineraryId}`);
  },

  async reorderTripItineraries(tripId, items) {
    return await api.post(`/trips/${tripId}/reorder`, { itineraries: items });
  },

  // Gamification & Badges
  async getAchievements() {
    return await api.get('/achievements');
  },

  async getMyAchievements() {
    return await api.get('/achievements/my');
  },

  // App Settings & Emergency Contacts
  async getSettings() {
    return await api.get('/settings');
  },

  // Help Center & Support Content (About, Hotlines, FAQs)
  async getSupportContent(params = {}) {
    return await api.get('/support', { params });
  },

  // Support / Inquiries
  async sendContact(data) {
    return await api.post('/contact', data);
  },

  // Privacy / Deletion Requests
  async getDeletionRequests() {
    return await api.get('/deletion-requests');
  },

  async createDeletionRequest(data) {
    return await api.post('/deletion-requests', data);
  },
};

export default travelService;

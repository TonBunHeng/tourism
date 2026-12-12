import api from './api';

export const announcementService = {
  /**
   * Announcement history. params: { page, per_page, status, search }
   */
  async getAnnouncements(params = {}) {
    return await api.get('/admin/announcements', { params, noCache: true });
  },

  /**
   * Recipient counts for an audience before sending.
   * data: { audience, category, business_id?, user_ids? }
   */
  async previewAudience(data) {
    return await api.post('/admin/announcements/preview', data);
  },

  /**
   * Search businesses or users for the audience pickers.
   * @param {'business'|'user'} type
   */
  async lookup(type, search = '') {
    return await api.get('/admin/announcements/lookup', { params: { type, search }, noCache: true });
  },

  /**
   * Send now, or schedule when data.scheduled_at is set.
   */
  async createAnnouncement(data) {
    return await api.post('/admin/announcements', data);
  },

  async cancelAnnouncement(id) {
    return await api.post(`/admin/announcements/${id}/cancel`);
  },

  async recallAnnouncement(id) {
    return await api.post(`/admin/announcements/${id}/recall`);
  },
};

/**
 * First readable message from an API error, preferring Laravel validation errors.
 */
export function getAnnouncementError(err, fallback) {
  const errors = err?.errors;
  if (errors && typeof errors === 'object') {
    const first = Object.values(errors).flat().find((msg) => typeof msg === 'string');
    if (first) return first;
  }
  return err?.message || fallback;
}

export default announcementService;

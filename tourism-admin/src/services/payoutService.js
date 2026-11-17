import api from './api';

export const payoutService = {
  async getPayouts(params = {}) {
    return await api.get('/payouts', { params });
  },

  async approvePayout(id, data = {}) {
    return await api.post(`/payouts/${id}/approve`, data);
  },

  async rejectPayout(id, data = {}) {
    return await api.post(`/payouts/${id}/reject`, data);
  },
};

export default payoutService;

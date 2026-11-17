import api from './api';

export const refundService = {
  async getRefunds(params = {}) {
    return await api.get('/refunds', { params });
  },

  async approveRefund(id) {
    return await api.post(`/refunds/${id}/approve`);
  },

  async rejectRefund(id, reason = '') {
    return await api.post(`/refunds/${id}/reject`, { reason });
  },
};

export default refundService;

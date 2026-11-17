import api from './api';

export const paymentService = {
  async getPayments(params = {}) {
    return await api.get('/payments', { params });
  },

  async getFinancialOverview() {
    return await api.get('/financial-overview');
  },
};

export default paymentService;

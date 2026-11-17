import api from './api';

export const commissionService = {
  async getCommissions() {
    return await api.get('/commissions');
  },

  async createCommission(data) {
    return await api.post('/commissions', data);
  },

  async updateCommission(id, data) {
    return await api.put(`/commissions/${id}`, data);
  },
};

export default commissionService;

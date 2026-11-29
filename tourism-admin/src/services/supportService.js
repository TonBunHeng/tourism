import api from './api';

export const supportService = {
  async getItems(params = {}) {
    return await api.get('/admin/support/items', { params });
  },

  async getItem(id) {
    return await api.get(`/admin/support/items/${id}`);
  },

  async createItem(data) {
    return await api.post('/admin/support/items', data);
  },

  async updateItem(id, data) {
    return await api.put(`/admin/support/items/${id}`, data);
  },

  async deleteItem(id) {
    return await api.delete(`/admin/support/items/${id}`);
  },

  async getInquiries(params = {}) {
    return await api.get('/admin/support/inquiries', { params });
  },

  async updateInquiry(id, data) {
    return await api.put(`/admin/support/inquiries/${id}`, data);
  },

  async deleteInquiry(id) {
    return await api.delete(`/admin/support/inquiries/${id}`);
  },
};

export default supportService;

import api from './api';

export const galleryService = {
  async getGalleries(params = {}) {
    return await api.get('/galleries', { params });
  },

  async getMedia(params = {}) {
    return await api.get('/galleries', { params });
  },

  async getMediaById(id) {
    return await api.get(`/galleries/${id}`);
  },

  async uploadMedia(data) {
    return await api.post('/galleries', data);
  },

  async createMedia(data) {
    return await api.post('/galleries', data);
  },

  async updateMedia(id, data) {
    return await api.put(`/galleries/${id}`, data);
  },

  async deleteMedia(id) {
    return await api.delete(`/galleries/${id}`);
  },

  async getComments(id) {
    return await api.get(`/galleries/${id}/comments`);
  },

  async postComment(id, data) {
    return await api.post(`/galleries/${id}/comments`, data);
  },

  async reactComment(commentId, reaction) {
    return await api.post(`/galleries/comments/${commentId}/react`, { reaction });
  },

  async deleteComment(commentId) {
    return await api.delete(`/galleries/comments/${commentId}`);
  }
};

export default galleryService;

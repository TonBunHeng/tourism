import api from './api';

export const reportService = {
  async getAnalytics(params = {}) {
    const res = await api.get('/reports/analytics', { params });
    return res;
  },

  async getInsights(params = {}) {
    return await api.get('/reports/insights', { params });
  },

  async getFilterOptions() {
    return await api.get('/reports/filter-options');
  },

  // Server-side exports (complete files) and the report history
  async getExports(params = {}) {
    return await api.get('/reports/exports', { params, noCache: true });
  },

  /** payload: { kind, format, name?, params } or { template_id, format? } */
  async createExport(payload) {
    return await api.post('/reports/exports', payload);
  },

  async rerunExport(id) {
    return await api.post(`/reports/exports/${id}/rerun`);
  },

  async deleteExport(id) {
    return await api.delete(`/reports/exports/${id}`);
  },

  async downloadExport(id) {
    return await api.get(`/reports/exports/${id}/download`, { responseType: 'blob', noCache: true });
  },

  // Saved export templates
  async getTemplates() {
    return await api.get('/reports/templates', { noCache: true });
  },

  async createTemplate(payload) {
    return await api.post('/reports/templates', payload);
  },

  async updateTemplate(id, payload) {
    return await api.put(`/reports/templates/${id}`, payload);
  },

  async deleteTemplate(id) {
    return await api.delete(`/reports/templates/${id}`);
  }
};

/** First validation message of a failed request, or its message. */
export function getReportError(err, fallback) {
  const errors = err?.errors;
  if (errors && typeof errors === 'object' && !Array.isArray(errors)) {
    const first = Object.values(errors).flat().find((msg) => typeof msg === 'string');
    if (first) return first;
  }
  return err?.message || fallback;
}

/** Saves a downloaded blob under the given file name. */
export function saveBlob(data, fileName, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default reportService;

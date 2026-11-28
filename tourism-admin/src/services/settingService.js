import api from './api';
import { applyAppearanceFromServer } from '../utils/Theme';

export const settingService = {
  async getSettings(params = {}) {
    return await api.get('/settings', { params });
  },

  async getAppearanceSettings() {
    try {
      return await api.get('/settings/appearance');
    } catch (err) {
      try {
        const user = JSON.parse(localStorage.getItem('user') || '{}');
        const role = String(user?.role || '').toLowerCase().trim().replace(/[\s/-]+/g, '_');
        if (['super_admin', 'superadmin', 'admin', 'administrator'].includes(role)) {
          return await api.get('/settings');
        }
      } catch {
        // Ignore user parse errors and rethrow original error
      }
      throw err;
    }
  },

  async syncAppearanceSettings() {
    const res = await this.getAppearanceSettings();
    if (res?.success && Array.isArray(res?.data) && res.data.length > 0) {
      return applyAppearanceFromServer(res.data);
    }
    return null;
  },

  async updateSettings(settingsArray) {
    return await api.put('/settings', { settings: settingsArray });
  },

  async getBackups() {
    return await api.get('/system/backups', { noCache: true });
  },

  async createBackup() {
    return await api.post('/system/backups');
  },

  async downloadBackup(filename) {
    return await api.get(`/system/backups/${encodeURIComponent(filename)}/download`, {
      responseType: 'blob',
      noCache: true,
    });
  },

  async deleteBackup(filename) {
    return await api.delete(`/system/backups/${encodeURIComponent(filename)}`);
  },

  async restoreBackup(file) {
    const formData = new FormData();
    formData.append('file', file);
    return await api.post('/system/backups/restore', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  async clearCache() {
    return await api.post('/system/maintenance/clear-cache');
  },

  async purgeTemp() {
    return await api.post('/system/maintenance/purge-temp');
  },

  async optimizeDb() {
    return await api.post('/system/maintenance/optimize-db');
  },
};

export default settingService;

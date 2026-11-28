import axios from 'axios';

/**
 * Dynamically resolves local/LAN URLs (localhost, 127.0.0.1, or private LAN IPs)
 * to the current browser host & protocol across any Wi-Fi, private LAN, or public domain/IP.
 */
const LOCAL_OR_PRIVATE_HOST_RE = /^(https?:\/\/)?(localhost|127\.0\.0\.1|\[::1\]|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?/i;
const IPV4_OR_LOCAL_RE = /^(localhost|127\.0\.0\.1|\[::1\]|(\d{1,3}\.){3}\d{1,3})$/i;

export function resolveBackendHost(url, defaultPort = '8000') {
  if (!url || typeof url !== 'string') return url;

  if (typeof window === 'undefined' || !window.location?.hostname) {
    return url;
  }

  const currentHost = window.location.hostname;
  const currentProto = window.location.protocol || 'http:';
  const currentPort = window.location.port;

  if (!currentHost || currentHost === 'localhost' || currentHost === '127.0.0.1') {
    return url;
  }

  const isPublicReverseProxy =
    currentProto === 'https:' &&
    !currentPort &&
    !IPV4_OR_LOCAL_RE.test(currentHost) &&
    !currentHost.endsWith('.local');

  return url.replace(
    LOCAL_OR_PRIVATE_HOST_RE,
    (match, protocol, host, port) => {
      if (isPublicReverseProxy) {
        return window.location.origin;
      }
      const resolvedPort = port || (defaultPort ? `:${defaultPort}` : '');
      return `${currentProto}//${currentHost}${resolvedPort}`;
    }
  );
}

// Base API URL configuration
const RAW_CONFIGURED_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api/travel')
  .trim()
  .replace(/\/+$/, '');

const RAW_API_URL = resolveBackendHost(RAW_CONFIGURED_URL, '8000');
export const ROOT_API_URL = RAW_API_URL.replace(/\/travel$/i, ''); // e.g. http://10.10.4.150:8000/api
export const TRAVEL_API_URL = `${ROOT_API_URL}/travel`;
export const BUSINESS_API_URL = `${ROOT_API_URL}/business`;
export const AI_CHAT_SERVICE_URL = resolveBackendHost(
  import.meta.env.VITE_AI_CHAT_URL || 'http://127.0.0.1:8001',
  '8001'
);
export const GOOGLE_AUTH_URL = `${TRAVEL_API_URL}/auth/google`;
export const GOOGLE_REDIRECT_URL = `${TRAVEL_API_URL}/auth/google/redirect`;
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

const api = axios.create({
  baseURL: TRAVEL_API_URL,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
});

// Patterns identifying sensitive database / server errors
const SENSITIVE_ERROR_PATTERNS = [
  /SQLSTATE/i,
  /QueryException/i,
  /PDOException/i,
  /Connection refused/i,
  /Database.*failed/i,
  /vendor\/laravel/i,
  /Stack trace:/i,
  /\.php:\d+/i,
  /Undefined variable/i,
  /Integrity constraint violation/i,
];

export function sanitizeErrorMessage(rawMessage, statusCode) {
  if (!rawMessage || typeof rawMessage !== 'string') {
    if (statusCode === 403) return 'You do not have permission to perform this action.';
    if (statusCode === 404) return 'The requested resource was not found.';
    if (statusCode >= 500) return 'A server error occurred. Please try again later.';
    return 'An unexpected error occurred.';
  }

  const isSensitive = SENSITIVE_ERROR_PATTERNS.some((pattern) => pattern.test(rawMessage));
  if (isSensitive) {
    return 'A server error occurred. Please try again later.';
  }

  return rawMessage;
}

// Attach Sanctum Bearer token to all outgoing requests
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('auth_token') || localStorage.getItem('token');
    if (token && token !== 'undefined' && token !== 'null' && token.trim() !== '') {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const status = error?.response?.status;
    const responseData = error?.response?.data;

    if (status === 401) {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.dispatchEvent(new Event('user-profile-updated'));

      return Promise.reject({
        success: false,
        message: 'Your session has expired. Please sign in again.',
        status: 401,
      });
    }

    if (status === 403) {
      const sanitized = sanitizeErrorMessage(responseData?.message, 403);
      const isIpBlocked = responseData?.error === 'IP_BLOCKED' || Boolean(responseData?.ip_blocked);

      if (isIpBlocked && typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('ip-blocked', {
            detail: {
              ip: responseData?.ip || null,
              message: sanitized,
            },
          })
        );
      }

      return Promise.reject({
        success: false,
        error: responseData?.error || null,
        ip_blocked: isIpBlocked,
        ip: responseData?.ip || null,
        message: sanitized,
        status: 403,
      });
    }

    if (responseData) {
      const sanitizedMessage = sanitizeErrorMessage(
        responseData.message || responseData.error || responseData.errors,
        status
      );
      return Promise.reject({
        success: false,
        message: sanitizedMessage,
        errors: responseData.errors || null,
        status,
        data: responseData,
      });
    }

    return Promise.reject({
      success: false,
      message: error.message || 'Network error connecting to API server.',
      status: 0,
    });
  }
);

const emitApiMutated = (method, url) => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('angkorverses:api-mutated', { detail: { method, url } }));
  }
};

const origPost = api.post.bind(api);
const origPut = api.put.bind(api);
const origPatch = api.patch.bind(api);
const origDelete = api.delete.bind(api);

api.post = function (url, ...args) {
  return origPost(url, ...args).then((res) => {
    emitApiMutated('POST', url);
    return res;
  });
};

api.put = function (url, ...args) {
  return origPut(url, ...args).then((res) => {
    emitApiMutated('PUT', url);
    return res;
  });
};

api.patch = function (url, ...args) {
  return origPatch(url, ...args).then((res) => {
    emitApiMutated('PATCH', url);
    return res;
  });
};

api.delete = function (url, ...args) {
  return origDelete(url, ...args).then((res) => {
    emitApiMutated('DELETE', url);
    return res;
  });
};

export default api;

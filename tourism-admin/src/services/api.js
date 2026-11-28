import axios from 'axios';
import { clearPageCache } from '../utils/pageCache';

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

  // Behind a public HTTPS domain/tunnel without a dev port (e.g. https://admin.example.com)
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

/**
 * Resolve the base URL for the tourist / public portal (Port 5175).
 */
export function getTravelPortalBaseUrl() {
  if (typeof window === 'undefined') return 'http://localhost:5175';
  if (import.meta.env.VITE_TRAVEL_URL) {
    return resolveBackendHost(import.meta.env.VITE_TRAVEL_URL, '5175');
  }
  const { protocol, hostname, port, origin } = window.location;
  const isIpOrLocal = IPV4_OR_LOCAL_RE.test(hostname) || hostname.endsWith('.local');
  if (isIpOrLocal || port) {
    return `${protocol}//${hostname}:5175`;
  }
  return origin;
}

const RAW_API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';
export const API_BASE_URL = resolveBackendHost(RAW_API_URL, '8000');

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
});

// Patterns that identify sensitive internal errors (SQL, DB credentials, stack traces)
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

/**
 * Sanitize error messages to prevent leaking server architecture,
 * database details, file paths, or credentials to end users.
 */
function sanitizeErrorMessage(rawMessage, statusCode) {
  if (!rawMessage || typeof rawMessage !== 'string') {
    if (statusCode === 403) return 'You do not have permission to perform this action.';
    if (statusCode === 404) return 'The requested resource was not found.';
    if (statusCode >= 500) return 'A server error occurred. Please try again later.';
    return 'An unexpected error occurred.';
  }

  const isSensitive = SENSITIVE_ERROR_PATTERNS.some(pattern => pattern.test(rawMessage));
  if (isSensitive) {
    return 'A server error occurred. Please try again later.';
  }

  return rawMessage;
}

// Request interceptor to attach Bearer Auth token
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

// Response interceptor for authentication handling and error sanitization
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const status = error?.response?.status;
    const responseData = error?.response?.data;

    // 401 Unauthorized: Session is expired or invalid
    if (status === 401) {
      clearApiCache();
      localStorage.removeItem('auth_token');
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      sessionStorage.clear();
      window.dispatchEvent(new Event('user-profile-updated'));

      if (typeof window !== 'undefined') {
        const loginPath = `${(import.meta.env.BASE_URL || '/').replace(/\/$/, '')}/login`;
        if (window.location.pathname !== loginPath) {
          window.location.href = loginPath;
        }
      }

      return Promise.reject({
        success: false,
        message: 'Your session has expired. Please sign in again.',
        status: 401,
      });
    }

    // 403 Forbidden: Authorized session, insufficient privileges, or blocked IP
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

    // Sanitize any generic or server error
    if (responseData) {
      const sanitizedMessage = sanitizeErrorMessage(responseData.message || responseData.error, status);
      return Promise.reject({
        ...responseData,
        status,
        message: sanitizedMessage,
      });
    }

    return Promise.reject({
      success: false,
      status,
      message: sanitizeErrorMessage(error?.message, status),
    });
  }
);

// Short-lived in-memory dedup/cache for GET requests (1.5s) to coalesce mount bursts without serving stale data
const apiGetCache = new Map();
const CACHE_TTL_MS = 1500;

export const clearApiGetCache = () => {
  apiGetCache.clear();
};

export const clearApiCache = () => {
  apiGetCache.clear();
  clearPageCache();
};

const emitApiMutated = (method, url) => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('angkorverses:api-mutated', { detail: { method, url } }));
  }
};

const originalGet = api.get.bind(api);
const originalPost = api.post.bind(api);
const originalPut = api.put.bind(api);
const originalPatch = api.patch.bind(api);
const originalDelete = api.delete.bind(api);

api.get = function (url, config = {}) {
  // Option to explicitly bypass cache
  if (config.noCache || config.headers?.['Cache-Control'] === 'no-cache') {
    return originalGet(url, config);
  }

  const queryKey = config.params ? JSON.stringify(config.params) : '';
  const key = `${url}?${queryKey}`;
  const now = Date.now();

  const cached = apiGetCache.get(key);
  if (cached && now - cached.timestamp < CACHE_TTL_MS && cached.data !== undefined) {
    return Promise.resolve(cached.data);
  }

  // Deduplicate in-flight requests to the same endpoint
  if (cached?.inFlight) {
    return cached.inFlight;
  }

  const inFlightPromise = originalGet(url, config)
    .then((data) => {
      apiGetCache.set(key, { data, timestamp: Date.now() });
      return data;
    })
    .catch((err) => {
      apiGetCache.delete(key);
      throw err;
    });

  apiGetCache.set(key, { inFlight: inFlightPromise, timestamp: now });
  return inFlightPromise;
};

// Any mutation invalidates cache and notifies realtime listeners
api.post = function (url, ...args) {
  clearApiCache();
  return originalPost(url, ...args).then((res) => {
    clearApiGetCache();
    emitApiMutated('POST', url);
    return res;
  });
};

api.put = function (url, ...args) {
  clearApiCache();
  return originalPut(url, ...args).then((res) => {
    clearApiGetCache();
    emitApiMutated('PUT', url);
    return res;
  });
};

api.patch = function (url, ...args) {
  clearApiCache();
  return originalPatch(url, ...args).then((res) => {
    clearApiGetCache();
    emitApiMutated('PATCH', url);
    return res;
  });
};

api.delete = function (url, ...args) {
  clearApiCache();
  return originalDelete(url, ...args).then((res) => {
    clearApiGetCache();
    emitApiMutated('DELETE', url);
    return res;
  });
};

export default api;


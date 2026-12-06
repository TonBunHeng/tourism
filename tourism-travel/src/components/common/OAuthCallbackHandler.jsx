import { useEffect } from 'react';
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useAlert } from '../../context/AlertContext';
import { normalizeRole } from '../../services/authService';

export default function OAuthCallbackHandler() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { handleOAuthCallback } = useAuth();
  const { showSuccess, showError } = useAlert();

  useEffect(() => {
    // The backend puts the login token in the URL fragment (#token=...), which is never sent to
    // servers or written to access logs. Errors still arrive in the query string (?error=...).
    const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
    const token = hashParams.get('token');
    const rawUser = hashParams.get('user');
    const error = searchParams.get('error');
    const isCallbackPath = location.pathname === '/auth/google/callback' || location.pathname === '/auth/callback';

    if (error) {
      showError('Google authentication failed. Please try again.');
      // Clean query params
      window.history.replaceState({}, document.title, location.pathname);
      if (isCallbackPath) {
        navigate('/login', { replace: true });
      }
      return;
    }

    if (!token && isCallbackPath) {
      navigate('/login', { replace: true });
      return;
    }

    if (token) {
      let userObj = null;
      if (rawUser) {
        try {
          userObj = JSON.parse(decodeURIComponent(rawUser));
        } catch {
          try {
            userObj = JSON.parse(rawUser);
          } catch {
            userObj = null;
          }
        }
      }

      localStorage.removeItem('pending_oauth_role');

      handleOAuthCallback(token, userObj);

      // Clean query string from browser bar immediately
      window.history.replaceState({}, document.title, location.pathname);

      showSuccess(`Welcome, ${userObj?.name || 'Traveler'}! You are now signed in with Google.`, 'Google Connected');

      const role = normalizeRole(userObj?.role);
      if (role === 'business_owner') {
        navigate('/business/dashboard', { replace: true });
      } else if (
        location.pathname === '/login' ||
        location.pathname === '/register' ||
        isCallbackPath
      ) {
        navigate('/', { replace: true });
      }
    }
  }, [searchParams, location.hash, location.pathname, handleOAuthCallback, navigate, showSuccess, showError]);

  return null;
}

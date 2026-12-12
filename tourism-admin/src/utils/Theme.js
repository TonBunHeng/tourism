// src/utils/Theme.js
import { runThemeTransition } from './themeTransition';

export const THEME_CHANGE_EVENT = 'theme-changed';
export const SIDEBAR_STYLE_CHANGE_EVENT = 'sidebar-style-changed';
export const SIDEBAR_COMPACT_CHANGE_EVENT = 'sidebar-compact-changed';
export const FONT_SIZE_CHANGE_EVENT = 'font-size-changed';
export const FONT_FAMILY_CHANGE_EVENT = 'font-family-changed';
export const APPEARANCE_CHANGE_EVENT = 'appearance-changed';
export const BRANDING_CHANGE_EVENT = 'system-branding-changed';

/**
 * ========================================================
 * 1. THEME MODE MANAGEMENT (Light / Dark / System)
 * ========================================================
 */

/**
 * Get initial theme mode ('light', 'dark', or 'system') stored in localStorage.
 * Defaults to 'system'.
 * @returns {'light' | 'dark' | 'system'}
 */
export const getInitialTheme = () => {
  if (typeof window !== 'undefined' && window.localStorage) {
    const storedTheme = localStorage.getItem('theme');
    if (storedTheme) {
      return storedTheme;
    }
  }
  return 'system';
};

/**
 * Determine if dark mode should be active based on current theme setting.
 * @param {'light' | 'dark' | 'system'} theme 
 * @returns {boolean}
 */
export const isDarkTheme = (theme) => {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  // 'system' mode fallback
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
};

const hasStoredKey = (key) => {
  try {
    return typeof window !== 'undefined' && window.localStorage && localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
};

/**
 * Apply selected theme to HTML document element, update localStorage, and notify listeners.
 * @param {'light' | 'dark' | 'system'} theme 
 * @param {{ persist?: boolean }} [options]
 */
export const applyTheme = (theme, { persist = true } = {}) => {
  if (typeof window === 'undefined') return;

  const root = document.documentElement;
  const isDark = isDarkTheme(theme);

  if (isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  if (persist) {
    try {
      localStorage.setItem('theme', theme);
    } catch (e) {
      console.error('Failed to save theme in localStorage', e);
    }
  }

  window.dispatchEvent(
    new CustomEvent(THEME_CHANGE_EVENT, {
      detail: { theme, isDark }
    })
  );

  window.dispatchEvent(
    new CustomEvent(APPEARANCE_CHANGE_EVENT, {
      detail: { type: 'theme', value: theme }
    })
  );
};

// Animate explicit user selections; startup and server sync stay immediate.
export const applyThemeWithTransition = (theme, event) => {
  if (document.documentElement.classList.contains('dark') === isDarkTheme(theme)) {
    applyTheme(theme);
    return;
  }
  runThemeTransition(() => applyTheme(theme), event);
};

/** Toggle the resolved light/dark mode, including a system preference. */
export const toggleTheme = (currentTheme, event) => {
  const nextTheme = isDarkTheme(currentTheme) ? 'light' : 'dark';
  applyThemeWithTransition(nextTheme, event);
  return nextTheme;
};

/**
 * ========================================================
 * 2. NAVIGATION SIDEBAR CUSTOMIZATION (Style & Compact)
 * ========================================================
 */

/**
 * Get initial sidebar style ('modern' | 'light' | 'brand').
 * Defaults to 'light'.
 * @returns {'modern' | 'light' | 'brand'}
 */
export const getInitialSidebarStyle = () => {
  if (typeof window !== 'undefined' && window.localStorage) {
    const saved = localStorage.getItem('sidebar_style');
    if (saved && ['modern', 'light', 'brand'].includes(saved)) {
      return saved;
    }
  }
  return 'light';
};

/**
 * Apply sidebar style by updating document attribute, localStorage, and event listeners.
 * @param {'modern' | 'light' | 'brand'} style 
 * @param {{ persist?: boolean }} [options]
 */
export const applySidebarStyle = (style, { persist = true } = {}) => {
  if (typeof window === 'undefined') return;

  const validStyle = ['modern', 'light', 'brand'].includes(style) ? style : 'light';
  document.documentElement.setAttribute('data-sidebar-style', validStyle);

  if (persist) {
    try {
      localStorage.setItem('sidebar_style', validStyle);
    } catch (e) {
      console.error('Failed to save sidebar_style in localStorage', e);
    }
  }

  window.dispatchEvent(
    new CustomEvent(SIDEBAR_STYLE_CHANGE_EVENT, {
      detail: { sidebarStyle: validStyle }
    })
  );

  window.dispatchEvent(
    new CustomEvent(APPEARANCE_CHANGE_EVENT, {
      detail: { type: 'sidebarStyle', value: validStyle }
    })
  );
};

/**
 * Get initial compact sidebar state.
 * @returns {boolean}
 */
export const getInitialCompactSidebar = () => {
  if (typeof window !== 'undefined' && window.localStorage) {
    const saved = localStorage.getItem('compact_sidebar');
    if (saved !== null) {
      return saved === 'true';
    }
  }
  return false;
};

/**
 * Apply compact sidebar setting (immediately toggles compact mode & sets default startup state).
 * @param {boolean} isCompact 
 * @param {{ persist?: boolean }} [options]
 */
export const applyCompactSidebar = (isCompact, { persist = true } = {}) => {
  if (typeof window === 'undefined') return;

  const compact = Boolean(isCompact);
  if (persist) {
    try {
      localStorage.setItem('compact_sidebar', String(compact));
      // Also sync sidebar_expanded (compact means collapsed: isExpanded = false)
      localStorage.setItem('sidebar_expanded', JSON.stringify(!compact));
    } catch (e) {
      console.error('Failed to save compact_sidebar in localStorage', e);
    }
  }

  window.dispatchEvent(
    new CustomEvent(SIDEBAR_COMPACT_CHANGE_EVENT, {
      detail: { compact, isExpanded: !compact }
    })
  );

  window.dispatchEvent(
    new CustomEvent(APPEARANCE_CHANGE_EVENT, {
      detail: { type: 'compactSidebar', value: compact }
    })
  );
};

/**
 * ========================================================
 * 3. TYPOGRAPHY & FONT SIZE MANAGEMENT
 * ========================================================
 */

/**
 * Get initial font size ('small' | 'medium' | 'large').
 * Defaults to 'medium'.
 * @returns {'small' | 'medium' | 'large'}
 */
export const getInitialFontSize = () => {
  if (typeof window !== 'undefined' && window.localStorage) {
    const saved = localStorage.getItem('font_size');
    if (saved && ['small', 'medium', 'large'].includes(saved)) {
      return saved;
    }
  }
  return 'medium';
};

/**
 * Apply font size by updating html root font-size, attribute, and localStorage.
 * Small: 14px (compact data-dense layout)
 * Medium: 16px (standard default layout)
 * Large: 18px (high legibility layout)
 * @param {'small' | 'medium' | 'large'} size 
 * @param {{ persist?: boolean }} [options]
 */
export const applyFontSize = (size, { persist = true } = {}) => {
  if (typeof window === 'undefined') return;

  const validSize = ['small', 'medium', 'large'].includes(size) ? size : 'medium';
  const sizeMap = {
    small: '14px',
    medium: '16px',
    large: '18px'
  };

  const root = document.documentElement;
  root.setAttribute('data-font-size', validSize);
  root.style.fontSize = sizeMap[validSize];

  if (persist) {
    try {
      localStorage.setItem('font_size', validSize);
    } catch (e) {
      console.error('Failed to save font_size in localStorage', e);
    }
  }

  window.dispatchEvent(
    new CustomEvent(FONT_SIZE_CHANGE_EVENT, {
      detail: { fontSize: validSize, pixelSize: sizeMap[validSize] }
    })
  );

  window.dispatchEvent(
    new CustomEvent(APPEARANCE_CHANGE_EVENT, {
      detail: { type: 'fontSize', value: validSize }
    })
  );
};

/**
 * Get initial font family ('inter' | 'jakarta' | 'outfit' | 'roboto').
 * Defaults to 'inter'.
 * @returns {'inter' | 'jakarta' | 'outfit' | 'roboto'}
 */
export const getInitialFontFamily = () => {
  if (typeof window !== 'undefined' && window.localStorage) {
    const saved = localStorage.getItem('font_family');
    if (saved && ['inter', 'jakarta', 'outfit', 'roboto'].includes(saved)) {
      return saved;
    }
  }
  return 'inter';
};

/**
 * Apply font family by updating document attribute, CSS variable, and localStorage.
 * @param {'inter' | 'jakarta' | 'outfit' | 'roboto'} family 
 * @param {{ persist?: boolean }} [options]
 */
export const applyFontFamily = (family, { persist = true } = {}) => {
  if (typeof window === 'undefined') return;

  const validFamily = ['inter', 'jakarta', 'outfit', 'roboto'].includes(family) ? family : 'inter';
  const root = document.documentElement;
  root.setAttribute('data-font-family', validFamily);

  if (persist) {
    try {
      localStorage.setItem('font_family', validFamily);
    } catch (e) {
      console.error('Failed to save font_family in localStorage', e);
    }
  }

  window.dispatchEvent(
    new CustomEvent(FONT_FAMILY_CHANGE_EVENT, {
      detail: { fontFamily: validFamily }
    })
  );

  window.dispatchEvent(
    new CustomEvent(APPEARANCE_CHANGE_EVENT, {
      detail: { type: 'fontFamily', value: validFamily }
    })
  );
};

/**
 * ========================================================
 * 4. SYSTEM INITIALIZATION & EVENT LISTENERS
 * ========================================================
 */

let systemThemeCleanup = null;

/**
 * Initialize all appearance settings on application startup.
 */
export const initAppearance = () => {
  if (typeof window === 'undefined') return;

  // 1. Theme (preserve unset localStorage so server sync can populate fresh sessions)
  const theme = getInitialTheme();
  applyTheme(theme, { persist: hasStoredKey('theme') });

  // 2. Sidebar Style
  const sidebarStyle = getInitialSidebarStyle();
  applySidebarStyle(sidebarStyle, { persist: hasStoredKey('sidebar_style') });

  // 3. Compact Sidebar
  const isCompact = getInitialCompactSidebar();

  // 4. Font Size
  const fontSize = getInitialFontSize();
  applyFontSize(fontSize, { persist: hasStoredKey('font_size') });

  // 5. Font Family
  const fontFamily = getInitialFontFamily();
  applyFontFamily(fontFamily, { persist: hasStoredKey('font_family') });

  // 6. Branding (App Name, Logo, Favicon)
  applyBranding(getInitialBranding(), {
    persist: hasStoredKey('system_brand_name') || hasStoredKey('system_logo_url') || hasStoredKey('system_favicon_url')
  });

  // System theme OS change listener
  if (systemThemeCleanup) {
    systemThemeCleanup();
    systemThemeCleanup = null;
  }

  if (window.matchMedia) {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemThemeChange = () => {
      const currentStored = getInitialTheme();
      if (currentStored === 'system') {
        applyTheme('system', { persist: hasStoredKey('theme') });
      }
    };

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleSystemThemeChange);
      systemThemeCleanup = () => mediaQuery.removeEventListener('change', handleSystemThemeChange);
    } else if (mediaQuery.addListener) {
      mediaQuery.addListener(handleSystemThemeChange);
      systemThemeCleanup = () => mediaQuery.removeListener(handleSystemThemeChange);
    }
  }

  return { theme, sidebarStyle, isCompact, fontSize, fontFamily };
};

/**
 * Apply appearance and branding settings returned from the backend API.
 * Persists values to localStorage so subsequent page loads render immediately.
 * @param {Array<{ key?: string, setting_key?: string, value?: any, setting_value?: any }>} settingsList
 */
export const applyAppearanceFromServer = (settingsList) => {
  if (typeof window === 'undefined' || !Array.isArray(settingsList) || settingsList.length === 0) {
    return null;
  }

  const rawMap = {};
  settingsList.forEach((item) => {
    const key = item?.key || item?.setting_key;
    const val = item?.value !== undefined ? item.value : item?.setting_value;
    if (key && val !== undefined && val !== null) {
      rawMap[key] = val;
    }
  });

  const sidebarStyle = rawMap.sidebarStyle ?? rawMap.sidebar_style;
  if (sidebarStyle && ['modern', 'light', 'brand'].includes(sidebarStyle)) {
    applySidebarStyle(sidebarStyle);
  }

  const fontSize = rawMap.fontSize ?? rawMap.font_size;
  if (fontSize && ['small', 'medium', 'large'].includes(fontSize)) {
    applyFontSize(fontSize);
  }

  const fontFamily = rawMap.fontFamily ?? rawMap.font_family;
  if (fontFamily && ['inter', 'jakarta', 'outfit', 'roboto'].includes(fontFamily)) {
    applyFontFamily(fontFamily);
  }

  const theme = rawMap.theme;
  if (theme && ['light', 'dark', 'system'].includes(theme) && !hasStoredKey('theme')) {
    applyTheme(theme);
  }

  const rawCompact = rawMap.compactSidebar ?? rawMap.compact_sidebar;
  if (rawCompact !== undefined && !hasStoredKey('sidebar_expanded') && !hasStoredKey('compact_sidebar')) {
    const isCompact = rawCompact === true || rawCompact === 'true' || rawCompact === 1 || rawCompact === '1';
    applyCompactSidebar(isCompact);
  }

  const appName = rawMap.appName ?? rawMap.app_name ?? rawMap.siteName ?? rawMap.site_name;
  const logoUrl = rawMap.logoUrl ?? rawMap.logo_url;
  const faviconUrl = rawMap.faviconUrl ?? rawMap.favicon_url;
  if (appName !== undefined || logoUrl !== undefined || faviconUrl !== undefined) {
    applyBranding({
      appName: appName || '',
      logoUrl: logoUrl || '',
      faviconUrl: faviconUrl || '',
    });
  }

  return rawMap;
};

/**
 * Backward compatibility alias for initTheme.
 */
export const initTheme = () => {
  return initAppearance();
};

export const getInitialBranding = () => {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { appName: '', logoUrl: '', faviconUrl: '' };
  }
  return {
    appName: localStorage.getItem('system_brand_name') || '',
    logoUrl: localStorage.getItem('system_logo_url') || '',
    faviconUrl: localStorage.getItem('system_favicon_url') || '',
  };
};

export const applyBranding = ({ appName = '', logoUrl = '', faviconUrl = '' } = {}, { persist = true } = {}) => {
  if (typeof window === 'undefined') return;

  if (persist) {
    try {
      if (appName) localStorage.setItem('system_brand_name', appName);
      else localStorage.removeItem('system_brand_name');

      if (logoUrl) localStorage.setItem('system_logo_url', logoUrl);
      else localStorage.removeItem('system_logo_url');

      if (faviconUrl) localStorage.setItem('system_favicon_url', faviconUrl);
      else localStorage.removeItem('system_favicon_url');
    } catch {
      // Ignore storage errors
    }
  }

  if (faviconUrl) {
    let link = document.querySelector("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = faviconUrl;
  }

  window.dispatchEvent(
    new CustomEvent(BRANDING_CHANGE_EVENT, {
      detail: { appName, logoUrl, faviconUrl }
    })
  );
};

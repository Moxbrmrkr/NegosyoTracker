import React, { createContext, useContext, useEffect, useState } from 'react';

const ThemeContext = createContext(null);
const storageKey = 'negosyo-theme';
const valid = (value) => ['light', 'dark', 'system'].includes(value);
function savedPreference() {
  try {
    const value = localStorage.getItem(storageKey);
    return valid(value) ? value : 'system';
  } catch {
    return 'system';
  }
}

export function ThemeProvider({ children }) {
  const [preference, setPreference] = useState(savedPreference);
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  const theme = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const changed = (event) => setSystemDark(event.matches);
    const stored = (event) => {
      if (event.key === storageKey || event.key === null) setPreference(savedPreference());
    };
    media.addEventListener('change', changed);
    window.addEventListener('storage', stored);
    return () => {
      media.removeEventListener('change', changed);
      window.removeEventListener('storage', stored);
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#000000' : '#126b53');
  }, [theme]);
  function chooseTheme(value) {
    if (!valid(value)) return;
    setPreference(value);
    try {
      localStorage.setItem(storageKey, value);
    } catch {
      // Theme switching still works when browser storage is unavailable.
    }
  }
  return (
    <ThemeContext.Provider value={{ theme, preference, chooseTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

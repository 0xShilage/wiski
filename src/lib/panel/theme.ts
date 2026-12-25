/**
 * The panel's theme (2026-12-25): dark unless this browser chose light. A cookie, so the server
 * already draws the right one; it holds "claro" and nothing about the person.
 */
export const PANEL_THEME_COOKIE = '__Host-wf_painel';
export const PANEL_THEME_MAX_AGE = 60 * 60 * 24 * 365;
/** the phone's browser bar around the page, next to the panel's own top bar */
export const PANEL_THEME_BAR = { claro: '#fbf9fe', escuro: '#1b1225' } as const;

export const isLight = (value: string | undefined) => value === 'claro';
export const themeCookie = (light: boolean) =>
  `${PANEL_THEME_COOKIE}=${light ? 'claro' : ''}; Path=/; Max-Age=${light ? PANEL_THEME_MAX_AGE : 0}; Secure; SameSite=Lax`;

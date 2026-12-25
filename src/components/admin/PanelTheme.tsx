'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { IconMoon, IconSun } from '@/components/ui/icons';
import { PANEL_THEME_BAR, themeCookie } from '@/lib/panel/theme';

const Theme = createContext<{ light: boolean; setLight: (light: boolean) => void }>({
  light: false,
  setLight: () => {},
});

/**
 * The panel's <main>, in the theme this browser chose (2026-12-25). styles/panel-theme.css reads
 * `data-tema` from here, so the light one ends where the panel does: no page of the site has it.
 */
export function PanelTheme({ initial, children }: { initial: boolean; children: ReactNode }) {
  const [light, set] = useState(initial);
  const setLight = (next: boolean) => {
    set(next);
    document.cookie = themeCookie(next);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', PANEL_THEME_BAR[next ? 'claro' : 'escuro']);
  };
  return (
    <Theme value={{ light, setLight }}>
      <main id="conteudo" className="flex-1" data-tema={light ? 'claro' : undefined}>
        {children}
      </main>
    </Theme>
  );
}

export function ThemeSwitch() {
  const { light, setLight } = useContext(Theme);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={light}
      aria-label="Tema claro"
      className="wf-tema"
      onClick={() => setLight(!light)}
    >
      <IconMoon className="wf-ico" />
      <IconSun className="wf-ico" />
    </button>
  );
}

import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { PanelTheme } from '@/components/admin/PanelTheme';
import { isLight, PANEL_THEME_BAR, PANEL_THEME_COOKIE } from '@/lib/panel/theme';

export const metadata: Metadata = {
  title: { default: 'Painel', template: '%s · Painel · Wiski' },
  robots: { index: false, follow: false },
};

const light = async () => isLight((await cookies()).get(PANEL_THEME_COOKIE)?.value);

export async function generateViewport(): Promise<Viewport> {
  return (await light()) ? { themeColor: PANEL_THEME_BAR.claro, colorScheme: 'light' } : {};
}

/** Dashboard shell: no public header/footer (its own sidebar), in this browser's theme. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  return <PanelTheme initial={await light()}>{children}</PanelTheme>;
}

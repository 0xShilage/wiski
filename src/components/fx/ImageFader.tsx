'use client';

import { useEffect } from 'react';
import { LQIP_PATTERN } from '@/lib/media';

/**
 * Blur-up (2026-11-14): an image still on its way shows its tiny placeholder (MediaPicture's
 * `data-lqip`) and comes into focus when it arrives. The placeholder is the background of the
 * <img> itself — a CSS variable set through the CSSOM, which the CSP allows (inline style
 * attributes it doesn't) — so it can never change a box: the <picture> is left alone (2026-12-23:
 * it used to become a positioned box, and an image placed in the card outside it collapsed to a
 * height of 0). Images already loaded are left alone; new ones (client navigations, the
 * dashboard's too) are picked up by a MutationObserver. With reduced motion the image replaces the
 * placeholder at once (CSS).
 */
export function ImageFader() {
  useEffect(() => {
    const prepare = (root: ParentNode) => {
      for (const pic of root.querySelectorAll<HTMLElement>('picture[data-lqip]:not([data-lq])')) {
        pic.dataset.lq = '1';
        const lqip = pic.dataset.lqip ?? '';
        const img = pic.querySelector('img');
        if (!img || !LQIP_PATTERN.test(lqip)) continue;
        if (img.complete && img.naturalWidth > 0) continue; // already here: nothing to soften
        img.style.setProperty('--lq', `url("${lqip}")`);
        img.classList.add('is-pending');
        const done = () => {
          img.classList.replace('is-pending', 'is-arriving');
          // keep the placeholder until the image is painted and in focus, then drop it
          setTimeout(() => {
            img.classList.remove('is-arriving');
            img.style.removeProperty('--lq');
          }, 700);
        };
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
      }
    };
    prepare(document);
    const mo = new MutationObserver((records) => {
      for (const r of records)
        for (const n of r.addedNodes) if (n instanceof Element) prepare(n.parentNode ?? n);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);
  return null;
}

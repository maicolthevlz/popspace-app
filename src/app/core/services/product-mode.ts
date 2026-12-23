import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ProductMode {
  readonly demo = signal(sessionStorage.getItem('popspace.demo') === 'guatape');
  enter(): void {
    sessionStorage.setItem('popspace.demo', 'guatape');
    this.demo.set(true);
  }
  exit(): void {
    sessionStorage.removeItem('popspace.demo');
    this.demo.set(false);
  }
}

function xml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!,
  );
}

/** Local original artwork for spaces without an uploaded photo. */
export function spaceArtwork(title = 'Tu próximo plan', avatar = false): string {
  const initials =
    title
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || 'P';
  const svg = avatar
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><rect width="128" height="128" rx="64" fill="#f5dcc0"/><text x="64" y="80" text-anchor="middle" font-family="sans-serif" font-size="43" font-weight="600" fill="#895c37">${xml(initials)}</text></svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="650" viewBox="0 0 900 650"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#f6d8ad"/><stop offset="1" stop-color="#b58155"/></linearGradient></defs><rect width="900" height="650" fill="url(#g)"/><circle cx="760" cy="90" r="185" fill="#ffb778" opacity=".65"/><path d="M-50 490Q200 190 470 480T1000 420V700H-50" fill="#9d7458" opacity=".5"/><path d="M-70 620Q260 370 610 575T1000 520V700H-70" fill="#624e3b" opacity=".45"/><g stroke="#fff0d9" stroke-width="8" stroke-linecap="round"><path d="M680 125v40m65 15 25-25m-115 25-25-25"/></g><text x="48" y="75" font-family="sans-serif" font-size="24" letter-spacing="6" fill="#755235">POPSPACE</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

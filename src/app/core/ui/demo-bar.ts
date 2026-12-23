/**
 * FLOW DEMO BAR — port of the prototype's top navigation dots.
 * Demo-only affordance: it switches screens directly. It is shown
 * only inside the explicitly selected Guatapé demonstration so the flow can be
 * explored without appearing in personal spaces.
 */

import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { PopspaceStateService } from '../services/popspace-state.service';

interface FlowDot {
  route: string;
  label: string;
  live?: boolean;
}

@Component({
  selector: 'popspace-demo-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="demo-label">
      Demostración · Viaje a Guatapé<button (click)="exit()">Salir de la demo</button>
    </div>
    <nav class="bar" aria-label="Explorar la demostración">
      @for (dot of dots; track dot.route + (dot.live ? '-live' : '')) {
        <button
          class="dot"
          [title]="dot.label"
          [attr.aria-label]="dot.label"
          [attr.aria-current]="isActive(dot) ? 'step' : null"
          [style.background]="isActive(dot) ? accent() : 'rgba(248, 244, 234,.22)'"
          (click)="go(dot)"
        ></button>
      }
    </nav>
  `,
  styles: [
    `
      .demo-label {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 8px 14px;
        background: #29251e;
        color: #e6d5b9;
        font-size: 10px;
      }
      .demo-label button {
        font-size: 10px;
        color: #ffb47c;
        text-decoration: underline;
      }
      .bar {
        position: sticky;
        top: 0;
        z-index: 70;
        height: 30px;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        background: rgba(14, 13, 11, 0.94);
        backdrop-filter: blur(10px);
      }
      .dot {
        width: 20px;
        height: 8px;
        border-radius: 100px;
        transition: background 0.2s ease;
        border: 0;
        padding: 0;
        cursor: pointer;
      }
    `,
  ],
})
export class DemoBar {
  private readonly router = inject(Router);
  private readonly state = inject(PopspaceStateService);

  /** Prototype flow order, split the same way around the LIVE Mode dot. */
  protected readonly dots: FlowDot[] = [
    { route: '/', label: 'Inicio' },
    { route: '/crear', label: 'Crear' },
    { route: '/creado', label: 'QR' },
    { route: '/entrar', label: 'Invitado entra' },
    { route: '/sala', label: 'Sala' },
    { route: '/sala', label: 'Live Mode', live: true },
    { route: '/cierre', label: 'Cierre' },
    { route: '/congelado', label: 'Congelado' },
    { route: '/recap', label: 'Recap' },
    { route: '/finalizado', label: 'Finalizado' },
  ];

  protected readonly accent = this.state.accent;
  private readonly currentUrl = signal(this.router.url);

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationEnd) this.currentUrl.set(event.urlAfterRedirects);
    });
  }

  protected isActive(dot: FlowDot): boolean {
    const path = this.currentUrl().split('?')[0];
    if (dot.live) return path.startsWith('/sala') && this.state.live();
    return path === dot.route && (dot.route !== '/sala' || !this.state.live());
  }

  protected exit(): void {
    void this.router.navigate(['/']);
  }
  protected go(dot: FlowDot): void {
    if (dot.route === '/') {
      this.exit();
      return;
    }
    if (dot.route === '/sala') this.state.live.set(!!dot.live);
    else this.state.live.set(false);
    void this.router.navigate([dot.route], { queryParams: { demo: 'guatape' } });
  }
}

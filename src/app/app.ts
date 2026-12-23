/**
 * App root — the "phone shell" of the design: a 480px cream frame centered on a
 * dark stage, hosting the router outlet, bottom sheets and toast. Runtime accent
 * CSS variables come from the state palette; the very-urgent desaturation filter
 * (`roomFilter`) matches the prototype rule (room/closing only).
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  HostListener,
} from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { PopspaceStateService } from './core/services/popspace-state.service';
import { UiService } from './core/services/ui.service';
import { ProductMode } from './core/services/product-mode';
import { DemoBar } from './core/ui/demo-bar';
import { Toast } from './core/ui/toast';
import { SheetShell } from './core/ui/sheet/sheet';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, DemoBar, Toast, SheetShell],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly state = inject(PopspaceStateService);
  private readonly ui = inject(UiService);
  protected readonly mode = inject(ProductMode);

  /** Escape closes the bottom sheet first (a11y — keyboard escape hatch). */
  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.ui.sheetId() !== null) this.ui.dismissSheet();
  }

  protected readonly roomFilter = computed(() => {
    const onLifecycleScreen = this.url().startsWith('/sala') || this.url().startsWith('/cierre');
    return this.state.veryUrgent() && onLifecycleScreen ? 'saturate(.55)' : 'none';
  });

  private readonly url = signal(inject(Router).url);

  constructor() {
    const router = inject(Router);
    router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationEnd) this.url.set(event.urlAfterRedirects);
    });
  }
}

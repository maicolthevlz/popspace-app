import { Injectable, inject } from '@angular/core';
import { ProductMode } from './product-mode';
import { PopspaceStateService } from './popspace-state.service';
import { SpaceClient } from '../api/space-client';
import { UiService } from './ui.service';

@Injectable({ providedIn: 'root' })
export class DemoSession {
  readonly mode = inject(ProductMode);
  private readonly state = inject(PopspaceStateService);
  private readonly api = inject(SpaceClient);
  private readonly ui = inject(UiService);
  enter(): void {
    this.api.leave();
    this.ui.closeSheet();
    this.mode.enter();
    this.state.type.set('viaje');
    this.state.name.set('Viaje a Guatapé');
    this.state.emoji.set('🌴');
    this.state.guest.set('Mariana');
    this.state.live.set(false);
    this.state.secs.set(7 * 86400);
    this.state.total.set(7 * 86400);
  }
  exit(): void {
    this.mode.exit();
    this.state.live.set(false);
    this.ui.closeSheet();
  }
}

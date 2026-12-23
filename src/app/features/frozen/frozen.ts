import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { SpaceClient } from '../../core/api/space-client';
import { StudioClient } from '../../core/api/studio-client';
import { PopIcon } from '../../core/ui/pop-icon';
import { Photo } from '../../core/ui/photo';
import { PHOTOS } from '../../core/photos';
@Component({
  selector: 'app-frozen',
  imports: [PopIcon, Photo],
  templateUrl: './frozen.html',
  styleUrl: './frozen.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Frozen {
  private readonly router = inject(Router);
  protected readonly state = inject(PopspaceStateService);
  protected readonly api = inject(SpaceClient);
  protected readonly studio = inject(StudioClient);
  protected readonly photos = PHOTOS;
  protected readonly title = computed(() => this.api.space()?.title ?? this.state.name());
  protected readonly dates = computed(
    () =>
      this.studio.data().invitation?.dates ??
      (this.api.connected() ? 'Nuestra historia juntos' : '12 – 15 Jul 2025'),
  );
  protected readonly stats = computed(() => ({
    photos: this.api.connected() ? this.studio.data().gallery.length : 124,
    people: this.api.connected() ? this.api.members().length : 8,
    notes: this.api.connected() ? this.api.notes().length : 18,
  }));
  protected go(path: string): void {
    void this.router.navigate([path], {
      queryParams: this.api.connected() ? { code: this.api.shortCode() } : {},
    });
  }
  protected download(photosOnly = false): void {
    void this.studio.download(photosOnly);
  }
}

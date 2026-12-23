import { Component, DestroyRef, ElementRef, HostListener, ViewChild, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ExperienceClient } from '../api/experience-client';

@Component({
  selector: 'app-experience-tools', imports: [FormsModule],
  template: `
  @if (live.dialog(); as mode) {
    <div class="experience-overlay" (click)="close()">
      <section #panel class="experience-dialog" role="dialog" aria-modal="true" aria-labelledby="experience-title" tabindex="-1" (click)="$event.stopPropagation()">
        <button class="experience-x" aria-label="Cerrar" (click)="close()">×</button>
        <span class="experience-eyebrow">HECHO ENTRE TODOS</span>
        <h2 id="experience-title">{{ mode === 'poll' ? '¿Qué hacemos ahora?' : mode === 'place' ? 'Cada lugar, una historia' : mode === 'capsule' ? 'Una cita con el futuro' : 'Guárdalo para después' }}</h2>
        <form (ngSubmit)="save(mode)">
          @if (mode === 'poll') {
            <label>Pregunta<input name="question" [(ngModel)]="question" required minlength="3" maxlength="180" placeholder="Ej.: ¿A dónde vamos el sábado?" /></label>
            <label>Opciones · una por línea<textarea name="options" [(ngModel)]="options" required rows="4" placeholder="Una opción por línea"></textarea></label>
          }
          @if (mode === 'place') {
            <label>Nombre del lugar<input name="name" [(ngModel)]="name" required minlength="2" maxlength="100" /></label>
            <div class="experience-columns"><label>Tipo<select name="kind" [(ngModel)]="kind"><option value="plan">Plan</option><option value="encuentro">Punto de encuentro</option><option value="comida">Comida</option><option value="mirador">Mirador</option><option value="foto">Foto</option></select></label>
            <label>Hora<input name="time" type="time" [(ngModel)]="time" required /></label></div>
            <div class="experience-columns"><label>Latitud<input name="lat" type="number" step="any" min="-85" max="85" [(ngModel)]="lat" required /></label>
            <label>Longitud<input name="lng" type="number" step="any" min="-180" max="180" [(ngModel)]="lng" required /></label></div>
            <button type="button" class="experience-secondary" (click)="locate()">Usar mi ubicación</button>
            <label>Una historia para este lugar<textarea name="note" [(ngModel)]="note" maxlength="800" rows="3"></textarea></label>
          }
          @if (mode === 'capsule') {
            <p>Una vez sellada, la fecha queda fija. Nadie podrá abrir los aportes antes.</p>
            <label>Fecha y hora de apertura<input name="date" type="datetime-local" [(ngModel)]="date" required /></label>
            <p>Programa la apertura antes del cierre de tu espacio: {{ expiry() }}. La cápsula se elimina con el espacio.</p>
          }
          @if (mode === 'contribute') {
            <label>¿Qué quieres guardar?<select name="entryKind" [(ngModel)]="entryKind"><option value="fotos">Foto</option><option value="videos">Video</option><option value="audios">Audio</option><option value="mensajes">Mensaje secreto</option></select></label>
            @if (entryKind === 'mensajes') {
              <label>Para nuestro yo del futuro<textarea name="message" [(ngModel)]="message" required maxlength="4000" rows="5"></textarea></label>
            } @else {
              <label>Elige tu recuerdo<input type="file" [accept]="entryKind === 'fotos' ? 'image/jpeg,image/png,image/webp' : entryKind === 'videos' ? 'video/mp4,video/webm' : 'audio/mpeg,audio/ogg,audio/wav,audio/webm'" (change)="fileChange($event)" [required]="!file" /></label>
              @if (entryKind === 'audios') {
                <button type="button" class="experience-secondary" (click)="record()">{{ recording() ? '■ Terminar grabación' : '● Grabar nota de voz' }}</button>
                @if (file) { <p role="status">Audio listo: {{ file.name }}</p> }
              }
            }
          }
          @if (validation || live.error()) { <p class="experience-error" role="alert">{{ validation || live.error() }}</p> }
          <button type="submit" class="experience-submit" [disabled]="live.busy() || recording()">{{ live.busy() ? 'Guardando…' : mode === 'capsule' ? 'Sellar y programar' : 'Guardar con mi grupo' }} <span>→</span></button>
        </form>
      </section>
    </div>
  }`,
})
export class ExperienceTools {
  readonly live = inject(ExperienceClient);
  @ViewChild('panel') panel?: ElementRef<HTMLElement>;
  private previousFocus: HTMLElement | null = null;
  // RC 1.0: no sample trip in a real group's forms. The host writes the poll,
  // and a place has no position until they pick one.
  question = '';
  options = '';
  name = ''; kind = 'plan'; time = '09:00'; lat: number | null = null; lng: number | null = null; note = '';
  date = ''; entryKind = 'fotos'; message = ''; file: File | null = null; validation = '';
  readonly recording = signal(false);
  private recorder: MediaRecorder | null = null;
  private microphone: MediaStream | null = null;
  constructor() {
    inject(DestroyRef).onDestroy(() => { this.recorder?.stop(); this.microphone?.getTracks().forEach(t => t.stop()); });
    effect(() => { if (this.live.dialog()) { this.previousFocus = document.activeElement as HTMLElement; setTimeout(() => this.panel?.nativeElement.focus()); } });
  }
  @HostListener('document:keydown', ['$event'])
  key(event: KeyboardEvent): void {
    if (!this.live.dialog()) return;
    if (event.key === 'Escape') { event.stopPropagation(); this.close(); }
    if (event.key !== 'Tab') return;
    const nodes = this.panel?.nativeElement.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, textarea');
    if (!nodes?.length) return;
    const first = nodes[0], last = nodes[nodes.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === this.panel?.nativeElement)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
  close(): void { if (!this.live.busy()) { if (this.recording()) this.recorder?.stop(); this.microphone?.getTracks().forEach(t => t.stop()); this.live.dialog.set(null); this.validation = ''; this.previousFocus?.focus(); } }
  async record(): Promise<void> {
    if (this.recording()) { this.recorder?.stop(); return; }
    try {
      this.microphone = await navigator.mediaDevices.getUserMedia({audio: true});
      const mimeType = ['audio/webm', 'audio/ogg', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t));
      const recorder = new MediaRecorder(this.microphone, mimeType ? {mimeType} : undefined);
      const chunks: Blob[] = [];
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onstop = () => {
        this.file = new File(chunks, 'nota-de-voz.' + (recorder.mimeType.includes('mp4') ? 'm4a' : recorder.mimeType.includes('ogg') ? 'ogg' : 'webm'), {type: recorder.mimeType});
        this.recording.set(false); this.microphone?.getTracks().forEach(t => t.stop());
      };
      this.recorder = recorder; recorder.start(); this.recording.set(true);
    } catch { this.microphone?.getTracks().forEach(t => t.stop()); this.validation = 'No se pudo abrir el micrófono. Puedes elegir un archivo de audio.'; }
  }
  expiry(): string { return new Date(this.live.api.space()?.expires_at ?? '').toLocaleString('es-CO'); }
  fileChange(e: Event): void { this.file = (e.target as HTMLInputElement).files?.[0] ?? null; }
  locate(): void {
    if (!navigator.geolocation) { this.validation = 'Este navegador no comparte la ubicación. Escribe las coordenadas.'; return; }
    navigator.geolocation.getCurrentPosition(p => { this.lat = p.coords.latitude; this.lng = p.coords.longitude; }, () => { this.validation = 'No se pudo obtener tu ubicación. Puedes escribir las coordenadas.'; });
  }
  async save(mode: string): Promise<void> {
    this.validation = ''; let ok = false;
    if (mode === 'poll') {
      const options = this.options.split('\n').map(s => s.trim()).filter(Boolean);
      if (options.length < 2 || options.length > 6 || new Set(options).size !== options.length) { this.validation = 'Escribe entre 2 y 6 opciones diferentes.'; return; }
      if (this.question.trim().length < 3) { this.validation = 'Escribe la pregunta.'; return; }
      ok = await this.live.act('/poll', {question: this.question.trim(), options});
    }
    if (mode === 'place' && (this.lat === null || this.lng === null || !Number.isFinite(this.lat) || !Number.isFinite(this.lng))) { this.validation = 'Marca la ubicación con «Usar mi ubicación» o escribe las coordenadas.'; return; }
    if (mode === 'place') ok = await this.live.act('/places', {name: this.name.trim(), kind: this.kind, time: this.time, lat: this.lat, lng: this.lng, note: this.note});
    if (mode === 'capsule') {
      const d = new Date(this.date);
      if (!Number.isFinite(d.getTime())) { this.validation = 'Elige una fecha de apertura.'; return; }
      ok = await this.live.act('/capsule', {opens_at: d.toISOString()});
    }
    if (mode === 'contribute') {
      const form = new FormData(); form.append('kind', this.entryKind);
      if (this.entryKind === 'mensajes') form.append('text', this.message);
      else if (this.file) form.append('file', this.file);
      else { this.validation = 'Elige un archivo.'; return; }
      ok = await this.live.act('/capsule/entries', {}, form);
    }
    if (ok) { this.close(); this.message = ''; this.file = null; this.name = ''; }
  }
}

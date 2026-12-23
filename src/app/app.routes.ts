/**
 * POPSPACE routes — one route per prototype screen (`sc-if` sections).
 * All feature screens are lazy standalone components.
 */

import { CanActivateFn, Router, Routes } from '@angular/router';
import { inject } from '@angular/core';
import { SpaceClient } from './core/api/space-client';
import { ProductMode } from './core/services/product-mode';
import { SpaceLibrary } from './core/services/space-library';
import { PopspaceStateService } from './core/services/popspace-state.service';
import { DemoSession } from './core/services/demo-session';

const restoreExperienceRoom: CanActivateFn = async (route) => {
  const api = inject(SpaceClient),
    mode = inject(ProductMode),
    demo = inject(DemoSession),
    router = inject(Router);
  if (route.queryParamMap.get('demo') === 'guatape') {
    if (!mode.demo()) demo.enter();
    return true;
  }
  const code = route.queryParamMap.get('code');
  if (code) {
    demo.exit();
    if (!api.connected() || code !== api.shortCode()) {
      if (!(await api.setRoom(code)))
        return router.createUrlTree(['/entrar'], { queryParams: { code } });
    }
    return true;
  }
  if (mode.demo()) return true;
  const active = sessionStorage.getItem('popspace.active-code');
  if (active && (api.connected() || (await api.setRoom(active)))) return true;
  return router.createUrlTree(['/']);
};
const publicPage: CanActivateFn = (route) => {
  const demo = inject(DemoSession),
    mode = inject(ProductMode);
  if (route.queryParamMap.get('demo') === 'guatape') {
    if (!mode.demo()) demo.enter();
  } else {
    demo.exit();
    if (route.routeConfig?.path === 'crear') {
      const api = inject(SpaceClient),
        state = inject(PopspaceStateService),
        library = inject(SpaceLibrary);
      api.leave();
      state.name.set('');
      state.guest.set(library.alias());
      state.duration.set('7 días');
    }
  }
  return true;
};

export const routes: Routes = [
  {
    path: '',
    canActivate: [publicPage],
    loadComponent: () => import('./features/home/home').then((m) => m.Home),
    title: 'POPSPACE — Un espacio que existe solo mientras lo necesitas',
  },
  {
    path: 'crear',
    canActivate: [publicPage],
    loadComponent: () => import('./features/create/create').then((m) => m.Create),
    title: 'POPSPACE — Crear',
  },
  {
    path: 'creado',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/created/created').then((m) => m.Created),
    title: 'POPSPACE — Popspace creado',
  },
  {
    path: 'entrar',
    canActivate: [publicPage],
    loadComponent: () => import('./features/join/join').then((m) => m.Join),
    title: 'POPSPACE — Entra sin cuenta',
  },
  {
    path: 'escanear',
    canActivate: [publicPage],
    loadComponent: () => import('./features/scan/scan').then((m) => m.Scan),
    title: 'POPSPACE — Escanear',
  },
  {
    path: 'enlace',
    canActivate: [publicPage],
    loadComponent: () => import('./features/link/link').then((m) => m.Link),
    title: 'POPSPACE — Enlace',
  },
  {
    path: 'sala',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/room/room').then((m) => m.Room),
    title: 'POPSPACE — Sala',
  },
  // Pantallas de la dirección Editorial Scrapbook (referencias nov-2026).
  {
    path: 'personas',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/people/people').then((m) => m.People),
    title: 'POPSPACE — Personas',
  },
  {
    path: 'galeria',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/gallery/gallery').then((m) => m.Gallery),
    title: 'POPSPACE — Galería colectiva',
  },
  {
    path: 'plan',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/plan/plan').then((m) => m.Plan),
    title: 'POPSPACE — Plan Vivo',
  },
  {
    path: 'decisiones',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/decisions/decisions').then((m) => m.Decisions),
    title: 'POPSPACE — Decision Room',
  },
  {
    path: 'anfitrion',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/host/host').then((m) => m.Host),
    title: 'POPSPACE — Centro de anfitrión',
  },
  {
    path: 'invitar',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/host/invite').then((m) => m.Invite),
    title: 'POPSPACE — Invitar al espacio',
  },
  {
    path: 'participantes',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/host/participants').then((m) => m.Participants),
    title: 'POPSPACE — Participantes',
  },
  {
    path: 'popshot',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/popshot/popshot').then((m) => m.PopShot),
    title: 'POPSPACE — POPSHOT',
  },
  {
    path: 'poplive',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/poplive/poplive').then((m) => m.PopLive),
    title: 'POPSPACE — POPLIVE',
  },
  {
    path: 'en-vivo',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/room/live').then((m) => m.Live),
    title: 'POPSPACE — En vivo',
  },
  {
    path: 'popcapsule',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/popcapsule/popcapsule').then((m) => m.PopCapsule),
    title: 'POPSPACE — POPCAPSULE',
  },
  {
    path: 'popmap',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/popmap/popmap').then((m) => m.PopMap),
    title: 'POPSPACE — POPMAP',
  },
  {
    path: 'radar',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/radar/radar').then((m) => m.Radar),
    title: 'POPSPACE — POP RADAR',
  },
  {
    path: 'split',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/split/split').then((m) => m.Split),
    title: 'POPSPACE — POP SPLIT',
  },
  {
    path: 'memories',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/memories/memories').then((m) => m.Memories),
    title: 'POPSPACE — POP MEMORIES',
  },
  {
    path: 'cinema',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/cinema/cinema').then((m) => m.Cinema),
    title: 'POPSPACE — POP CINEMA',
  },
  {
    path: 'popplay',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/popplay/popplay').then((m) => m.PopPlay),
    title: 'POPSPACE — POPPLAY',
  },
  {
    path: 'cierre',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/closing/closing').then((m) => m.Closing),
    title: 'POPSPACE — Cierre',
  },
  {
    path: 'congelado',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/frozen/frozen').then((m) => m.Frozen),
    title: 'POPSPACE — Congelado',
  },
  {
    path: 'recap',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/recap/recap').then((m) => m.Recap),
    title: 'POPSPACE — Recap',
  },
  {
    path: 'finalizado',
    canActivate: [restoreExperienceRoom],
    loadComponent: () => import('./features/finished/finished').then((m) => m.Finished),
    title: 'POPSPACE — Finalizado',
  },
  {
    path: 'qr',
    canActivate: [publicPage],
    loadComponent: () => import('./features/qr-studio/qr-studio').then((m) => m.QrStudio),
    title: 'POPSPACE — Crear QR',
  },
  { path: '**', redirectTo: '' },
];

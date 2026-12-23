# Popspace (frontend)

Red social de **espacios temporales**: un grupo crea un espacio para un plan (un viaje, una
fiesta, un partido), lo usa mientras dura y, cuando termina, el espacio se cierra, deja un resumen
y desaparece.

Este repositorio contiene **solo el frontend** en Angular. El backend (FastAPI) es privado.

**[Descargar el APK beta](../../releases/latest)**: arranca en el modo demo "Viaje a Guatapé",
que funciona sin servidor.

| Inicio | Espacio en curso (demo) |
|---|---|
| ![Inicio](docs/screenshots/inicio.png) | ![Espacio](docs/screenshots/espacio.png) |

## Qué hace

- Ciclo de vida completo de un espacio: creación, invitación con enlace o QR, participación,
  colaboración, cierre, resumen y eliminación.
- Plan vivo con agenda, votaciones, tareas compartidas y galería colectiva.
- Presencia y chat en tiempo real por WebSocket.
- Módulos de experiencia: foto simultánea del grupo, cuentas compartidas, mapa de lugares, álbum
  colectivo y cápsula sorpresa.
- Modo demo completo con datos locales, para enseñar la app sin cuenta ni servidor.

## Stack

- **Angular 21** con componentes standalone, **signals** y sin Zone.js (zoneless).
- TypeScript estricto, SCSS propio y **ninguna librería de componentes**: toda la interfaz está
  hecha a mano siguiendo un prototipo de diseño.
- Rutas con carga diferida y guards que deciden entre sala real, demo o invitación.
- Cliente HTTP y WebSocket propio hacia una API REST (`/api`).
- **Vitest** para pruebas unitarias y **Playwright** para recorridos de extremo a extremo.

## Ejecutar

```bash
npm ci
npm start
# abre http://localhost:4200/?demo=guatape para el modo demo
```

Sin el backend, todo lo que no sea el modo demo mostrará errores de conexión. `proxy.conf.json`
redirige `/api` a `http://localhost:8000` cuando el backend está disponible.

## Pruebas

```bash
npx ng test --watch=false   # 97 pruebas en 21 archivos
```

## Créditos y licencia

Las fotos de muestra de Guatapé son imágenes generadas para el proyecto (ver
`public/photos/README.md`).

© 2026 Michael Velásquez. Código publicado como portafolio; todos los derechos reservados.

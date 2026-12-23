# e2e/ — Quality Gate POPSPACE (misión frontend, Bloque 006)

Suite E2E real en Chromium (Playwright) contra **servicios vivos**:
no mockea el backend, entra a una sala verdadera y verifica la verdad.

```
# 0) servicios previos (en otra terminal)
uvicorn app.main:app --reload --port 8000     # backend (backend/)
npm start -- --port 4300 --host 0.0.0.0         # frontend (frontend/) — proxy /api→8000

# 1) la suite
npm run e2e
```

| Spec | Qué certifica |
|---|---|
| `01_demo_intacto.mjs` | La demostración explícita `?demo=guatape` mantiene el recorrido de ejemplo |
| `02_sala_real_honesta.mjs` | En espacio real: 0 fingerprints demo + 9 estados honestos/REALES (kit, hojas Fotos/Actividad/Moments/Timer, PULSE vivo) |
| `03_invitaciones_bloqueb.mjs` | 2 navegadores: unión por `?inv=`, presencia server `2 en línea`, RETIRAR expulsa en vivo, REVOCAR muere el enlace |
| `08_product_app.mjs` | Inicio personal, demo permanente, barra exclusiva, creación, accesos persistidos, QR PNG/SVG y unión por destino, portadas propias, dos espacios, recuperación de red y tamaños móvil/escritorio. Ejecutar `npm run e2e:product`. |

Normas de la suite:
- **No hay datos esperados de contenido**: solo identidad visual (demo), linguaje honesto
  (real) y eventos del servidor — nunca depende de datos quemados por el equipo backend.
- Los tokens de invitación se capturan del HTTP (solo viajan ahí — nunca del DOM).
- Toda consola `error` o request fallido (no ERR_ABORTED en 204) hace fallar el spec.
- Screenshots en `.shots/` (gitignored) para diagnóstico.

Cobertura NO automatizada aquí (residente en pytest del backend): reglas de
invitaciones en BD, rate-limits 429, WebSocket 4403, expiración de espacio.

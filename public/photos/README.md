# Fotografías de Popspace

Recursos locales de muestra para las pantallas de las referencias. No necesitan URLs remotas ni credenciales en el frontend.

| Archivo | Escena |
|---|---|
| home-hero.png | Grupo de espaldas y Peñol, composición vertical de portada |
| guatape-cover.png | Vista panorámica del embalse y el Peñol |
| sunset-rock.png | Peñol al atardecer |
| group-backs.png | Grupo de espaldas al atardecer |
| group-selfie.png | Selfie del grupo; también sirve de fuente para los retratos encuadrados con CSS |
| kayak.png | Kayak en la represa |
| boat-friends.png | Amigos en lancha |
| town.png | Calle de Guatapé |
| food.png | Comida del viaje |
| dinner.png | Cena del grupo con luces cálidas |
| football.png | Partido de fútbol |

El catálogo está en `src/app/core/photos.ts`. Los encuadres de la interfaz se resuelven en `Photo`, mediante `object-fit`, posición y marcos. Las imágenes fueron generadas con imagegen integrado; los prompts y las escenas se documentan en `docs/design/studio-image-prompts.md`.

Las fotos y portadas reales que suben los participantes no se escriben en esta carpeta pública: las guarda el backend y el navegador las recibe mediante rutas autenticadas.

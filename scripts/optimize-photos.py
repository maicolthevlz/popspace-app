"""POPSPACE — convierte las fotografias del producto a WebP responsivo.

    cd frontend
    ..\\backend\\.venv\\Scripts\\python.exe scripts\\optimize-photos.py

Requiere Pillow (`pip install Pillow`). No es dependencia del backend ni del
frontend: es una herramienta que se ejecuta cuando entra arte nuevo.

Por que existe: las fotografias llegaron como PNG de ~2,7 MB cada una, 29,9 MB
en total. PNG es un formato SIN PERDIDA, pensado para captura de pantalla y
arte plano; aplicarlo a fotografias guarda cada grano de ruido como si fuera
informacion. El paquete JavaScript de la aplicacion transfiere 123 kB: una sola
portada pesaba veinticuatro veces la aplicacion entera. En un telefono con
datos moviles --cada POPSPACE se abre desde un enlace de WhatsApp-- esa es la
primera impresion real del producto.

Se generan tres anchos por fotografia para que el navegador baje solo el que
necesita (srcset en core/ui/photo.ts). El original no se toca: estas son copias
derivadas, y el PNG sigue siendo la fuente editable.
"""

from __future__ import annotations

import sys
from pathlib import Path

try:
    from PIL import Image
except ImportError:  # pragma: no cover - mensaje para quien ejecute esto a mano
    sys.exit("Falta Pillow. Instalar con:  pip install Pillow")

# El lienzo es una columna de telefono de 480 px (app.scss), asi que una foto a
# sangre nunca se pinta mas ancha: 640 cubre densidad 1, y 1024 cubre densidad
# 2, que es el caso comun. Se probo tambien un ancho de 1536 para densidad 3 y
# se retiro por dos razones: pesaba el doble que el de 1024 para una mejora que
# no se aprecia en 480 px, y `home-hero` solo mide 1122 px de ancho, asi que no
# podia generarlo — el srcset habria prometido un fichero inexistente.
#
# Con estos dos anchos TODAS las fotografias tienen el juego completo, que es
# lo que permite construir el srcset sin consultar ningun manifiesto.
WIDTHS = (640, 1024)

# 82 es el punto donde WebP deja de distinguirse del original en fotografia.
# Por encima crece el fichero sin ganancia visible; por debajo aparecen
# artefactos en los degradados, que aqui abundan (atardeceres, agua).
QUALITY = 82

PHOTOS = Path(__file__).resolve().parent.parent / "public" / "photos"


def main() -> int:
    sources = sorted(PHOTOS.glob("*.png"))
    if not sources:
        sys.exit(f"No hay PNG en {PHOTOS}")

    before = sum(p.stat().st_size for p in sources)
    produced: list[Path] = []

    for src in sources:
        with Image.open(src) as im:
            im = im.convert("RGB")
            for width in WIDTHS:
                if width > im.width:
                    continue
                height = round(im.height * width / im.width)
                out = PHOTOS / f"{src.stem}-{width}.webp"
                im.resize((width, height), Image.LANCZOS).save(
                    out, "WEBP", quality=QUALITY, method=6
                )
                produced.append(out)
                print(f"  {out.name:<34} {out.stat().st_size / 1024:7.0f} KB")

    after = sum(p.stat().st_size for p in produced)
    print()
    print(f"origen   : {len(sources):2d} PNG   {before / 1024 / 1024:6.1f} MB")
    print(f"generado : {len(produced):2d} WebP  {after / 1024 / 1024:6.1f} MB")
    print(f"reduccion: {(1 - after / before) * 100:.1f} %")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

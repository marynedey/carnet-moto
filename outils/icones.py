"""Fabrique les icônes de l'app à partir des dessins de icons/source/ (python3 outils/icones.py, avec Pillow).

Dessins : images carrées sur fond #121212, faites par une IA d'images (prompts dans le README).
- icon-* (« any ») : le dessin agrandi à 80 % de l'icône, coins arrondis transparents ;
- maskable-*, apple-touch-icon, raccourci-* : fond plein, le dessin tient dans le cercle de 76 % du milieu
  (Android découpe ces icônes en rond ou en carré arrondi : la zone sûre est un cercle de 80 %).
"""
import math
from pathlib import Path
from PIL import Image, ImageDraw

FOND = (18, 18, 18)
ICONES = Path(__file__).resolve().parent.parent / "icons"
SOURCES = ICONES / "source"


def dessin(nom):
    im = Image.open(SOURCES / f"{nom}.jpg").convert("RGB")
    masque = im.convert("L").point(lambda v: 255 if v > 45 else 0)
    return im, masque


def recadre(im, cote):
    """Carré de `cote` px centré sur l'image (complété par le fond s'il dépasse)."""
    w = im.width
    toile = Image.new("RGB", (max(w, int(cote)), max(w, int(cote))), FOND)
    toile.paste(im, ((toile.width - w) // 2, (toile.height - w) // 2))
    m = (toile.width - cote) / 2
    return toile.crop((round(m), round(m), round(m + cote), round(m + cote)))


def zone_ronde(im, masque, part=0.38):
    """Recadre pour que le point du dessin le plus loin du centre soit à `part` du côté."""
    c = im.width / 2
    px, w = masque.load(), im.width
    rayon = max(math.hypot(x - c, y - c) for y in range(0, w, 2) for x in range(0, w, 2) if px[x, y])
    return recadre(im, rayon / part)


def plein_cadre(im, masque, part=0.8):
    l, h, r, b = masque.getbbox()
    cote = max(r - l, b - h) / part
    cx, cy = (l + r) / 2, (h + b) / 2
    decale = Image.new("RGB", im.size, FOND)
    decale.paste(im, (round(im.width / 2 - cx), round(im.height / 2 - cy)))
    return recadre(decale, cote)


def arrondi(im, taille):
    im = im.resize((taille, taille), Image.LANCZOS).convert("RGBA")
    masque = Image.new("L", (taille * 4, taille * 4), 0)
    ImageDraw.Draw(masque).rounded_rectangle((0, 0, taille * 4 - 1, taille * 4 - 1), radius=int(taille * 4 * 0.22), fill=255)
    im.putalpha(masque.resize((taille, taille), Image.LANCZOS))
    return im


def main():
    app, m = dessin("app")
    cadre, rond = plein_cadre(app, m), zone_ronde(app, m)
    for t in (192, 512):
        arrondi(cadre, t).save(ICONES / f"icon-{t}.png")
        rond.resize((t, t), Image.LANCZOS).save(ICONES / f"maskable-{t}.png")
    rond.resize((180, 180), Image.LANCZOS).save(ICONES / "apple-touch-icon.png")
    for nom in ("plein", "graissage", "nettoyage", "pression"):
        im, m = dessin(nom)
        zone_ronde(im, m).resize((192, 192), Image.LANCZOS).save(ICONES / f"raccourci-{nom}.png")


if __name__ == "__main__":
    main()

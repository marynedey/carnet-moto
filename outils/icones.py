"""Dessine les icônes de l'app (python3 outils/icones.py, avec Pillow). Noir et rouge, dessin dans la zone sûre."""
import math
from pathlib import Path
from PIL import Image, ImageDraw

NOIR, ROUGE, BLANC = (18, 18, 18, 255), (229, 57, 53, 255), (242, 242, 242, 255)
S = 4  # suréchantillonnage
DOSSIER = Path(__file__).resolve().parent.parent / "icons"


def toile(taille, arrondi):
    n = taille * S
    img = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if arrondi:
        d.rounded_rectangle((0, 0, n - 1, n - 1), radius=int(n * 0.22), fill=NOIR)
    else:
        d.rectangle((0, 0, n, n), fill=NOIR)
    return img, d, n


def cercle(d, n, cx, cy, r, **k):
    d.ellipse(((cx - r) * n, (cy - r) * n, (cx + r) * n, (cy + r) * n), **k)


def roue(d, n, z=1.0):  # l'icône de l'app : un pneu rouge, la jante blanche
    cercle(d, n, .5, .5, .34 * z, fill=ROUGE)
    cercle(d, n, .5, .5, .22 * z, fill=NOIR)
    for i in range(5):
        a = math.pi / 2 + i * 2 * math.pi / 5
        d.line(((.5 * n, .5 * n), ((.5 + .2 * z * math.cos(a)) * n, (.5 - .2 * z * math.sin(a)) * n)), fill=BLANC, width=int(.035 * z * n))
    cercle(d, n, .5, .5, .06 * z, fill=BLANC)


def goutte(d, n, cx=.5, cy=.58, r=.17, couleur=ROUGE):
    cercle(d, n, cx, cy, r, fill=couleur)
    haut = cy - r * 2.05
    a = math.asin(r / (cy - haut))
    d.polygon([(cx * n, haut * n), ((cx - r * math.cos(a)) * n, (cy - r * math.sin(a)) * n), ((cx + r * math.cos(a)) * n, (cy - r * math.sin(a)) * n)], fill=couleur)


def etoile(d, n, cx, cy, r):
    p = []
    for i in range(8):
        a = i * math.pi / 4
        rr = r if i % 2 == 0 else r * .3
        p.append(((cx + rr * math.cos(a)) * n, (cy + rr * math.sin(a)) * n))
    d.polygon(p, fill=BLANC)


def pompe(d, n):
    d.rounded_rectangle((.30 * n, .28 * n, .58 * n, .74 * n), radius=int(.04 * n), fill=ROUGE)
    d.rounded_rectangle((.35 * n, .34 * n, .53 * n, .46 * n), radius=int(.02 * n), fill=BLANC)
    d.rectangle((.26 * n, .72 * n, .62 * n, .76 * n), fill=ROUGE)
    w = int(.035 * n)
    d.line(((.58 * n, .40 * n), (.66 * n, .40 * n), (.70 * n, .46 * n), (.70 * n, .64 * n)), fill=BLANC, width=w, joint="curve")
    cercle(d, n, .70, .64, .03, fill=BLANC)


def manometre(d, n):
    w = int(.06 * n)
    d.arc((.24 * n, .26 * n, .76 * n, .78 * n), start=150, end=390, fill=BLANC, width=w)
    a = math.radians(-35)
    d.line(((.5 * n, .52 * n), ((.5 + .2 * math.cos(a)) * n, (.52 + .2 * math.sin(a)) * n)), fill=ROUGE, width=int(.05 * n))
    cercle(d, n, .5, .52, .06, fill=ROUGE)
    d.rounded_rectangle((.40 * n, .68 * n, .60 * n, .74 * n), radius=int(.03 * n), fill=BLANC)


def enregistrer(img, taille, nom):
    img.resize((taille, taille), Image.LANCZOS).save(DOSSIER / nom)


def main():
    DOSSIER.mkdir(exist_ok=True)
    for t in (192, 512):
        img, d, n = toile(t, True); roue(d, n); enregistrer(img, t, f"icon-{t}.png")
        img, d, n = toile(t, False); roue(d, n, .8); enregistrer(img, t, f"maskable-{t}.png")
    img, d, n = toile(180, False); roue(d, n, .85); enregistrer(img, 180, "apple-touch-icon.png")
    dessins = {
        "plein": pompe,
        "graissage": lambda d, n: goutte(d, n),
        "nettoyage": lambda d, n: (goutte(d, n, .44, .6, .15), etoile(d, n, .66, .34, .09), etoile(d, n, .72, .56, .055)),
        "pression": manometre,
    }
    for nom, f in dessins.items():
        img, d, n = toile(192, False); f(d, n); enregistrer(img, 192, f"raccourci-{nom}.png")


if __name__ == "__main__":
    main()

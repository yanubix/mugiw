# À quel point : note de livraison

36 s, 1920 × 1080, 60 images/s, stéréo 48 kHz. Aucune image ni aucun son importé : tout sort de `src/` et de `scripts/generate-audio.py`.
Seuls éléments extérieurs : la police Archivo (licence OFL, `assets/fonts/`) et GSAP (`assets/vendor/`).

## Partis pris
- La question prise au mot : « à quel point je suis chaud » se mesure en degrés.
- Une seule bille du début à la fin : le point du « ? » devient glace, eau, fer, étoile, trou noir, puis le point final.
- À −273,15 °C rien ne bouge, ni la caméra, ni la légende, ni le grain. C'est voulu (`data-hold`).
- Le nombre est toujours dans la scène : réfracté par l'eau, éclairé par le fer, taché dans le Soleil, tordu par le trou noir.

## Vérifié
- `npx hyperframes check` : 0 erreur. Avertissements gardés : la toile WebGL touche les bords (plein cadre voulu),
  9 éléments dans un seul fichier (l'image est une fonction du temps, la découper n'aiderait pas).
- Son mesuré, pas écouté : environ −14 LUFS, silences réels à 23,95 s et 30,96 s.

## Chiffres
−273,15 °C zéro absolu · 1 538 °C fusion du fer · ≈ 5 500 °C photosphère · ≈ 15 millions °C cœur du Soleil ·
≈ 5 500 milliards °C plasma quark-gluon (ALICE, CERN, 2012) · 1,416784 × 10^32 température de Planck.

## Refaire
- Bande-son : `python3 scripts/generate-audio.py` (numpy, scipy, numba, pyloudnorm)
- Film : `scripts/render.sh`, ou un seul passage avec `ONLY="sun" scripts/render.sh`
- Textes des légendes : variables en tête de `index.html`

# À quel point — spec

GOAL:    on demande « montre à quel point t'es chaud » ; le film prend la question au mot et mesure la
         température, puis avoue que ce n'était que l'échauffement. Le spectateur sourit à la dernière ligne.
OUTPUT:  HyperFrames, 1920 x 1080, 60 fps, une seule toile WebGL2 + légendes DOM + son synthétisé
TIME:    36 s = 2160 images ; 120 BPM, 30 images par temps, 120 par mesure
HERO:    une bille, une seule, du point du « ? » (0:01) au point final (0:32). Elle change d'état, jamais d'identité.
LOOK:    un studio photo : un mur de couleur plate, un nombre imprimé dessus, la bille devant.
         La couleur du mur suit la température ; quand la bille émet sa propre lumière, le studio s'éteint.
         Archivo Black de 62 à 125 de chasse : le nombre remplit toujours la largeur (1728 px).
         Légendes : Archivo 600, 60 px, deux lignes maximum.

| t (s) | température | état de la bille | mur | légende |
|---|---|---|---|---|
| 0–2,5   | question | givrée, point du « ? » | glace #D6DFE3, encre #0E2430 | À quel point je suis chaud ? |
| 3–6     | −273,15 °C | givre, rien ne bouge (ni grain, ni caméra) | glace | Avant ton message. / Zéro absolu. Rien ne bouge. |
| 7–9     | 0 °C | le givre fond, glace claire puis eau, réfracte le nombre | bleu #2F9BD6 | Je lis. / La glace fond. |
| 10–12   | 100 °C | eau bouillante, bulles, vapeur | vermillon #FF4A26 | Je réfléchis. / L'eau bout. |
| 13–16   | 1 538 °C | fer en fusion, seule lumière de la pièce | studio éteint | Je code. / Le fer fond. |
| 16–20   | 5 500 °C | étoile ; le nombre est une tache solaire | surface | Je lance le rendu. / Surface du Soleil. |
| 20–23,5 | 15 000 000 °C | foule de protons | bleu corps noir #8EA6FF | Je peaufine. / Cœur du Soleil. |
| 24–27   | 5 500 000 000 000 °C | collision, traces de chambre à bulles | jaune #FFD800 | Je force un peu. / Record du CERN. |
| 27–31   | 141 678 400 000 … °C (33 chiffres) | trou noir qui avale le nombre | jaune | Ici, la physique s'arrête. |
| 31–36   | — | tombe et devient le point final | glace | Échauffement terminé. / Tu veux voir quoi, maintenant ? |

MOTION:  caméra expo.inOut 0,6 s ; montée du compteur exponentielle ; chute de la bille en vraie gravité.
         Zéro absolu = immobilité totale. L'agitation croît avec la température.
SEAMS:   onde de couleur partant de la bille ; la vapeur cache le changement d'eau en fer ; le fer éclate en étoile ;
         plongée dans la surface ; deux protons se percutent ; la feuille entière est aspirée dans le trou noir.
SOUND:   le filtre du synthé suit le thermomètre. Drop au Soleil (16 s). Silence avant la collision (23,5) et après le trou noir (31).
FACTS:   zéro absolu −273,15 °C ; fusion du fer 1 538 °C ; photosphère ≈ 5 500 °C ; cœur ≈ 15 M °C ;
         ALICE/CERN 2012 ≈ 5 500 milliards de degrés ; température de Planck 1,416784 × 10^32 K.
BANNED:  néon, orbes, vide bleu nuit, tout centré, fondu + glissement vers le haut, HUD décoratif, coins encadrés,
         stroboscope plein cadre (aucun flash de luminance globale répété).
QA:      1.8, 4.5, 8, 11, 14.5, 17.5, 21.5, 23.7, 25.5, 28.4, 29.8, 30.8, 33.5

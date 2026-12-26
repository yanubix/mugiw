# « Demande » — film de présentation, 58 s

GOAL : on comprend en moins d'une minute ce que Claude fait : tu écris une demande normale, elle devient la chose demandée.
OUTPUT : HyperFrames, 1920×1080, 60 i/s, 3 480 images. MP4 H.264 + AAC.
TIME : 120 BPM, 1 temps = 30 images, 1 mesure = 2 s. Table unique dans `src/config.js`, lue par l'image, les simulations et le son.

IDÉE : deux acteurs seulement. Un **champ de saisie blanc** (dos orange) et un **curseur orange**. Le champ devient raquette, planète, tirelire, instrument, puis le monde entier. Le curseur devient balle, lanceur, pièces, tête de lecture. Face blanche : c'est toi qui parles. Face orange : c'est Claude.

LOOK : jouets mats en 3D posés sur un sol uni. Une lumière haut-gauche (−0,52 ; 0,62 ; 1), ombres floutées saturées (jamais grises). Caméra longue focale 14°, inclinée de 17 à 24°, jusqu'à 58° dans la musique.
Sols : lilas #B9A6FF (accueil), bleu #2347F0 (jeu), rose #FF9DC2 (gravité), vert #0C6B4E (argent), jaune #FFC22E (musique). Blanc #FBFAF6, encre #1B1820, orange #F0562A réservé au curseur, au dos du champ et à ce qui compte.
Type : Bricolage Grotesque 800 en volume pour les messages, à plat au sol pour les légendes ; JetBrains Mono 700 pour la ligne de code.

MOTION : la lettre tombe et s'écrase (amorti 22/s) ; le champ se retourne en 30 images ; inondation de couleur en 42 images depuis le champ ; légendes tamponnées mot à mot (4 images d'écart), immobiles ensuite, retirées d'un coup.

PLANS (s) :
- 0–4,5 : « t'es qui ? » → le champ se retourne → « Claude. » → « fais-moi un jeu »
- 4,5–7 : les lettres deviennent des briques, le champ la raquette, le curseur la balle ; la balle traverse la raquette (vrai bug)
- 7–13 : « euh, ça passe à travers » → la ligne fautive, deux images de suite (596 puis 604, jamais 600), `===` devient `>=`, rembobinage
- 13–18 : la partie rejouée, 13 lettres cassées en 4 échanges, chaque choc est une note
- 18–31 : « explique-moi la gravité » → le canon de Newton : trois lancers intégrés avec la même gravité, le troisième est une orbite
- 31–40,5 : « il part où, mon argent ? » → 130 pièces de 10 € (exemple : 1 300 €), triées ; les abos à 90 € par mois font 1 080 € par an
- 40,5–50 : « mets de la musique » → séquenceur 16 × 8 : tout ce qu'on entend est une pastille à l'écran
- 50–54 : les quatre demandes vivent ensemble, sur la face d'un champ géant
- 54–58 : « À toi. », puis un champ vide et le curseur qui attend

SON : avant « mets de la musique », seulement les objets (touches, chocs accordés en la bémol pentatonique, pièces). À 42 s la grille joue. −14 LUFS, crête ≤ −1 dBTP.

EXACTITUDE : 640 + 310 + 140 + 120 + 90 = 1 300 ; 90 × 12 = 1 080 ; 1 080 / 640 = 1,69 (« plus d'un loyer et demi »). Le compteur affiche des mois jusqu'au douzième, puis « par an ». Côtes : Natural Earth 1:110m. Orbite : écart au retour < 0,001.

BANNED : fond noir, lueurs, particules décoratives, dégradés violets, cartes de verre, listes de fonctions, tableau de bord inventé, logo dans un coin, nom de version du modèle, donnée personnelle, titres qui dérivent.

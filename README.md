# Riviera Rush

[Play in English](https://arnaudjoakim.com/riviera-rush/) · [Jouer en français](https://arnaudjoakim.com/riviera-rush/fr/)

![Riviera Rush · Côte au coucher du soleil / Sunset coast](site/share.png)

## Race the coast

Start fourth. Beat three rivals over three laps of a fictional 1.44 km circuit. Cross the line first at 4.32 km to unlock the gold car. Your best time and paint unlock stay in this browser when storage is available.

Press **Enter** to start. Hold **↑** through the countdown. Use **← →** to turn, **↓** to brake, **P** to pause and **R** for a new race. Touch controls also work. At the first pass, take the indicated lane or brake to follow. Slow to about 180 km/h before the first left. If you run wide, follow the arrow back onto the asphalt. Brake before the last sequence of bends and use short steering inputs as the arrows change.

Each lap earns 1,000 points, with 500 more for a lap without contact or track exits. First place adds 1,000. A clean fourth earns 4,500 and keeps the car locked. Lose the first clean bonus, recover and win for 5,000 and the gold car. A perfect win earns 5,500.

## Course sur la côte

Partez en quatrième position. Devancez trois adversaires en trois tours d’un circuit fictif de 1,44 km. Franchissez la ligne en tête à 4,32 km pour débloquer la voiture dorée. Si le stockage est disponible, le navigateur conserve votre meilleur temps et la peinture débloquée.

Appuyez sur **Entrée** pour commencer. Maintenez **↑** pendant le compte à rebours. Utilisez **← →** pour tourner, **↓** pour freiner, **P** pour faire une pause et **R** pour recommencer. Vous pouvez aussi utiliser les commandes tactiles. Au premier dépassement, passez du côté indiqué ou freinez pour suivre votre adversaire. Ralentissez à environ 180 km/h avant le premier virage à gauche. En cas de sortie de piste, suivez la flèche pour revenir sur l’asphalte. Freinez avant les derniers virages et tournez par petites touches en suivant les flèches.

Chaque tour rapporte 1 000 points. Un tour sans contact ni sortie de piste en rapporte 500 de plus. Une victoire ajoute 1 000 points. Trois tours sans faute en quatrième place donnent 4 500 points et la voiture reste verrouillée. Perdez la première prime, revenez en piste et gagnez pour obtenir 5 000 points et la voiture dorée. Une victoire sans faute vaut 5 500 points.

## Development · Développement

The Canvas renderer projects the road, lighting and scenery using original AI-generated car and scenery images embedded in `assets.js`. No external race data. The site’s shared Pilot Light branding, fonts and footer remain outside this release. Analytics uses fixed action names and respects the footer choice and Global Privacy Control. It excludes steering inputs and scores.

Le moteur Canvas dessine la route, l’éclairage et le paysage à partir d’images originales de voitures et de décors générées par IA et intégrées dans `assets.js`. La course ne nécessite aucune donnée externe. L’identité visuelle Pilot Light, les polices et les styles du pied de page sont gérés par le site. Les statistiques utilisent des noms d’actions prédéfinis et respectent votre choix en pied de page ainsi que le signal Global Privacy Control. Les commandes de conduite et les scores en sont exclus.

Use Python 3.10+ and Node.js. Mount `site/` at `/riviera-rush/` on a local HTTP server and serve the portfolio’s shared files at `/brand/`. Test both URLs in Chrome with the keyboard and sound off. Run the checks below before a release.

Utilisez Python 3.10 ou une version ultérieure et Node.js. Sur un serveur HTTP local, faites correspondre `site/` à `/riviera-rush/` et servez les fichiers communs du site sous `/brand/`. Testez les deux pages dans Chrome au clavier, sans son. Lancez ces vérifications avant la publication.

```sh
python3 -I deploy.py check
python3 -I test_deploy.py
```

## Release and recovery · Publication et restauration

Keep existing commits. Commit each major change separately and group smaller changes by Toronto calendar day. Review the branch before merging. **Publish to InMotion** deploys only the six files in `files.json` from main. The first tested game revision is `4c18af9`. To restore its files on a recovery branch, run the command below. Rerun the checks, review the diff, commit and merge through the normal workflow. Compare all six HTTPS responses, drive a lap in both languages and verify restart. Stop on a conflict and reconcile the live revision before retrying.

Conservez l’historique. Validez chaque changement majeur séparément et regroupez les petits changements par jour, à l’heure de Toronto. Vérifiez la branche avant la fusion. **Publish to InMotion** publie uniquement les six fichiers de `files.json` à partir de la branche principale. La première version testée du jeu est `4c18af9`. Pour restaurer ses fichiers sur une branche de récupération, lancez la commande ci-dessous. Relancez les vérifications, examinez les différences, validez et fusionnez les changements selon le processus habituel. Comparez les six réponses HTTPS, faites un tour dans chaque langue et vérifiez le redémarrage. En cas de conflit, comparez les versions en ligne et dans Git avant de réessayer.

```sh
git restore --source=4c18af9 -- site/
```

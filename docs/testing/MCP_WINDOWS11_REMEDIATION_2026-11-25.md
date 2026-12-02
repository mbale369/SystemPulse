# MCP et préparation Windows 11 — corrections et tests du 25 novembre 2026

Suite de l'[audit du 24 novembre](MCP_WINDOWS11_AUDIT_2026-11-24.md), sur le
commit de référence `0ac3996` et les changements locaux autorisés par Kiunda.
Ce rapport distingue les corrections implémentées, les tests Linux exécutés et
la qualification Windows restante. Aucun commit, push, déploiement, configuration
de client IA ou installation de SystemPulse n'a été effectué par ce lot.

## Résultat livré

| Recommandation | Réalisation | Limite |
| --- | --- | --- |
| Fraîcheur MCP | Copie du snapshot vieillie avant projection ; cache inchangé | Test de non-régression sur âge et horodatage |
| Erreur d'outil inconnu | JSON-RPC `-32602`, erreurs métier conservées dans `isError` | Vérifié sur stdio réel |
| Initialisation lente | Collecteur créé et échantillonné dans le worker ; protocole disponible indépendamment | Backend non prêt = données indisponibles |
| Arrêt lent | Attente du worker plafonnée à 500 ms ; runtime Tokio arrêté avec délai de 200 ms | Un appel natif n'est pas annulé : le thread peut être détaché jusqu'à la fin du processus |
| Client lent | Admission globale espacée de 16 667 µs, en plus du quota de 30 appels métier/s ; échec d'écriture après 5 s ferme l'admission | Pas de plafond RAM mesuré ni de preuve de charge illimitée |
| Historique MCP | Les points les plus récents de la période sont rendus dans l'ordre chronologique | 1 200 points mémoire, maximum 500 par réponse ; aucun disque |
| Capteurs Windows | Aucune création/actualisation `sysinfo::Components` sous Windows ; température CPU Unsupported | Pas de prise en charge GPU/batterie/température Windows ajoutée |
| Capacités explicites | Politique exposée dans `get_collector_status.data.capabilities`, description GPU et message GUI Windows | Une capacité de backend n'atteste pas un capteur présent |
| Console GUI Windows | Sous-système Windows appliqué à la GUI release uniquement | Le MCP conserve son sous-système stdio ; PE Windows réel non produit ici |
| Assemblage | Script PowerShell natif + assembleur Python ; deux PE x64, notices Rust/npm, SHA-256, aucun écrasement | Testé sur fixtures PE ; build Windows natif requis |
| Installateur | Overlay NSIS optionnel par utilisateur, notices incluses par le script, pas d'autostart ni installation WebView2 implicite | Construction/installation/désinstallation Windows non exécutées |
| CI | Build frontend embarqué Linux/macOS, job Windows complet, tests MCP étendus et tests Python | Workflow manuel préparé, non lancé ; pas de release ni publication d'artefact |
| Documentation | Guide Windows, README desktop actualisé, matrice et plan V1 reliés aux preuves | Licence du projet et signature restent des décisions séparées |

Les interfaces existantes et les dix noms d'outils sont conservés. Le statut
collecteur conserve ses champs et ajoute `capabilities` avec son schéma de sortie.
Le backend Windows ne présente pas une zone thermique ACPI comme température CPU.
Le refus de persistance SQLite sans ACL native est conservé et reçoit un test
Windows dédié, non exécuté sur Linux.

## Vérifications réellement exécutées

Environnement Linux x86_64 ; Rust 1.99.1, Node 24.22.2, npm 11.19.1,
Python 3.14, rmcp 3.9.0 et sysinfo 0.40.1. Dépendances du projet inchangées,
sauf ajout du crate local platforms comme dépendance de test MCP dans Cargo.lock.
Deux jobs Cargo, mode offline pour les builds ; aucun sudo ou nettoyage de cache.

| Contrôle | Résultat |
| --- | --- |
| `sh scripts/check.sh` avec PATH rustup et Cargo offline | PASS : fmt, Clippy, tests/check headless ; fmt/Clippy/check desktop |
| Tests Rust headless | **38 PASS**, dont backend bloqué à l'initialisation et à l'échantillonnage, fraîcheur sans mutation du cache, processus fictifs opt-in, historique récent et recul d'horloge civile |
| Tests Rust headless en release optimisée | **38 PASS** ; première compilation optimisée en 1 min 50 s, puis contrôle ciblé après ajout du cas d'horloge |
| `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml --features custom-protocol --locked` | **6 PASS**, dont verrou exclusif, autorisations IPC, géométrie/DPI et régressions URL/glib |
| `npm run check`, `npm test`, `npm run build` | PASS ; trois fichiers de tests TypeScript, dont chemins Windows avec espaces, accents et UNC |
| `python3 -m unittest discover -s tests -p 'test*.py' -v` | **19 PASS** : installateur Linux, versions de sécurité, configurations Tauri fusionnées, assemblage et intégrité |
| `python3 scripts/test-mcp.py --extended` | PASS, **37,079 s** sur le passage consigné ; dix outils, confidentialité, paramètres, erreur protocole, curseur refusé, 8 appels en vol, ligne de 70 Kio, EOF/redémarrage |
| Compatibilité stdio | PASS : 2024-11-05, 2025-03-26, 2025-06-18 et 2025-11-25 ; demande 2026-07-28 négociée en 2025-11-25 |
| Schémas MCP | PASS : réponses des neuf outils autorisés validées par JSON Schema 2020-12 et copie textuelle identique ; module jsonschema déjà présent |
| Pression MCP | PASS : 270 appels, refus du quota observés, récupération après attente |
| Client non initialisé | PASS : sortie avec erreur dans le délai de test de 18 s, stdin maintenu ouvert |
| Client ne lisant plus stdout | PASS : terminaison dans le délai de test de 15 s ; aucune accumulation infinie observée dans ce scénario |
| MCP release Linux, suite étendue | PASS : mêmes scénarios de protocole, schémas, pression et arrêt, **36,835 s** ; le tri après recul d'horloge est également couvert par le test Rust optimisé |
| MCP release final après le correctif d'horloge | PASS : suite standard/compatibilité/schémas, **5,400 s** |
| Build Tauri natif Linux avec frontend embarqué | PASS : `tauri build --debug --no-bundle --ci -- --locked` ; aucun Vite requis au lancement |
| Tests navigateur isolés widget/dashboard | PASS : gestes vs clic, thèmes, clavier/focus, responsive, consentement MCP, préférences et sons bornés ; aucune requête externe/erreur JS observée |
| Tests d'assemblage Windows | PASS sur PE fictifs : refus ELF/ARM64/troncature/mauvais sous-système, modifications/ajouts, licences absentes ou hors package, identités non sûres, dossier existant |
| Configurations/CI | Schémas Tauri fusionnés valides ; YAML CI lu et déclenchement manuel vérifié |
| Intégrité glib | PASS : archive officielle, 121 fichiers d'origine, seules les deux lignes du rétroportage autorisé changées |
| Frontière headless | Graphe normal MCP inspecté : aucune dépendance Tauri/GTK/WebKit |
| `git diff --check`, syntaxe Python | PASS |

Les 34 avertissements du code tiers glib restent visibles ; le code tiers n'a
pas été reformatté pour les masquer. Aucun avertissement applicatif Clippy ignoré.

## Audits de dépendances

- `npm audit --json`, registre npm officiel : **0 vulnérabilité signalée**.
- cargo-audit **0.23.0**, outil officiel isolé dans `/tmp`, archive vérifiée contre
  le digest SHA-256 de l'asset GitHub avant exécution :
  `4f01c74ed84b2dffd0b1d37012a62cdf2a92c96e25bdf8eec7fcc0d4d3eb7811`.
- Base publique RustSec actualisée : **1 568 avis**, commit
  `b9b8a3c2cb1f2a3c76ab17a551193568c9f8b7a4`, date amont
  `2026-11-25T12:10:30+01:00`.
- Audit racine : **0 vulnérabilité signalée**, avertissement de maintenance
  `RUSTSEC-2026-0543` (chrono).
- Audit desktop, même base locale : **0 vulnérabilité signalée**, avertissements
  de maintenance `RUSTSEC-2026-0543` et `RUSTSEC-2024-0370` (proc-macro-error).
- Aucun avis ignoré. Les commandes utilisent `--no-yanked` : elles ne constituent
  pas un contrôle des versions retirées du registre. Le glib local est contrôlé
  séparément par comparaison à l'archive, pas couvert par le verdict registre.
- Gitleaks **8.30.1**, archive officielle SHA-256
  `551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb`,
  vérifiée avant exécution ; scan local avec `--redact=100`, sources et vendor
  inclus : **aucun secret détecté**, environ 2,66 Mo analysés. Les sorties de
  build et dépendances générées suivent les exclusions existantes du projet.

Les archives/outils et la base sont conservés dans `/tmp` ; aucune installation
globale, runtime système ou dépendance applicative remplacée. Ces contrôles
signalent les avis connus de la base consultée, pas l'absence de tout défaut.

## Essai natif Linux : limite précise

Une copie temporaire des deux exécutables a été préparée avec ses propres
répertoires XDG de données/configuration/cache. L'instance déjà ouverte par
l'utilisateur a été préservée. Le test AT-SPI a été renforcé avec `--pid` pour
cibler uniquement le processus de test.

La copie a démarré et le test a identifié sa capsule, mais le bus d'accessibilité
a répondu **« Sender is not authorized to send message »** ; les contrôles de
la webview n'étaient pas accessibles, puis la recherche du bouton a échoué.
**Le parcours natif n'est pas validé par ce passage.** La copie de test a été
arrêtée ; aucun contournement du bus ni manipulation de l'instance utilisateur.
Les tests navigateur restent une preuve du frontend, pas de la webview native.

## Échecs de vérification corrigés ou limites conservées

- Première commande npm lancée depuis la racine sans package.json : relancée
  depuis `apps/desktop`, puis contrôles réussis.
- Validation initiale des overlays Tauri seuls : un overlay ne contient pas
  l'identifiant requis d'une configuration complète. Le nouveau test fusionne
  base + plateforme + installateur avant validation ; les trois configurations
  effectives sont valides.
- Vite initialement bloqué par le sandbox (`listen EPERM`) : test local relancé
  avec l'autorisation d'exécution nécessaire, dans un navigateur isolé, puis PASS.
- Registre npm initialement inaccessible dans le sandbox : audit relancé avec
  l'accès réseau autorisé, puis PASS. Aucun lockfile modifié pour ces audits.
- PowerShell absent ici : pas de verdict d'exécution ou de parsing PowerShell
  local. Le job Windows inclut son parsing natif avant exécution du script.

## Reproduction

```sh
PATH="$HOME/.cargo/bin:$PATH" CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2 sh scripts/check.sh
PATH="$HOME/.cargo/bin:$PATH" CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2 \
  cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml --features custom-protocol --locked
python3 -m unittest discover -s tests -p 'test*.py' -v
python3 scripts/test-mcp.py --extended
cd apps/desktop
npm run check
npm test
npm run build
node tests/widget-browser.mjs
```

Le script navigateur requiert le Playwright/Chrome existant ou leurs variables
de chemin ; aucune installation automatique de navigateur. Le test de schémas
MCP indique explicitement SKIP si jsonschema manque ; il ne l'installe pas.

Sur Windows préparé et autorisé :

```powershell
pwsh -File scripts/build-windows.ps1
```

Ce script teste aussi le MCP release du dossier assemblé. L'option `-Installer`
prépare NSIS séparément, avec les notices tierces ; elle peut télécharger son
outillage de build et ne doit pas être utilisée sans l'autorisation correspondante.
Elle ne lance pas l'installateur et n'active pas WebView2/autostart implicitement.

Journaux Linux temporaires : `/tmp/systempulse-remediation-{check,mcp,python,browser,native-build,desktop-tests,native-ui}.log`.
Audits JSON : `/tmp/systempulse-remediation-{npm-audit,rust-audit,rust-desktop-audit}.json`.
Scan de secrets : `/tmp/systempulse-remediation-gitleaks.log`.
Les sorties ne contiennent pas de capture de métriques ou de noms de processus.

## Restant avant une distribution Windows annoncée comme validée

1. Exécution sur Windows 11 x64 MSVC : script complet, deux PE réels et notices
   provenant des graphes réellement résolus, puis test du MCP assemblé.
2. GUI réelle : WebView2, compte standard, espaces/accents, DPI, multi-écran,
   veille/reprise, données absentes, singleton, fermeture et sortie MCP.
3. Installateur : création NSIS, contrôle de contenu, installation/mise à jour/
   désinstallation dans un compte de test, données/préférences conservées.
4. Client IA réel choisi : configuration manuelle, appels et révocation vérifiés.
   Aucun compte fournisseur/clé ou changement global de client n'est implicite.
5. Licence du projet à choisir par Kiunda ; aucun fichier LICENSE inventé.
   Signature/réputation Windows et coût éventuel à décider séparément.

GPU/température CPU/batterie Windows, autostart Windows, intégration SQLite,
Windows ARM64/macOS, tests de panne matérielle, longue durée et pic RAM ne sont
pas déclarés validés. Aucun runner distant n'a été lancé et aucun poste Windows
n'a été utilisé. La V1 n'est donc pas annoncée prête pour Windows 11.

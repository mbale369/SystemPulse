# Audit MCP et portabilité Windows 11 — 24 novembre 2026

Ce rapport conserve l'état audité avant correction. La suite des travaux et les
preuves exécutées sont consignées dans
[MCP_WINDOWS11_REMEDIATION_2026-11-25.md](MCP_WINDOWS11_REMEDIATION_2026-11-25.md).

## Conclusion et périmètre

Référence auditée : commit `0ac39968223c5b48be5ca1c3db02ab3db3ceb5be`.
Analyse des sources, contrats, dépendances résolues disponibles localement,
tests Linux et documentation officielle. Aucun changement fonctionnel appliqué.

**Le MCP est fonctionnel dans les scénarios Linux exécutés. Le projet n'est pas
encore qualifié pour une distribution aux utilisateurs Windows 11.** Le socle
headless est séparé de Tauri, ce qui permet une qualification progressive.
Partager les sources pour expérimentation est différent de livrer une application
Windows installable et vérifiée. Aucun défaut P1 démontré dans ce périmètre ;
cela ne constitue pas un audit de sécurité exhaustif des dépendances.

Pas d'exécution Windows, de compilation croisée, de lancement de CI distante,
d'installation, de configuration de client IA, de publication ou de push.
Seule la cible Rust `x86_64-unknown-linux-gnu` est installée ici.

## Constats prioritaires

### P2 — Distribution Windows absente

- `apps/desktop/src-tauri/tauri.conf.json:23` : `bundle.active = false`.
- `scripts/install-user.py`, fonction `main` : garde Linux explicite,
  lanceurs `.desktop`, chemins `.local`, permissions POSIX.
- `apps/desktop/src-tauri/src/widget.rs:174` et suivantes : le MCP est recherché
  exclusivement à côté de l'exécutable desktop.
- Le build MCP produit son exécutable dans `target/{debug,release}` ; Tauri utilise
  un autre workspace et un autre répertoire de sortie. Aucun assemblage Windows
  ne réunit actuellement ces exécutables. Un build desktop seul ne suffit pas.

Impact : un ami ne dispose pas d'un parcours Windows reproductible et la
préparation MCP peut rester désactivée faute de binaire adjacent.
Correction proposée : premier livrable portable de test contenant les deux `.exe`,
frontend embarqué, documentation et empreintes ; puis installateur par utilisateur
NSIS/MSI avec WebView2, mises à jour et désinstallation qualifiées.
Ne pas copier les exécutables Linux sur Windows.

### P2 — Température CPU Windows filtrée systématiquement

`crates/platforms/src/lib.rs:135` : seuls les labels contenant `tctl`, `package`,
`cpu` ou `core` sont retenus. Le code Windows de **sysinfo 0.40.1** disponible
dans le registre Cargo local (`src/windows/component.rs:44`) nomme son composant
`Computer`. Il est donc exclu même si WMI fournit une valeur.

Impact : capsule et MCP ne disposent pas de température CPU via ce backend sous
Windows. Ne pas simplement accepter `Computer` comme température CPU : la source
est une zone thermique ACPI, pas une preuve de température du package CPU.
Correction : contrat de capteur par OS, provenance et type thermique explicites ;
laisser la température CPU indisponible tant que la source n'est pas qualifiée.
Test Windows requis sur matériel Intel et AMD, avec et sans capteur accessible.

### P2 — Initialisation et arrêt du MCP non bornés par les 15 secondes annoncées

`crates/mcp-server/src/main.rs:23` initialise et échantillonne avant le timeout
de négociation à la ligne 26. `SamplerGuard::drop`, `src/lib.rs:104`, attend
ensuite le worker avec `join()` sans délai.

Le backend Windows de sysinfo 0.40.1 utilise `IEnumWbemClassObject::Next` avec
`WBEM_INFINITE` (`src/windows/component.rs:269`). Une requête WMI bloquée peut donc
empêcher l'initialisation, ou empêcher la fin d'un échantillonnage puis l'arrêt
du serveur. Le timeout async ne borne pas cet appel synchrone.

Risque identifié statiquement ; aucun blocage WMI reproduit sur Windows ici.
Correction : acquisition Windows bornée ou isolation appropriée ; initialisation
hors boucle async, stratégie d'arrêt avec délai et test d'un backend bloqué.
Un simple timeout autour d'un thread ne permet pas d'annuler son appel natif.

### P2 — Deux âges différents dans les réponses MCP

`crates/mcp-server/src/lib.rs:212` et `:291` : l'enveloppe ajoute l'âge depuis
l'échantillonnage, mais les `Metric.age_ms` sérialisés restent ceux du snapshot.
Contrairement à l'IPC desktop, le MCP n'appelle pas `Snapshot::advance_age`.

Reproduction sur le transport réel : deux lectures mémoire à 400 ms d'intervalle,
même `observed_at_ms`, âge de l'enveloppe en hausse, âge interne inchangé.
Un client qui applique les mêmes règles de fraîcheur qu'au modèle partagé peut
sous-estimer l'âge réel, notamment des capteurs rafraîchis toutes les 15 secondes.
Le refus global après 10 secondes limite le problème sans harmoniser le contrat.
Correction : faire vieillir une copie du snapshot avant projection, sans modifier
le cache, ou formaliser et tester explicitement une composition des deux âges.

### P2 — Erreur d'outil inconnu classée comme erreur métier

`crates/mcp-server/src/lib.rs:179` puis `:355` : un nom inexistant est retourné
comme `result.isError = true`, au même titre qu'une collecte indisponible.
La spécification distingue l'outil introuvable (erreur de protocole) de l'échec
d'exécution d'un outil existant. Reproduction réelle confirmée.
Correction : erreur typée et conversion vers `ErrorData::invalid_params` pour
l'outil inconnu ; préserver `isError` pour les erreurs métier.
Tester aussi la classification des arguments incompatibles avec le schéma.

### P2 — CI insuffisante pour qualifier la livraison desktop

`.github/workflows/ci.yml:55` : la matrice desktop exécute Clippy et les tests
Rust, sans installation Node, sans build frontend ni `tauri build` de production.
Elle ne vérifie donc pas le frontend embarqué, l'assemblage avec le MCP,
l'installateur ou le lancement natif. Le job frontend distinct tourne sous Linux.
Le workflow est manuel : un push n'exécute pas automatiquement ces contrôles.

Correction : ajouter une preuve de build complet Windows avec lockfiles,
artefact assemblé et contrôles d'intégrité ; conserver ensuite un test réel
Windows 11. Un runner Windows Server ne qualifie pas WebView2 et l'usage bureau
sur Windows 11. Aucun workflow distant lancé pendant cet audit.

### P3 — Console Windows probable et documentation desktop ancienne

`apps/desktop/src-tauri/src/main.rs:1` : aucune configuration
`windows_subsystem = "windows"` pour la GUI release. Le sous-système console
par défaut peut afficher une console supplémentaire lors d'un lancement Explorer.
À vérifier sur le binaire final ; ne pas appliquer ce réglage au MCP stdio.

`apps/desktop/README.md` décrit encore trois commandes IPC et les anciennes
icônes. `docs/development/LOCAL_INSTALLATION.md` est un compte rendu historique
d'installation Linux, pas un guide Windows actuel. Préparer un guide distinct.

## Capacités réellement présentes

| Fonction | Implémentation | Conséquence Windows 11 |
| --- | --- | --- |
| CPU agrégé/par cœur et fréquence | sysinfo commun | À compiler et mesurer en natif ; warmup CPU prévu |
| RAM et swap | sysinfo commun | À comparer aux définitions Windows, pas uniquement aux chiffres Linux |
| Disques/capacité/compteurs | sysinfo commun, liste bornée à 64 | Permissions, volumes amovibles et fraîcheur à tester |
| Réseau | sysinfo commun | Collecté, mais aucun des dix outils MCP ne l'expose directement |
| Processus | sysinfo, top 100 CPU puis mémoire | MCP refuse par défaut ; opt-in local puis maximum 50 renvoyés |
| Température CPU | filtre des composants | Limite confirmée ci-dessus |
| GPU | supplément sysfs Linux seulement | Liste vide sous Windows ; ne prouve pas l'absence de GPU physique |
| Batterie | supplément sysfs Linux seulement | Liste vide sous Windows ; aucun outil MCP dédié |
| SMART/latence disque | Unsupported explicite | Pas de diagnostic matériel correspondant |
| Historique MCP | mémoire par session, 1 200 points | Environ une heure à cadence nominale de 3 s ; perdu au redémarrage |
| Lecture d'historique MCP | maximum 500 points, ordre ancien vers récent | La requête par défaut ne garantit pas les 500 points les plus récents |
| Historique SQLite | crate isolé, non branché | Persistance refusée hors Unix sans contrôle ACL ; garde-fou à préserver |
| Capsule/drag/DPI/multi-écran | API Tauri, tests de géométrie | Aucun rendu ou comportement Windows natif validé |
| Autostart | installateur Linux | Aucun parcours Windows implémenté |

Les trois outils santé/alertes/conseils retournent le même `HealthReport`.
Les conseils sont des règles déterministes, pas une IA embarquée. Le serveur
ne connaît ni les prix ni les clés d'un fournisseur IA.

## MCP : sécurité et limites

- Dix outils fixes en lecture seule, aucun shell, commande de contrôle,
  arrêt de processus, lecture arbitraire de fichiers ou port réseau du transport.
- Processus exclus par défaut ; noms nettoyés et tronqués, arguments non collectés.
  Les noms restent des entrées non fiables : le nettoyage ne prouve pas une
  résistance complète à l'injection de prompt côté modèle.
- Volumes anonymisés, aucun chemin de montage exposé par l'outil stockage.
- Paramètres stricts, objet requis, taille métier 4 Kio ; ligne stdio 64 Kio.
- Réponse structurée limitée à 256 Kio avant enveloppe JSON-RPC et duplication
  textuelle du SDK. Ce n'est donc pas une limite de 256 Kio sur le flux complet.
- 30 appels métier/s, historique borné, cache indépendant des requêtes.
  Le quota ne couvre pas `tools/list` ou les autres méthodes du SDK ; il ne prouve
  pas un plafond global de requêtes en vol ou de mémoire en cas de client lent.
  Pas de test de saturation ou de durée prolongée pendant cet audit.
- Pas d'authentification applicative stdio : le client qui lance le processus et
  les permissions OS forment la frontière. Ne pas exposer ce binaire via HTTP
  sans nouveau modèle de sécurité.
- Chaque client MCP lance son serveur et son collecteur. Le dashboard possède
  également son collecteur : les clients ne lisent pas directement le cache GUI.
  Fermer la GUI ou son switch ne révoque pas une configuration MCP copiée.
- Le client IA peut transmettre les résultats à son fournisseur ; l'interface
  prévient déjà l'utilisateur. Pas d'appel IA externe effectué pendant l'audit.
- La détection du binaire GUI vérifie `is_file()`, pas sa signature, son identité
  ou son bon fonctionnement. Protéger le répertoire et qualifier les artefacts.

## Vérifications exécutées ici

Environnement : Linux x86_64, Rust 1.99.1, Node 24.22.2, npm 11.19.1,
rmcp 3.9.0, sysinfo 0.40.1, Tauri Rust 2.12.5. Cargo hors PATH initialement ;
PATH complété avec l'installation rustup existante. Aucune dépendance installée.

| Vérification | Résultat |
| --- | --- |
| `sh scripts/check.sh` avec PATH Cargo et mode Cargo offline | PASS : fmt, Clippy, tests/check headless et fmt/Clippy/check desktop |
| `cargo build --workspace --locked` offline | PASS |
| Tests Rust headless | 31 tests réussis, aucun échec |
| `cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml` offline | 6 tests réussis, aucun échec |
| `npm run check`, `npm test`, `npm run build` | PASS ; trois fichiers de tests réussis |
| `python3 scripts/test-mcp.py` | PASS ; 10 outils, refus processus, paramètres hostiles, 8 requêtes en vol, ligne de 70 Kio, restart et EOF ; 3,354 s |
| Test stdio complémentaire : quatre versions 2024-11-05 à 2025-11-25 | PASS : négociation, réponses de neuf outils autorisés conformes aux outputSchema JSON Schema 2020-12 et copie textuelle identique |
| Demande protocole 2026-07-28 | Repli négocié vers 2025-11-25 ; pas de prise en charge native 2026 démontrée |
| Encodage TOML de chemins Windows avec espaces, accents et antislashs | Aller-retour JSON/TOML réussi ; pas de lancement Windows ni de client réel |
| Âges internes MCP et outil inconnu | Défauts reproduits décrits ci-dessus |

34 avertissements de compilation de la dépendance embarquée glib observés ;
les commandes restent en succès. Aucun contournement ni modification de vendor.
Le test complémentaire utilise le module `jsonschema` déjà installé et le
client stdio du script existant ; aucune valeur de télémétrie privée imprimée.
Son premier passage attendait à tort la négociation native 2026 : assertion
ajustée au repli observé, puis nouveau passage complet réussi.

Journaux temporaires : `/tmp/systempulse-audit-check.log`,
`/tmp/systempulse-audit-build.log`, `/tmp/systempulse-audit-desktop-tests.log`.
Script complémentaire : `/tmp/systempulse-audit-mcp.py` (artefact temporaire,
non ajouté aux dépendances ou aux vérifications obligatoires du projet).

Limites : pas de Windows/macOS, ARM64, client Codex/Claude réel, opt-in de noms
de processus réels, panne WMI, suspension native, profil de charge, audit CVE
actualisé, installation/désinstallation ni capture GUI pendant cet audit.

## Plan minimal avant partage Windows

1. Corriger les erreurs MCP de contrat et définir les capacités Windows annoncées.
2. Borner l'acquisition Windows et tester le démarrage sans température/WMI valide.
3. Compiler en natif Windows 11 x86_64 MSVC, assembler GUI + MCP avec frontend
   embarqué. Relever OS/build, architecture, toolchain, WebView2 et empreintes.
4. Exécuter les contrôles headless, le test stdio et les tests frontend/desktop
   puis lancer l'artefact final sans serveur Vite ni privilèges administrateur.
5. Tester un compte avec espaces/accents dans son chemin, échelles 100/150/200 %,
   deux écrans, écran débranché, veille/reprise, ouverture répétée, fermeture de
   la capsule, fermeture de la GUI et EOF du MCP. Tester CPU/RAM contre une
   référence OS en tenant compte des fenêtres d'échantillonnage.
6. Configurer manuellement un client MCP avec le chemin absolu du `.exe`,
   processus désactivés. Vérifier les dix outils, redémarrage du client,
   suppression/désactivation de configuration et absence de connexion implicite.
7. Qualifier séparément installation/mise à jour/désinstallation, données et
   préférences conservées, option d'autostart visible et désactivable.
8. Décider de la licence du projet avant distribution élargie. Préserver les
   licences des composants embarqués. Évaluer signature/réputation Windows et
   politiques SmartScreen/Smart App Control ; ne pas demander de désactiver
   globalement les protections pour faire fonctionner un prototype.

Pour compiler : Rust MSVC et outils C++/SDK Windows ; Node/npm servent au build
frontend. Pour utiliser un artefact assemblé : Rust et Node ne doivent pas être
nécessaires ; WebView2 reste le runtime de la GUI. Le MCP headless n'utilise pas
WebView2. Windows ARM64 demanderait une qualification et des artefacts distincts.

Exemple de séquence PowerShell de qualification, à exécuter après préparation
autorisée de l'environnement (toute commande doit être contrôlée pour son code
de sortie ; PowerShell ne s'arrête pas toujours sur un échec de programme natif) :

```powershell
rustc --version
node --version
cargo fmt --all -- --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
cargo build --workspace --locked
python scripts/test-mcp.py
Set-Location apps/desktop
npm ci
npm run check
npm test
npm run build
cargo test --locked --manifest-path src-tauri/Cargo.toml
cargo clippy --all-targets --locked --manifest-path src-tauri/Cargo.toml -- -D warnings
npm run tauri -- build --no-bundle --ci -- --locked
```

Cette séquence ne copie pas encore le MCP à côté de la GUI et ne fabrique pas
d'installateur. Un build debug et `cargo check` ne remplacent pas ce build final.

## Sources consultées

Sources locales : modules MCP, platforms, collector, core, alerts, history,
desktop Rust/TypeScript, tests, scripts, lockfiles, CI et documents de sécurité,
architecture et qualification. Pour sysinfo/rmcp, sources exactes résolues du
registre Cargo local ; la page docs.rs versionnée n'a pas été accessible via
le lecteur web. Aucun comportement Windows déclaré comme exécuté sur cette base.

Documentation officielle ouverte le 24 novembre 2026 (pages évolutives, pas de
date de publication établie pour les guides Tauri) :

- [MCP stdio, version 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) : flux UTF-8, lignes JSON-RPC, stdout réservé au protocole.
- [MCP tools, version 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) : schémas et distinction erreurs de protocole/exécution.
- [Prérequis Tauri](https://tauri.app/start/prerequisites/) : MSVC/outils C++ et WebView2 sous Windows.
- [Distribution Windows Tauri](https://tauri.app/distribute/windows-installer/) : NSIS/MSI et stratégies WebView2.
- [Signature Windows Tauri](https://tauri.app/distribute/sign/windows/) : signature et restrictions des systèmes de confiance Windows.

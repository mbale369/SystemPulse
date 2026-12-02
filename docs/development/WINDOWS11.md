# SystemPulse — Windows 11 x64, version de test

Cette version est en cours de qualification. Une compilation CI Windows Server
ne valide pas l'usage sur un poste Windows 11. Consulter les rapports de tests
pour distinguer les résultats réellement exécutés des vérifications restantes.

## Utilisation d'un dossier portable préparé

1. Recevoir le dossier complet, pas uniquement la GUI. Il doit contenir
   `systempulse-desktop.exe`, `systempulse-mcp.exe`, les notices et `SHA256SUMS.json`.
2. Vérifier l'origine et les empreintes avant tout lancement. Le fichier de
   sommes détecte une modification ; il ne remplace pas une signature authentifiée.
3. Vérifier la présence du runtime Microsoft Edge WebView2. La GUI l'utilise ;
   le MCP peut fonctionner sans lui. Aucun Rust, Node ou serveur Vite n'est requis
   pour utiliser les exécutables finaux. Ne pas désactiver les protections Windows
   si une politique de confiance empêche leur exécution.
4. Placer le dossier dans un répertoire de votre compte protégé contre les
   modifications d'autres utilisateurs. Lancer `systempulse-desktop.exe` pour la
   capsule ou `systempulse-desktop.exe --dashboard` pour afficher aussi le tableau.
5. Aucun agent IA, autostart, service ou accès administrateur n'est activé par
   ces exécutables. Le dossier portable n'installe pas de raccourci système.

CPU/RAM/disques/réseau et processus reposent sur sysinfo ; à comparer aux
définitions et fenêtres d'échantillonnage Windows. **Température CPU, GPU et
batterie sont indisponibles dans ce backend Windows.** Une zone thermique ACPI
n'est pas présentée comme température CPU. SMART et latence restent indisponibles.
Le MCP expose la politique dans `get_collector_status.data.capabilities`.
L'historique MCP est en mémoire par session ; aucune base SQLite persistante
Windows n'est ouverte sans qualification ACL native.

## Connexion MCP facultative

La GUI prépare une configuration à copier et ne modifie aucun client. Les deux
exécutables doivent rester côte à côte. Le client lance le MCP indépendant de
la GUI ; fermer la GUI n'arrête pas le serveur lancé par le client.
Par défaut, les noms de processus ne sont pas partagés. Le client IA peut envoyer
les mesures à son fournisseur : relire sa politique avant de le configurer.

Exemple TOML, remplacer le chemin par le chemin absolu réel :

```toml
[mcp_servers.systempulse]
command = 'C:\Users\Votre Nom\SystemPulse\systempulse-mcp.exe'
args = []
```

Pour un client utilisant une configuration JSON `mcpServers` :

```json
{"mcpServers":{"systempulse":{"command":"C:\\Users\\Votre Nom\\SystemPulse\\systempulse-mcp.exe","args":[]}}}
```

Ce sont des fragments de configuration, pas une validation de toutes les versions
de clients. Conserver les réglages existants et suivre le format du client utilisé.
Pour révoquer l'accès, désactiver le serveur dans ce client et arrêter son processus.
Le switch de préparation dans SystemPulse n'efface pas une configuration copiée.

## Compilation native pour les développeurs

Prérequis à préparer explicitement : Windows x64, Rust MSVC stable défini par le
projet, Microsoft C++ Build Tools et Windows SDK, Node 24 compatible avec le
lockfile, npm, Python 3.11+ et PowerShell 7. Ne pas installer avec sudo.
Utiliser une machine de test et vérifier le budget RAM/disque avant un build
release Tauri ; deux jobs Cargo sont configurés par le script.

Depuis le dépôt :

```powershell
pwsh -File scripts/build-windows.ps1
```

Le script contrôle les codes de sortie des programmes natifs, construit et teste
les deux workspaces, teste le MCP debug, compile la GUI avec frontend embarqué,
assemble les exécutables release et teste le MCP assemblé. `npm ci` utilise
les dépendances verrouillées ; `-SkipNpmCi` réutilise une installation existante.
Il ne démarre pas la GUI et ne configure pas de client. Aucun dossier de sortie
existant n'est remplacé. Les métadonnées Cargo à côté du dossier final contiennent
des chemins de build locaux : **ne pas les distribuer**. Elles servent à conserver
les licences tierces, copiées dans le dossier portable sans les chemins sources.

Les PE sont contrôlés : x86_64, GUI sans console (sous-système 2), MCP console
pour stdio (sous-système 3). Les exécutables Linux et ARM64 sont refusés.

Option installateur à qualifier séparément :

```powershell
pwsh -File scripts/build-windows.ps1 -Installer
```

Cette option peut télécharger l'outillage de construction NSIS de Tauri ; obtenir
l'accord nécessaire avant de l'utiliser dans un nouvel environnement. Elle produit
un installateur par utilisateur, sans le lancer et sans autostart. Le MCP est inclus
comme ressource adjacente. WebView2 doit être présent : son installation automatique
est désactivée afin d'éviter une installation réseau implicite. L'installateur NSIS
reste expérimental tant qu'installation, mise à jour et désinstallation Windows
n'ont pas été exécutées. Le dossier portable conserve les notices tierces ; vérifier
également leur inclusion dans toute livraison d'installateur.

## Qualification Windows 11 à consigner

- Relever version/build Windows, architecture, WebView2, rustc, Node/npm et SHA-256.
- Exécuter le script depuis un chemin contenant espaces et accents, compte standard.
- Lancer l'artefact final hors dépôt, sans Vite ; vérifier capsule/dashboard,
  agrandissement/repli, clavier, thèmes, drag, masquer/réafficher et arrêt normal.
- Vérifier échelles 100/150/200 %, deux écrans, débranchement d'écran et veille/reprise.
- Comparer CPU/RAM/disques aux références OS ; tester capteurs absents et réseau coupé.
- Tester deux lancements simultanés, sortie MCP sur EOF, client lent et redémarrage.
- Connecter manuellement le client IA choisi ; conserver noms de processus désactivés.
- Sur compte de test, vérifier mise à jour/désinstallation sans perte des préférences
  et sans toucher aux clients IA. L'autostart Windows n'est pas activé par défaut.
- Contrôler signature et restrictions SmartScreen/Smart App Control. Aucun achat de
  certificat ou service de signature n'est effectué par le projet.

La licence SystemPulse reste à choisir par son propriétaire ; aucune nouvelle
licence n'est accordée par ce guide. Les licences des composants tiers sont
préservées. Ne pas annoncer une release Windows validée avant ces preuves.

Sources : [prérequis Tauri](https://tauri.app/start/prerequisites/),
[distribution Windows](https://tauri.app/distribute/windows-installer/),
[signature Windows](https://tauri.app/distribute/sign/windows/).

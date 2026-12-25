# Installation et travail local

## Rust

Source officielle : https://rust-lang.org/tools/install/ . Vérifier le script
https://sh.rustup.rs avant exécution ; installation par utilisateur via rustup,
profil minimal, stable, rustfmt, Clippy et rust-analyzer. Aucun sudo nécessaire.
L'installation de cette phase utilise `--no-modify-path` :

```sh
. "$HOME/.cargo/env"
cd /home/kiunda/All_Projet/SystemPulse
rustup show
sh scripts/check.sh
cargo run -p systempulse-cli --locked
cargo run -p systempulse-mcp-server --locked
```

Le CLI écrit un relevé JSON par ligne. Le serveur MCP attend un client sur
stdin/stdout et s'arrête après 15 s si aucun ne se connecte.
Ouvrir ce dossier dans un éditeur existant ; configurer rust-analyzer depuis
`~/.cargo/bin/rust-analyzer` si l'éditeur le prend en charge.

## Prérequis desktop (à installer dans un terminal autorisé)

Documentation officielle vérifiée le 4 novembre 2026 :
https://v2.tauri.app/start/prerequisites/ . Sur cette machine, seuls les paquets
suivants manquaient ; apt résout aussi leurs dépendances transitives :

```sh
sudo apt-get install --no-install-recommends libwebkit2gtk-4.1-dev libxdo-dev libayatana-appindicator3-dev
```

Ne pas installer une seconde distribution Node : Node 24.22.2 et npm 11.19.1
sont déjà disponibles. Tauri CLI et Vite sont des dépendances locales de
`apps/desktop` (voir `package-lock.json`), pas des installations globales.

## Application desktop

```sh
cd apps/desktop
npm install          # première fois seulement
npm run check        # tsc --noEmit
npm test             # tests du modèle TypeScript
npm run build
cd src-tauri && cargo check
```

`src-tauri` est un workspace Cargo séparé : la compilation Tauri n'impose pas
WebKit/GTK au socle headless.

### Lancer l'application pour voir le rendu

```sh
cd /home/kiunda/All_Projet/SystemPulse/apps/desktop
export PATH="$HOME/.cargo/bin:$PATH"   # rustup a été installé avec --no-modify-path
npm run tauri dev
```

Cette commande démarre Vite sur `127.0.0.1:1420`, compile le binaire Rust puis
ouvre la fenêtre native **SystemPulse**. Fermer la fenêtre ou `Ctrl+C` arrête
les deux processus. Un premier lancement peut prendre 1 à 2 minutes
(compilation de Tauri/WebKit) ; les suivants sont quasi instantanés.

**Important :** `cargo` n'est pas dans le `PATH` par défaut de cette machine
(rustup a été installé avec `--no-modify-path`). Sans
`export PATH="$HOME/.cargo/bin:$PATH"`, `npm run tauri dev` échoue avec
`failed to run cargo metadata ... No such file or directory`. La même variable
est nécessaire pour `cargo check`, `cargo test`, `sh scripts/check.sh`.

Alternative pour ne voir que l'interface web (données de démonstration) :

```sh
cd /home/kiunda/All_Projet/SystemPulse/apps/desktop
npm run dev      # puis ouvrir http://127.0.0.1:1420
```

Ce mode n'utilise ni Tauri ni le collecteur réel : il affiche des fixtures
marquées **DÉMONSTRATION**.

Pour un binaire autonome (sans serveur Vite) :

```sh
cd /home/kiunda/All_Projet/SystemPulse/apps/desktop
npm run build                                   # remplit dist/
cd src-tauri
cargo build --release
./target/release/systempulse-desktop
```

La fenêtre a été ouverte et vérifiée sur cette machine (Wayland/GNOME). Le
packaging (`.deb`, AppImage) et le démarrage sur Windows/macOS restent non
qualifiés.

## Connecter un assistant IA

SystemPulse contient un serveur MCP (Model Context Protocol) : il permet à un assistant
de lire vos mesures, sans rien pouvoir modifier.

1. Dans SystemPulse, ouvrir **Intégration IA** et activer **Préparer la connexion MCP**.
2. Choisir Codex ou Claude, puis **Copier la configuration**.
3. La coller dans les réglages de l'assistant.

Les noms des applications ne sont pas partagés par défaut. L'assistant peut envoyer les
mesures à son fournisseur ; pour arrêter, retirer la configuration dans l'assistant.

## Installer depuis les sources (Linux, sans sudo)

```sh
python3 scripts/build-installer.py
python3 scripts/install-user.py
```

## Pour venir de Python

- Cargo.toml décrit les packages ; Cargo.lock fixe la résolution des dépendances.
- Un workspace partage toolchain, verrouillage et compilation entre crates.
- Une bibliothèque expose lib.rs ; un exécutable démarre dans main.rs.
- `cargo check` vérifie les types sans générer l'exécutable final ; `cargo test`
  compile et exécute les tests. rustfmt formate ; Clippy relève des problèmes.
- Ownership et emprunts remplacent beaucoup de copies implicites ; commencer
  par des types simples et Result pour les erreurs. Ne pas ajouter async avant besoin.
- Aucun venv Rust : rustup gère les compilateurs, Cargo les dépendances du projet.

## Git

Branche principale `main`, remote `origin` sur GitHub. Vérifier la branche, le
remote et l'identité avant tout commit ou push autorisé.
Voir [publier une version](PUBLICATION.md).

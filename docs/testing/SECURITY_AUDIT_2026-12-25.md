# Audit des vulnérabilités connues — 25 décembre 2026

Version contrôlée : `v0.1.0` (commit `faaae6d`). Fait suite à l'audit du
25 novembre 2026. Les corrections, faites après l'audit, sont décrites à la fin ;
`v0.1.0` ne les contient pas.

## Résultat

Aucune faille exploitable à distance n'a été identifiée dans l'application publiée.
Deux composants sont à mettre à jour : `serde_json` et `vite`.

| Composant | Avis | Où | Exposition constatée | Correctif |
|---|---|---|---|---|
| `serde_json` 1.0.154 | RUSTSEC-2026-0650 : un JSON piégé peut saturer la pile et arrêter le programme | Rust, livré | Option `raw_value` active dans l'application de bureau (via Tauri), absente du serveur MCP. La fenêtre n'affiche que la page locale (CSP `default-src 'self'`) : pas d'entrée distante trouvée | ≥ 1.0.157 |
| `serde_json` 1.0.154 | RUSTSEC-2026-0649 : contenu `RawValue` non validé | Rust, livré | Nos sources n'utilisent pas `RawValue` ; option active via Tauri | ≥ 1.0.157 |
| `serde_json` 1.0.154 | RUSTSEC-2026-0659 : clés JSON booléennes | Rust, livré | Aucune table à clé booléenne dans nos sources | ≥ 1.0.156 |
| `vite` 8.3.5 | GHSA-p4f5-76q4-ffq7, critique : exécution de code par le serveur de développement | Développement seulement, non livré | Exige un serveur ouvert au réseau ; nos commandes imposent `127.0.0.1` | ≥ 8.3.7 |
| `glib` 0.18.5 | RUSTSEC-2024-0429 | Linux, livré | Déjà corrigé localement : comparaison à l'archive officielle, seules les deux lignes du correctif diffèrent. L'outil le signale encore à cause du numéro de version | Rétroportage en place |

## Signalements sans faille

- **Non maintenus :** `chrono` 0.4.45 (RUSTSEC-2026-0543) et `proc-macro-error`
  1.0.4 (RUSTSEC-2024-0370, utilisé à la compilation de `glib`). Déjà connus.
- **Versions retirées du registre :** `serde`, `serde_core` et `serde_derive`
  1.0.229, `pin-project-lite` 0.2.17. Raison du retrait non recherchée ;
  versions suivantes disponibles (`serde` 1.0.230, `pin-project-lite` 0.2.19).

## Méthode

- Base OSV (`api.osv.dev`), qui reprend RustSec et les avis GitHub : 507 composants
  uniques, soit les deux `Cargo.lock` (Linux, Windows et macOS) et
  `package-lock.json`, développement compris.
- Témoin : `url` 2.5.8, connu vulnérable, est bien signalé par la même requête.
- `npm audit` : 75 composants, 1 alerte (`vite`), concordante avec OSV.
- Index crates.io : 432 composants Rust sur 432 contrôlés pour les retraits.
- Options actives : `cargo tree`, cible Linux.

## Limites

- Seuls les défauts déjà publiés sont détectés. Ce n'est pas un test d'intrusion.
- `cargo-audit` n'a pas été réutilisé : il n'est plus sur le poste. OSV le remplace.
- Options actives non vérifiées pour Windows et macOS (paquets absents du cache).
- Non couverts : WebView2, WebKit et bibliothèques du système, actions GitHub,
  installateurs NSIS et WebView2 embarqués.
- Pas de nouvelle recherche de secrets dans ce contrôle.

## Corrections appliquées après l'audit

| Composant | Avant | Après |
|---|---|---|
| `serde_json` | 1.0.154 | 1.0.157 |
| `serde`, `serde_core`, `serde_derive` | 1.0.229 | 1.0.230 |
| `pin-project-lite` | 0.2.17 | 0.2.19 |
| `vite` (avec `rolldown` 1.2.16 → 1.2.19) | 8.3.5 | 8.3.7 |

Aucun autre composant Rust n'a changé. Le verrou npm gagne sept paquets
facultatifs de `rolldown` (variante WebAssembly), utilisés au développement seulement.

Contrôles relancés sur Linux, tous réussis : 40 tests Rust, 6 tests de bureau,
21 Python, 30 TypeScript, suite MCP, deux tests navigateur, formatage et Clippy.

Nouvel audit : `npm audit` à 0, plus aucun avis `serde_json` ou `vite`, aucune
version Rust retirée. Restent `glib` (corrigé localement), `chrono` et
`proc-macro-error` (non maintenus). Installateurs non refabriqués ; Windows et
macOS non retestés avec ces versions.

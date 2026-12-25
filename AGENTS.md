# SystemPulse — instructions locales

<!-- kiunda-layout-v1 -->
## Arborescence — emplacements à respecter

Avant de créer un fichier, lire cette carte, les instructions applicables et la documentation du dossier concerné. La relire après une interruption. Conserver les noms et leur casse ; ne pas créer une organisation parallèle.

| Emplacement existant | Rôle à respecter |
|---|---|
| `crates/` | socle Rust |
| `apps/` | applications et interface |
| `docs/` | architecture, sécurité et rapports |
| `docs/images/` | captures du README |
| `scripts/` | outils du dépôt |
| `artifacts/` | installateurs générés, jamais versionnés |
| `tests/` | tests |
| `vendor/` | sources tierces à préserver |

- Déterminer le chemin avant l'écriture et réutiliser le dossier prévu pour ce type de fichier, y compris pour les rapports, HTML, tests et exports. Les sources et configurations déjà légitimement à la racine y restent.
- Un nouveau dossier doit couvrir un besoin absent de l'existant : expliquer son rôle et compléter cette carte. Ne pas créer des dossiers vides par habitude, ni un second `docs/`, `hardware/` ou `datasheets/` pour contourner les noms présents.
- Ne pas déplacer les fichiers existants ou changer un contrat de chemins sans accord. Préserver archives, dépendances, données, sauvegardes et sources canoniques. Avant livraison, contrôler les chemins créés/modifiés, y compris nos nouveaux fichiers non suivis, et signaler les écarts sans nettoyer le travail préexistant.

<!-- /kiunda-layout-v1 -->


- Répondre en français. Phase 02 autorisée : développer la V1 progressivement, tests et preuves
  documentés pour chaque lot. Ne pas déclarer la V1 prête avant ses critères.
- Lire docs/architecture/README.md et docs/security/README.md avant développement.
- Rust stable, edition 2024 ; respecter rust-toolchain.toml et Cargo.lock.
- Conserver les noms Cargo préfixés systempulse- ; core ne doit pas masquer
  le crate standard Rust `core`. Pas de dépendance Tauri dans le socle headless.
  Le crate `apps/desktop/src-tauri` reste un workspace Cargo séparé.
- Frontend : TypeScript et npm, sans framework (Décision ADR 02).
- Vérifications locales sans effet externe : `sh scripts/check.sh`.
- Pas d'installation de dépendance sans accord ; aucun sudo pour Cargo/npm.
- MCP futur local, lecture seule et stdout réservé au protocole.
- Ne supprimer aucun fichier/configuration ; pas de commit/push/publication
  automatique. Licence non choisie : ne pas créer LICENSE sans validation.
- Conserver le rapport Phase 01 comme historique. Suivre
  docs/development/V1_IMPLEMENTATION_PLAN.md et docs/testing/V1_TEST_REPORT.md
  (résultats réellement exécutés, limites comprises).
- Ne pas activer la feature rusqlite `fallible_uint` sans décision explicite :
  les conversions u64/i64 passent par des erreurs métier explicites.
- Les dépendances locales V1 (Rust, frontend, tests/audits isolés) ont été
  autorisées le 4 novembre 2026 ; pas de sudo, cloud payant ni publication.
- Windows et macOS ne sont pas validés tant qu'aucune exécution réelle n'a eu
  lieu ; le workflow CI ne remplace pas une preuve locale.

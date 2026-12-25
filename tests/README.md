# Tests

Les tests exécutables résident dans `crates/*/tests` pour être découverts par
`cargo test --workspace`. Ce dossier contient les tests Python transversaux :
installateur, versions de sécurité, configurations et assemblage Windows.

Les tests navigateur sont dans `apps/desktop/tests`. `sh scripts/check.sh` lance
l'ensemble.

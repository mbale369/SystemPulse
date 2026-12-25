# Publier une version

Dépôt : `mbale369/SystemPulse`, public. GitHub fabrique les trois installateurs ;
rien n'est visible avant votre clic final.

1. Vérifier : `sh scripts/check.sh`.
2. Mettre le même numéro dans `apps/desktop/src-tauri/tauri.conf.json`,
   `apps/desktop/src-tauri/Cargo.toml` et `Cargo.toml` (fichiers `.lock` compris).
3. Envoyer les sources, puis l'étiquette de version :

   ```sh
   git push origin main
   git tag v0.1.0
   git push origin v0.1.0
   ```

4. Attendre la fin du workflow **Release**. Il installe et teste chaque paquet.
5. Dans l'onglet **Releases**, essayer les fichiers du brouillon, puis cliquer sur
   **Publish release**. Les liens du README fonctionnent à partir de ce moment.

## Fabriquer un installateur sur son poste

```sh
cd apps/desktop && npm ci && cd ../..
python3 scripts/build-installer.py
```

Le script crée l'installateur du système où il est lancé, dans `artifacts/`, avec les
licences des composants tiers. Un `.exe` se fabrique sous Windows et un `.dmg` sous macOS.

## Points ouverts

- **Licence** du projet à choisir : sans elle, personne ne peut réutiliser le code.
- **Signature** : sans certificat payant, Windows et macOS affichent un avertissement.
- **Rapports historiques** : `ENVIRONMENT_REPORT.md` et `docs/testing/` contiennent des
  chemins et des informations sur la machine de développement.

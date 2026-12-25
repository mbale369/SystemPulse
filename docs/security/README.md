# Contraintes de sécurité

Collecte locale uniquement, sans écoute réseau ni télémétrie Internet. Le serveur
MCP est local, en lecture seule, sur stdio.
Ne pas écrire de diagnostic sur stdout du transport MCP.

Minimiser les données : les arguments de processus, chemins et identifiants
peuvent contenir des secrets. Définir accès, rétention et masquage avant toute
nouvelle collecte.
Aucune commande privilégiée, action matérielle ou exécution automatique implicite.
Borner fréquence, mémoire, délais et taille des réponses.

Détails : [modèle de menace](THREAT_MODEL.md) et [confidentialité](PRIVACY_MODEL.md).

# Cahier des charges

## Périmètre inclus
- F1 Suite de tests YAML validée avec des messages clairs.
- F2 Exécution isolée de chaque cas, répétée, avec seuil.
- F3 Vérifications sur la réponse, les fichiers produits et le déclenchement du skill.
- F4 Enregistrement des résultats et comparaison de deux versions (Git ou résultats enregistrés).
- F5 Rapport Markdown et codes de sortie.

## Exclu
Interface web, notation par un modèle juge, historique graphique, exécution en parallèle, publication npm.

## Contraintes
- `Bash` désactivé par défaut ; aucun réglage personnel chargé.
- Les tests automatisés ne doivent ni appeler Claude ni demander de clé.

## Critères de succès
Une régression introduite dans un skill d'exemple fait sortir `skillbench diff` avec le code 1.

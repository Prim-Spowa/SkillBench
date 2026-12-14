# User stories

## US1 (Must) Décrire des cas
En tant que mainteneur de skills, je veux décrire mes cas en YAML, afin de les rejouer à l'identique.
```gherkin
Étant donné une suite avec un type de vérification inconnu
Quand je lance validate
Alors la commande échoue en nommant le type inconnu
```

## US2 (Must) Exécuter
En tant que mainteneur, je veux exécuter chaque cas plusieurs fois, afin de ne pas conclure sur un seul essai.
```gherkin
Étant donné runs=2 et threshold=0.5
Quand une exécution sur deux réussit
Alors le cas réussit avec un taux de 50 %
```

## US3 (Must) Comparer
En tant que mainteneur, je veux comparer la version committée à ma modification, afin de détecter les régressions.
```gherkin
Étant donné un skill committé dont le cas réussit
Quand je le modifie et que le cas échoue
Alors diff affiche « Régression détectée » et sort en 1
```

## US4 (Should) Rapport
En tant que mainteneur, je veux un rapport Markdown, afin de le joindre à une pull request.

## US5 (Should) Démarrer vite
En tant que nouvel utilisateur, je veux `init`, afin d'avoir un exemple fonctionnel.

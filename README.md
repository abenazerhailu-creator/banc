# BANC

La carte des bancs publics qui racontent des histoires. Pilote : parc Tenbosch, Bruxelles.

- Carte : OpenStreetMap (Leaflet). Les bancs `amenity=bench` du parc sont chargés depuis Overpass sur le téléphone.
- Position : GPS du téléphone. Baptiser, écrire et « J'étais là » demandent d'être à moins de 30 m du banc ; lire les souvenirs, à moins de 60 m.
- Données partagées : Supabase (noms, bancs ajoutés, souvenirs, passages, signalements).
- Test depuis chez soi : ajouter `#demo` à l'adresse (la distance est ignorée).

## Mise en place de Supabase
1. Créer un projet (région Europe).
2. Authentication > URL Configuration : Site URL = https://abenazerhailu-creator.github.io/banc/ . Authentication > Emails > Magic Link : ajouter `{{ .Token }}` au message pour envoyer aussi le code.
3. SQL Editor : coller `supabase/schema.sql` et l'exécuter.
4. Renseigner `SUPABASE_URL` et `SUPABASE_ANON_KEY` dans `config.js`.

## Modération
Un souvenir signalé 3 fois est masqué automatiquement (`memories.hidden`). Pour relire : Table Editor > memories.

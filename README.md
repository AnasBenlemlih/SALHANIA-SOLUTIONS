# SALHANIA SOLUTIONS

Site vitrine statique construit avec Astro, TypeScript et Tailwind CSS 4.

## Prérequis

- Node.js `>=22.23.4`
- npm

## Commandes

```sh
npm ci
npm run dev
npm run check
npm test
npm run build
npm run preview
```

Le build de production est généré dans `dist/`. Les pages restent statiques sur Vercel ;
la fonction `api/quote.ts` transmet les demandes de devis via Resend.

## Demandes de devis

Configurer dans Vercel, uniquement côté serveur : `RESEND_API_KEY`,
`QUOTE_FROM_EMAIL` (adresse du domaine vérifié dans Resend) et
`QUOTE_TO_EMAIL=contact@salhania-solutions.fr`. Ne pas préfixer ces variables par
`PUBLIC_` ni les enregistrer dans Git. Redéployer après configuration.

Avant de publier, configurer Vercel Firewall pour limiter les requêtes POST sur
`/api/quote` par IP (par exemple 5 par minute, à ajuster), avec blocage des abus.
Cette règle nécessite la disponibilité de la fonctionnalité sur votre offre.
Le champ piège et la validation serveur ne remplacent pas cette limite.
Ne pas utiliser un compteur en mémoire : les fonctions peuvent avoir plusieurs instances.

Le formulaire FR/EN conserve les données en cas d'échec, empêche les doubles clics
et réutilise une clé d'idempotence lors d'une nouvelle tentative sans modification.
La confirmation signifie acceptation par Resend, pas livraison garantie.
Le destinataire est fixé côté serveur par `QUOTE_TO_EMAIL` (adresse e-mail valide
obligatoire, sinon l'API répond 503) ; Répondre utilise l'adresse du prospect.
Un envoi qui remplit le champ piège reçoit une réponse de succès, mais aucun e-mail n'est envoyé.
La messagerie directe reste disponible en alternative.

`astro dev` et `astro preview` ne servent pas les fonctions Vercel :
tester l'envoi sur un déploiement Preview avec ses variables configurées, ou avec
`vercel dev`. Vérifier réception, indésirables et adresse de réponse avant production.
Compléter la politique de confidentialité avec les informations réelles de traitement
et de conservation avant ouverture publique.

## Générateur de commande (`/commande/`, `/en/order/`)

Le client décrit son besoin en texte libre ; `api/order-parse.ts` demande à Claude
(`claude-opus-5-5`, sortie structurée, repli automatique activé via `fallbacks: 'default'`)
de le transformer en liste d'articles. `api/order-photo.ts` cherche une photo
d'illustration sur Pexels, et `api/order-submit.ts` envoie la commande à Salhania
puis une confirmation au client via Resend (mêmes variables que les devis).

Sans `ANTHROPIC_API_KEY`, la page fonctionne gratuitement : `api/_order-rules.ts`
reconnaît les produits courants (dictionnaire FR/EN), la date, le nombre de personnes
et les quantités. Les mots non reconnus deviennent des articles « Autre » modifiables.
Cette analyse sert aussi de secours si l'appel à Claude échoue. Pour enrichir la
reconnaissance, ajouter des entrées au tableau `catalog` de ce fichier.

IA gratuite auto-hébergée (facultative) : un modèle open source (`qwen2.5:7b`) tourne
dans Ollama sur le PC de Salhania, joint par un tunnel ngrok protégé par mot de passe.
Lancer `scripts/start-local-ai.ps1` sur ce PC (fenêtre à laisser ouverte). Le modèle
précise alors les articles que les règles n'ont pas reconnus (`api/_order-local.ts`).
Si le PC est éteint ou le tunnel coupé, les règles seules répondent.

Variables Vercel supplémentaires (Production et Preview, jamais préfixées `PUBLIC_`) :

- `OLLAMA_URL` : adresse https du tunnel ngrok (par exemple `https://xxx.ngrok-free.dev`).
- `OLLAMA_AUTH` : `utilisateur:motdepasse` du tunnel (contenu du fichier
  `%USERPROFILE%\salhania-ollama-acces.txt`, jamais dans Git).
- `OLLAMA_MODEL` (facultative) : modèle Ollama, `qwen2.5:7b` par défaut.

- `ANTHROPIC_API_KEY` (facultative) : clé de la Console Anthropic pour l'analyse par IA.
  Définir aussi une limite de dépense mensuelle dans la Console (environ 0,03 $ par génération).
- `PEXELS_API_KEY` : clé gratuite Pexels. Sans elle, la liste affiche une icône par catégorie.

Ajouter des règles Vercel Firewall de limitation par IP sur `/api/order-parse`
(par exemple 10 par minute) et `/api/order-submit` (par exemple 3 par minute).
La liste est conservée dans le `localStorage` du navigateur jusqu'à l'envoi ou l'abandon.

## Mesure des performances sur Vercel

La page d'accueil intègre Vercel Analytics et Speed Insights. Activer Speed Insights
dans le tableau de bord du projet Vercel, puis redéployer le site pour collecter
les mesures de performance des visiteurs. Les bloqueurs de contenu peuvent
empêcher la collecte.

## Organisation

- `src/pages/` : pages routées par Astro.
- `src/i18n/translations.ts` : traductions centralisées des contenus de chaque langue.
- `src/components/HomePage.astro` : structure partagée des pages d’accueil.
- `src/layouts/SiteLayout.astro` : métadonnées localisées, navigation, langue et pied de page.
- `src/styles/` : styles globaux et fondation Tailwind.
- `src/components/` : structure de page et composants réutilisables.
- `src/i18n/legal.ts` : identité de l'entreprise (dont l'adresse e-mail affichée) et pages légales.
- `vercel.json` : en-têtes de sécurité HTTP et cache des fichiers `/_astro/`.
- `public/` : fichiers servis tels quels, dont `robots.txt`, les favicons et
  `og-image.jpg` (image de partage 1200 × 630 px pour les réseaux sociaux).

Les services, réalisations, clients et certifications ne sont pas inventés; les contenus correspondants seront publiés lorsque des informations réelles seront disponibles.

## Sécurité

La politique CSP des scripts et styles est générée par Astro (`security.csp` dans
`astro.config.mjs`) avec les empreintes des scripts intégrés à chaque page.
Les autres en-têtes (HSTS, `frame-ancestors`, `X-Content-Type-Options`, etc.) sont
dans `vercel.json`. Après tout ajout de script ou de service tiers, vérifier la
console du navigateur sur un déploiement Preview pour repérer un blocage CSP.

## Langues et traductions

Le français est la langue par défaut et conserve les URL sans préfixe (`/`). La version
anglaise est publiée sous `/en/`. Pour modifier un texte, une alternative d’image ou les
métadonnées d’une langue, mettez à jour l’entrée correspondante dans
`src/i18n/translations.ts`. La structure de la page reste partagée dans
`src/components/HomePage.astro`; gardez les identifiants de section identiques dans les
versions afin que le sélecteur puisse conserver les liens d’ancrage.

Lorsqu’une nouvelle page est ajoutée, créez ses deux routes localisées, ajoutez des
liens alternatifs réciproques et vérifiez son entrée au sitemap. Si une page n’a pas
d’équivalent traduit, son sélecteur de langue doit pointer explicitement vers l’accueil
de la langue choisie.

Les traductions anglaises des intitulés et descriptions de services (notamment
« Workplace equipment and fit-out » et « Business support services ») nécessitent une
validation métier avant publication.

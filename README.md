# SEN AURA TECH

Application Next.js pour les services numériques, la marketplace, la boutique et l'espace administrateur SEN AURA TECH.

## Architecture

- Frontend : Next.js 15, React 19 et Tailwind CSS.
- API : Express partagé par `dev-api.ts` en développement et `pages/api/[...path].ts` sur Vercel.
- Données : Neon PostgreSQL uniquement.
- Médias : Cloudinary.
- Authentification : JWT conservé en mémoire côté client et PIN haché côté serveur.

## Développement

```bash
npm install
npm run dev
```

Le frontend démarre sur `http://localhost:3000` et l'API locale sur `http://localhost:3001`.
Pour changer le port API : `API_PORT=3011 npm run dev`.

## Vérification

```bash
npm run lint
npm run build
npm audit --omit=dev
```

Les variables sensibles doivent être définies dans l'environnement d'exécution, notamment `DATABASE_URL`, `JWT_SECRET`, les variables Cloudinary et la clé Gemini si l'assistant IA est activé.

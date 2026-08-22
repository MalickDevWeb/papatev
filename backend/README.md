# Backend

Le backend actif est volontairement unique pour eviter plusieurs chemins concurrents.

## Entrees

- `dev-api.ts` demarre Express en local sur `API_PORT`.
- `pages/api/[...path].ts` expose le meme handler a Vercel.
- `legacy-api/index.ts` contient les routes Express actives.

## Responsabilites

- `legacy-api/index.ts` : enregistrement HTTP des routes et orchestration des domaines existants.
- `backend/core/auth.ts` : JWT, hash/verification PIN et middlewares `requireAuth` / `requireAdmin`.
- `backend/core/neon-client.ts` : accès lazy au service Neon sans cache applicatif.
- `backend/core/validation.ts` : middleware commun de validation Zod.
- `backend/modules/media/media-config.ts` : limites, types MIME et dossiers Cloudinary autorisés.
- `backend/modules/ai/gemini-client.ts` : création contrôlée du client Gemini.
- `src/db/neon.ts` : connexion Neon et schema/indexes PostgreSQL.
- `src/db/neon-service.ts` : acces aux donnees et mutations Neon.
- `src/services/` : services applicatifs transverses.
- `src/shared/contracts/` : contrats partages frontend/backend.

## Regles

- Neon PostgreSQL est la seule source de donnees.
- Aucun cache applicatif partage ou persistant.
- Les routes publiques doivent valider leur payload et ne jamais exposer les collections admin.
- Les operations admin exigent un JWT avec le role `ADMIN`.
- Toute extraction de route doit etre testee avec `npm run lint` et `npm run build`.

Le decoupage de `legacy-api/index.ts` en modules de routes independants est la prochaine etape : `auth`, `users`, `catalog`, `orders`, `marketplace`, `admin` et `media`. Chaque extraction doit conserver les URLs publiques et être suivie de tests de parité.

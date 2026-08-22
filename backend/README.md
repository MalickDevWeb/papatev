# Backend

Le backend actif est unique pour éviter plusieurs chemins concurrents.

## Entrées

- `dev-api.ts` démarre Express en local sur `API_PORT`.
- `pages/api/[...path].ts` expose le même handler côté Vercel.
- `backend/index.ts` est le point d’entrée backend actif depuis la migration.

## Responsabilités

- `backend/index.ts` : enregistrement HTTP des routeurs et orchestration des domaines actifs.
- `backend/core/auth.ts` : JWT, hash/verification PIN et middlewares `requireAuth` / `requireAdmin`.
- `backend/core/neon-client.ts` : accès lazy au service Neon sans cache applicatif.
- `backend/core/validation.ts` : middleware commun de validation Zod.
- `backend/modules/media/media-config.ts` : limites, types MIME et dossiers Cloudinary autorisés.
- `backend/modules/ai/gemini-client.ts` : création contrôlée du client Gemini.
- `src/db/neon.ts` : connexion Neon et schéma/indexes PostgreSQL.
- `src/db/neon-service.ts` : accès aux données et mutations Neon.
- `src/services/` : services applicatifs transverses.
- `src/shared/contracts/` : contrats partagés frontend/backend.

## Règles

- Neon PostgreSQL est la seule source de données.
- Aucun cache applicatif partagé ou persistant.
- Les routes publiques doivent valider leur payload et ne jamais exposer les collections admin.
- Les opérations admin exigent un JWT avec le rôle `ADMIN`.
- Toute extraction de route doit être testée avec `npm run lint` et `npm run build`.

Le backend est désormais monté à partir des modules dans `backend/modules/*`. Les routeurs restent exposés sous les mêmes URLs publiques pour préserver la compatibilité front.

# Domaines backend

Chaque domaine ci-dessous existe déjà côté API. Les routes restent temporairement enregistrées dans `legacy-api/index.ts` sauf `health` et `auth/verify-pin`, déjà extraites dans des routeurs dédiés.

| Domaine backend | Routes principales | Frontend correspondant | Etat |
|---|---|---|---|
| `auth` | `/api/auth/verify-pin`, `/api/auth/*`, `/api/profiles/*` | `AuthModal`, sécurité utilisateur | Verify PIN extrait |
| `admin` | `/api/admin/*`, `/api/db/*` | `src/modules/dashboard` | A extraire |
| `client` | `/api/client/*`, `/api/user/*`, `/api/checkout/*` | Dashboard client, Boutique | Extrait |
| `ambassador` | `/api/ambassadors/*` | `src/modules/ambassador` | A extraire |
| `vendor` | `/api/vendor/*`, `/api/vendeur/*` | `src/modules/vendor` | A extraire |
| `pro` | `/api/pro/*`, `/api/prestataire/*` | `src/modules/pro` | A extraire |
| `trainer` | `/api/trainer/*`, `/api/formateur/*` | `src/modules/formateur`, Academy | A extraire |
| `partner` | `/api/partner/*`, `/api/partners/*`, `/api/partenaire/*` | `src/modules/partners` | A extraire |
| `catalog` | `/api/products/*`, `/api/courses/*`, `/api/services`, `/api/pros` | Boutique, Academy, Marketplace | Extrait |
| `orders` | `/api/orders/*`, `/api/db/orders` | Boutique, Dashboard | A extraire |
| `quotes` | `/api/quotes/*`, `/api/db/quotes` | Devis et Dashboard | A extraire |
| `media` | `/api/upload`, `/api/cloudinary/*` | Uploads et portfolio | Configuration extraite |
| `ai` | `/api/ai/*`, `/api/gemini/*` | `src/modules/ai` | Extrait |
| `health` | `/api/health`, `/api/db/setup` | Monitoring | Extrait |

## Règle de découpage

Un domaine est extrait dans `backend/modules/<domaine>/` avec :

- `routes.ts` pour les routes Express;
- `schemas.ts` pour les validations Zod propres au domaine;
- `service.ts` uniquement pour la logique métier qui ne dépend pas d'Express.

Chaque route conserve son URL actuelle. L'entrée `legacy-api/index.ts` ne doit plus contenir que le montage des middlewares et des routeurs.

## Source de vérité

Neon PostgreSQL reste la seule source persistante. `runtime-state.ts` ne sert qu'aux journaux et aux fallbacks transitoires pendant la migration; il ne doit pas devenir un cache métier.

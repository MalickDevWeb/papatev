# Domaines backend

Chaque domaine ci-dessous est exposé via le point d’entrée unique `backend/index.ts`.

| Domaine backend | Routes principales | Frontend correspondant | État |
|---|---|---|---|
| `auth` | `/api/auth/verify-pin`, `/api/auth/*`, `/api/profiles/*` | `AuthModal`, sécurité utilisateur | Actif |
| `admin` | `/api/admin/*`, `/api/db/*` | `src/modules/dashboard` | Actif |
| `client` | `/api/client/*`, `/api/user/*`, `/api/checkout/*` | Dashboard client, Boutique | Actif |
| `ambassador` | `/api/ambassadors/*` | `src/modules/ambassador` | Actif |
| `vendor` | `/api/vendor/*`, `/api/vendeur/*` | `src/modules/vendor` | Actif |
| `pro` | `/api/pro/*`, `/api/prestataire/*` | `src/modules/pro` | Actif |
| `trainer` | `/api/trainer/*`, `/api/formateur/*` | `src/modules/formateur`, Academy | Actif |
| `partner` | `/api/partner/*`, `/api/partners/*`, `/api/partenaire/*` | `src/modules/partners` | Actif |
| `catalog` | `/api/products/*`, `/api/courses/*`, `/api/services`, `/api/pros` | Boutique, Academy, Marketplace | Actif |
| `orders` | `/api/orders/*`, `/api/db/orders` | Boutique, Dashboard | Actif |
| `quotes` | `/api/quotes/*`, `/api/db/quotes` | Devis et Dashboard | Actif |
| `media` | `/api/upload`, `/api/cloudinary/*` | Uploads et portfolio | Actif |
| `ai` | `/api/ai/*`, `/api/gemini/*` | `src/modules/ai` | Actif |
| `health` | `/api/health`, `/api/db/setup` | Monitoring | Actif |

## Règle de découpage

Un domaine est exposé dans `backend/modules/<domaine>/` avec :

- `routes.ts` pour les routes Express;
- `schemas.ts` pour les validations Zod propres au domaine;
- `service.ts` uniquement pour la logique métier qui ne dépend pas d'Express.

Le point d’entrée unique est `backend/index.ts`; aucun ancien serveur legacy n’est nécessaire pour maintenir l’API.

## Source de vérité

Neon PostgreSQL reste la seule source persistante. `runtime-state.ts` ne sert qu'aux journaux et aux fallbacks transitoires pendant la migration; il ne doit pas devenir un cache métier.

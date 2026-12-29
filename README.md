# Codex Universe — Backend API

Independent backend repository for **Codex Universe** (Super Admin, Business OS Clothing ERP, Codex Studio, Codex Community).

## Tech Stack
- Node.js + TypeScript + Express 5
- Prisma ORM + PostgreSQL (Neon)
- JWT Auth + Two-Level RBAC + Multi-Tenant Subscription Guard

## Quick Start
1. Copy `.env.example` to `.env` and set your Neon `DATABASE_URL`.
2. Run database migration & seed dummy RBAC accounts:
   ```bash
   npx prisma migrate dev --name init
   npm run db:seed
   ```
3. Start dev server:
   ```bash
   npm run dev
   ```

## Seeded Dummy Accounts (Password: `Codex@123`)
- `superadmin@codexuniverse.com` — `SUPER_ADMIN`
- `anas@codexuniverse.com` — `STUDIO_ADMIN`
- `owner@urbanthread.com` — `TENANT_ADMIN` (Active Clothing Brand)
- `staff@urbanthread.com` — `TENANT_STAFF` (Limited ERP Modules)
- `owner@knitcraft.com` — `TENANT_ADMIN` (Suspended Subscription Test)
- `community@codexuniverse.com` — `COMMUNITY_MEMBER`

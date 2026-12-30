## Summary
<!-- Briefly describe what this PR adds or fixes -->

## Checklist
- [ ] `npm run build` passes locally with zero TypeScript errors
- [ ] Prisma schema changes include a clean migration (if applicable)
- [ ] All queries are strictly scoped by `tenantId` (multi-tenant isolation verified)
- [ ] RBAC middleware (`requireAuth`, `requirePlatformRoles`, `requireActiveTenant`) is applied on new routes
- [ ] No `.env` files, API keys, or secrets are included in this PR

import { NextFunction, Request, Response } from 'express';
import { createTenantSchema, updateSubscriptionStatusSchema } from './super-admin.schema';
import {
  getSuperAdminOverview,
  provisionTenant,
  updateTenantSubscriptionStatus,
} from './super-admin.service';

export async function handleOverview(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await getSuperAdminOverview();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function handleCreateTenant(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = createTenantSchema.parse(req.body);
    const tenant = await provisionTenant(req.user!.userId, parsed);
    res.status(201).json({ success: true, data: tenant });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateTenantStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const { status } = updateSubscriptionStatusSchema.parse(req.body);
    const updated = await updateTenantSubscriptionStatus(
      req.user!.userId,
      String(req.params.tenantId),
      status
    );
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

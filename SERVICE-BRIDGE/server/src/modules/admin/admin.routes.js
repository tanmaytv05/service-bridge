import { Router } from 'express';
import { z } from 'zod';
import { protect, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  listProfessionals,
  listCustomers,
  getProfessionalsMap,
  getProfessional,
  decide,
  addProfessional,
  removeProfessional,
  permanentDeleteProfessional,
  reviewAadhaar,
  requestDocumentChange,
  listDistrictManagers,
  createDistrictManager,
  removeDistrictManager,
  listSosAlerts,
  resolveSosAlert,
} from './admin.controller.js';

const decisionSchema = z
  .object({ decision: z.enum(['approve', 'reject', 'suspend']), reason: z.string().trim().max(300).optional() })
  .refine((d) => d.decision === 'approve' || !!d.reason, { message: 'A reason is required', path: ['reason'] });

const router = Router();
router.use(protect);

// Shared by Super Admin & District Manager (district-scoped in controller)
router.get('/professionals', authorize('admin', 'district_manager'), listProfessionals);
router.get('/sos', authorize('admin', 'district_manager'), listSosAlerts);
router.patch('/sos/:bookingId/resolve', authorize('admin', 'district_manager'), resolveSosAlert);
router.get('/customers', authorize('admin', 'district_manager'), listCustomers);
router.get('/professionals/map', authorize('admin', 'district_manager'), getProfessionalsMap);
router.get('/professionals/:id', authorize('admin', 'district_manager'), getProfessional);
router.patch('/professionals/:id/aadhaar', authorize('admin', 'district_manager'), reviewAadhaar);
router.patch('/professionals/:id/request-document-change', authorize('admin', 'district_manager'), requestDocumentChange);
router.patch('/professionals/:id/decision', authorize('admin', 'district_manager'), validate(decisionSchema), decide);
router.post('/professionals', authorize('admin', 'district_manager'), addProfessional);

// Super Admin ONLY (District Managers cannot remove/delete pros or manage categories/payouts/managers)
router.delete('/professionals/:id/permanent', authorize('admin'), permanentDeleteProfessional);
router.delete('/professionals/:id', authorize('admin'), removeProfessional);
router.get('/district-managers', authorize('admin'), listDistrictManagers);
router.post('/district-managers', authorize('admin'), createDistrictManager);
router.delete('/district-managers/:id', authorize('admin'), removeDistrictManager);

export default router;

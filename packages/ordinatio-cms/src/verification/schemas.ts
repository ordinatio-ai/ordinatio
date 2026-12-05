// ===========================================
// CMS VERIFICATION — Zod Schemas
// ===========================================

import { z } from 'zod';

export const ProposeVerificationSchema = z.object({
  entityType: z.string().min(1).max(50),
  entityId: z.string().min(1),
  proposedBy: z.string().optional(),
  reason: z.string().max(1000).optional(),
});

export const ApproveVerificationSchema = z.object({
  entityType: z.string().min(1).max(50),
  entityId: z.string().min(1),
  approvedBy: z.string().min(1),
  reason: z.string().max(1000).optional(),
});

export const RejectVerificationSchema = z.object({
  entityType: z.string().min(1).max(50),
  entityId: z.string().min(1),
  rejectedBy: z.string().optional(),
  reason: z.string().min(1).max(1000),
});

export const MarkStaleSchema = z.object({
  entityType: z.string().min(1).max(50),
  entityId: z.string().min(1),
  reason: z.string().min(1).max(1000),
  markedBy: z.string().optional(),
});

export type ProposeVerificationInput = z.infer<typeof ProposeVerificationSchema>;
export type ApproveVerificationInput = z.infer<typeof ApproveVerificationSchema>;
export type RejectVerificationInput = z.infer<typeof RejectVerificationSchema>;
export type MarkStaleInput = z.infer<typeof MarkStaleSchema>;

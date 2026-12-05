// ===========================================
// CMS ERROR TYPES
// ===========================================
// Shared types for all CMS error registries.
// ===========================================

export interface ErrorDiagnosis {
  step: string;
  check: string;
}

export interface CmsErrorDef {
  code: string;
  file: string;
  function: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  recoverable: boolean;
  description: string;
  diagnosis: ErrorDiagnosis[];
}

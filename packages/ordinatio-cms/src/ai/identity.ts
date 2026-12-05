// ===========================================
// CMS AI LAYER — Identity
// ===========================================
// /ai/identity — Who is this website? Machine-
// readable organization metadata for AI systems.
// ===========================================

export interface SiteIdentity {
  name: string;
  description: string;
  url: string;
  type: string;
  industry?: string;
  contact?: {
    email?: string;
    phone?: string;
    address?: string;
  };
  social?: Record<string, string>;
  capabilities: string[];
  lastUpdated: string;
}

/**
 * Build site identity for /ai/identity endpoint.
 * Consumer provides the static config; this structures it for machines.
 */
export function buildIdentity(config: {
  name: string;
  description: string;
  url: string;
  type?: string;
  industry?: string;
  contact?: SiteIdentity['contact'];
  social?: Record<string, string>;
}): SiteIdentity {
  return {
    name: config.name,
    description: config.description,
    url: config.url,
    type: config.type ?? 'business',
    industry: config.industry,
    contact: config.contact,
    social: config.social,
    capabilities: [
      'structured-knowledge',
      'entity-facts',
      'content-feeds',
      'knowledge-pack',
      'update-tracking',
    ],
    lastUpdated: new Date().toISOString(),
  };
}

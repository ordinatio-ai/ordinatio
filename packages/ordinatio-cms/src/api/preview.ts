// Previews: a whole page as the visitor would see it, or one section on its
// own. Both answer a document meant for an editor's frame, not JSON.

import { cmsError } from '../errors';
import { asCmsStorage } from '../storage/as-storage';
import { buildPreviewPageData, type PreviewView } from '../ssg/preview';
import { getActiveTheme } from '../themes/active';
import { renderPage } from '../templates/renderer';
import { escapeHtml } from '../templates/image-utils';
import { resolveTheme } from '../templates/theme';
import { collectCSS, getSection } from '../templates/sections/types';
import type { SectionContext } from '../templates/types';
import { guarded, json, type CmsHandler } from './guarded';
import type { CmsAccess, CmsBrandVisual, CmsHost } from './host';

const defaultAssetUrl = (assetId: string): string => `/api/cms/assets/${assetId}`;

const NO_STORE = { 'Cache-Control': 'no-store' };

function errorPage(status: number, heading: string, lines: string[], extra = ''): Response {
  const body = lines.map(line => `<p>${escapeHtml(line)}</p>`).join('');
  return new Response(
    `<html><body style="font-family:system-ui;padding:2rem"><h1>${escapeHtml(heading)}</h1>${body}${extra}</body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', ...NO_STORE } },
  );
}

const isModuleErrorLike = (error: unknown): error is Error & { code?: unknown; ref?: unknown } => error instanceof Error && 'code' in error;

export function previewPage<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    {
      feature: 'CMS_ENABLED',
      // A preview does more work than reading the page (a brand lookup and a full render).
      limit: { bucket: 'cms-preview-get', kind: 'read' },
      failure: { code: 'CMS_306', message: 'Failed to preview page' },
    },
    async ({ request, params, access, note }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const { id } = params;
      // Only the literal '1' turns on the editor's overlay: the wire contract
      // is exactly what it claims to accept.
      const editMode = new URL(request.url).searchParams.get('editMode') === '1';

      try {
        // Looked up with the site: an id alone would render another site's
        // page, drafts included. With no id the lookup is skipped, because it
        // would match any page.
        const view = id
          ? await storage.cmsView.findFirst<PreviewView & { id: string }>({
              where: { id, organizationId },
              include: { slots: { orderBy: { sortOrder: 'asc' } } },
            })
          : null;
        if (!view) {
          const missing = cmsError('CMS_VIEW_NOT_FOUND', { viewId: id, organizationId, verb: 'GET (preview)' });
          return errorPage(404, 'Preview Error', ['Page not found', `Error ref: ${missing.ref}`]);
        }

        // Drafts are previewed too. The site for the sitewide navigation and
        // footer travels inside the view, so a preview can never mix one
        // site's page with another's.
        const pageData = await buildPreviewPageData(storage, view);

        let brandVisual: CmsBrandVisual | undefined;
        try {
          brandVisual = await host.preview?.brandVisual?.(access as Access);
        } catch (brandError) {
          // The brand is optional: preview unthemed rather than fail.
          note('warn', 'Preview brand lookup failed — rendering unthemed', { error: brandError instanceof Error ? brandError.message : String(brandError) });
        }

        let rendered;
        try {
          rendered = renderPage(pageData, {
            brandVisual,
            resolveAsset: host.preview?.assetUrl ?? defaultAssetUrl,
            baseUrl: (host.preview?.baseUrl?.() ?? '').trim(),
            editMode,
          });
        } catch (renderError) {
          // The renderer throws plain diagnostic objects, not Errors. Their
          // own code, reference and description are kept: printing one would
          // give "[object Object]", and a second reference would bury the real one.
          const diag = renderError as { code?: unknown; ref?: unknown; description?: unknown; context?: unknown };
          const isDiagnostic = typeof diag?.code === 'string' && typeof diag?.ref === 'string';
          const code = isDiagnostic ? (diag.code as string) : 'CMS_306';
          const ref = isDiagnostic
            ? (diag.ref as string)
            : cmsError('CMS_306', { viewId: view.id, template: view.template, error: renderError instanceof Error ? renderError.message : String(renderError) }).ref;
          const message = isDiagnostic ? String(diag.description ?? 'Render failed') : renderError instanceof Error ? renderError.message : String(renderError);
          note('error', 'Failed to render CMS preview', { code, ref, error: message, template: view.template, ...(isDiagnostic && diag.context ? { context: diag.context } : {}) }, renderError instanceof Error ? renderError : undefined);
          // Error text can carry strings an author influenced, so it is
          // escaped before it becomes markup.
          const detail = `<pre>Template: ${escapeHtml(view.template)}\nSlots: ${escapeHtml(view.slots.map(slot => String(slot.component)).join(', '))}\nPage: ${escapeHtml(view.title)} (${escapeHtml(view.route)})</pre>`;
          return errorPage(500, 'Preview Render Error', [message, `Error ref: ${ref}`], detail);
        }

        return new Response(rendered.html, {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            // The editor frame asks for this same address again after every
            // edit; without no-store the browser could answer from its cache.
            ...NO_STORE,
            // A page is author-written content shown on the editor's own
            // origin: it may not call out, submit forms or be framed elsewhere.
            'Content-Security-Policy': PAGE_PREVIEW_CSP,
            'X-Content-Type-Options': 'nosniff',
            'X-Frame-Options': 'SAMEORIGIN',
            'X-CMS-Template': view.template,
            // true: the page's template is not registered and it rendered through the default one.
            'X-CMS-Template-Fallback': String(rendered.usedFallbackTemplate),
            'X-CMS-Sections': String(rendered.sectionCount),
            'X-CMS-CSS-Bytes': String(rendered.criticalCssBytes),
          },
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const ref = isModuleErrorLike(error) && typeof error.ref === 'string' ? error.ref : undefined;
        note('error', 'Failed to preview CMS page', { error: message, ...(isModuleErrorLike(error) ? { code: error.code, ref: error.ref } : {}) });
        return errorPage(500, 'Preview Error', ref ? [message, `Error ref: ${ref}`] : [message]);
      }
    },
  );
}

const PAGE_PREVIEW_CSP = "default-src 'self'; style-src 'self' 'unsafe-inline' https:; script-src 'self' 'unsafe-inline' https:; img-src * data: blob:; font-src * data:; media-src *; frame-src *; connect-src 'none'; object-src 'none'; form-action 'none'; frame-ancestors 'self'";

export function previewSection<Access extends CmsAccess>(host: CmsHost<Access>): CmsHandler {
  return guarded(
    host,
    { feature: 'CMS_SECTION_PRESETS', failure: { code: 'CMS_235', message: 'Preview failed' } },
    async ({ request, access }) => {
      const storage = asCmsStorage(access.storage);
      const { organizationId } = access;
      const query = new URL(request.url).searchParams;
      const type = query.get('type');
      const presetId = query.get('presetId');
      const slotId = query.get('slotId');
      const autoplay = query.get('autoplay') === '1';

      if (!type) return json({ error: 'type query param is required' }, { status: 400 });
      const registration = getSection(type);
      if (!registration) return json({ error: 'Unknown section type', code: 'CMS_234' }, { status: 400 });

      let props: Record<string, unknown> = getActiveTheme().sectionDefaults[type] ?? {};
      if (presetId) {
        const preset = await storage.cmsSectionPreset.findFirst<{ props: Record<string, unknown> }>({ where: { id: presetId, sectionType: type, organizationId } });
        if (!preset) return json({ error: 'Preset not found', code: 'CMS_230' }, { status: 404 });
        props = preset.props;
      } else if (slotId) {
        // A section row has no site of its own, only its page does, so the
        // lookup goes through the page. Without it any site could read
        // another's live section content by guessing an id.
        const slot = await storage.cmsViewSlot.findFirst<{ props: Record<string, unknown> | null }>({ where: { id: slotId, component: type, view: { organizationId } } });
        if (!slot) return json({ error: 'Slot not found', code: 'CMS_236' }, { status: 404 });
        props = slot.props ?? {};
      }

      const context: SectionContext = {
        data: props,
        props,
        theme: resolveTheme(getActiveTheme().baseTheme),
        slotName: type,
        resolveAsset: host.preview?.assetUrl ?? defaultAssetUrl,
      };
      const css = collectCSS([type]);

      // A viewer who asks the system for reduced motion gets the still first
      // frame instead of the auto-scroll loop.
      const autoplayScript = autoplay
        ? `<script>(function(){if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches){return;}var pos=0,dir=1,speed=4;function tick(){var max=Math.max(0,document.documentElement.scrollHeight-window.innerHeight);if(max===0){requestAnimationFrame(tick);return;}pos+=dir*speed;if(pos>=max){dir=-1;pos=max;}else if(pos<=0){dir=1;pos=0;}window.scrollTo(0,pos);requestAnimationFrame(tick);}if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',function(){setTimeout(tick,400);});}else{setTimeout(tick,400);}})();<\/script>`
        : '';

      const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>*{box-sizing:border-box}body{margin:0}${css}</style>
</head>
<body>${registration.render(context)}${autoplayScript}</body>
</html>`;

      return new Response(html, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src * data:; connect-src 'none'",
          'X-Content-Type-Options': 'nosniff',
          'X-Frame-Options': 'SAMEORIGIN',
        },
      });
    },
  );
}

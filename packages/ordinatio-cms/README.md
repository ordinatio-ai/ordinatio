# @ordinatio/cms

An agent-first enterprise content management system where facts live in structured entities, pages render those facts, and agents maintain the knowledge. Designed for the Ordinatio Marketing Agency — operated by SEO Department agents with human editorial approval.

Built as a **Canonical module** under the [Ordinatio](../../README.md) architecture. Zero app-layer dependencies — all side effects injected via callbacks.

---

## Table of Contents

- [Architecture](#architecture)
- [Quick Start](#quick-start)
- [Schema Engine](#schema-engine)
- [Artifacts (Content)](#artifacts-content)
  - [CRUD Operations](#crud-operations)
  - [Versioning](#versioning)
  - [Content Types](#content-types)
- [Verification System](#verification-system)
  - [State Machine](#state-machine)
  - [Verification Mutations](#verification-mutations)
  - [Freshness Monitor](#freshness-monitor)
- [Dependency Tracking](#dependency-tracking)
  - [Reference Scanner](#reference-scanner)
  - [Impact Analysis](#impact-analysis)
- [Artifact Renderer](#artifact-renderer)
- [Feeds (RSS + JSON)](#feeds-rss--json)
- [Asset Management](#asset-management)
- [Static Site Generation](#static-site-generation)
- [Themes](#themes)
- [Section transitions](#section-transitions)
- [Storage](#storage)
- [Editing API](#editing-api)
- [AI Communication Layer](#ai-communication-layer)
- [Agent Interface](#agent-interface)
- [Feature Flags](#feature-flags)
- [Error System](#error-system)
- [Validation Schemas](#validation-schemas)
- [UI Pages](#ui-pages)
- [Security and threat model](#security-and-threat-model)
- [Testing](#testing)
- [API Reference](#api-reference)

---

## Architecture

```
┌───────────────────────────────────────────────────────────┐
│                    @ordinatio/cms                          │
│                                                           │
│  ┌─────────┐ ┌──────────┐ ┌────────────┐ ┌────────────┐  │
│  │ Schema  │ │ Artifacts│ │Verification│ │Dependencies│  │
│  │ Engine  │ │ + Versions│ │  + Fresh.  │ │ + Scanner  │  │
│  └────┬────┘ └────┬─────┘ └─────┬──────┘ └─────┬──────┘  │
│       │           │             │               │         │
│  ┌────┴───────────┴─────────────┴───────────────┴──────┐  │
│  │                  Core Layer                          │  │
│  │   types / errors / features / schemas                │  │
│  └─────────────────────────────────────────────────────┘  │
│                                                           │
│  ┌──────────┐ ┌──────┐ ┌─────┐ ┌──────┐ ┌────────────┐  │
│  │ Renderer │ │Feeds │ │Asset│ │ SSG  │ │AI Comms    │  │
│  │ {{refs}} │ │RSS/JS│ │Mgmt │ │Build │ │/ai/* layer │  │
│  └──────────┘ └──────┘ └─────┘ └──────┘ └────────────┘  │
│                                                           │
│  ┌─────────────────────────────────────────────────────┐  │
│  │               Agent Interface                        │  │
│  │  Proposals · Content Gaps · Staleness · Context      │  │
│  └─────────────────────────────────────────────────────┘  │
└───────────────────────────────────────────────────────────┘
         ↕ PrismaClient            ↕ Callbacks
    (database injected)      (activity + events)
```

**Key design principles:**

- **Knowledge-first** — Facts stored as structured entities. Pages render facts. No duplication.
- **Agent-first** — SEO agents propose, write, edit, and optimize content. Humans verify.
- **Dependency-tracked** — Every entity reference in content is tracked. When a fact changes, affected content is flagged stale.
- **Verification workflow** — DRAFT → PROPOSED → VERIFIED → STALE → DEPRECATED. Human approval at every publish gate.
- **Callback injection** — Zero imports from host applications. Activity logging, events, and sanitization injected at runtime.

---

## For an AI, or a first-time reader

Start with [`AGENTS.md`](./AGENTS.md): what this package is, the five things you can do, a working example (run as a test, so it cannot drift), and what not to touch. To ask the package what is installed and wired, and what is wrong:

```typescript
import { describeCms } from '@ordinatio/cms';

const report = await describeCms({ storage });
// report.package, report.theme (id, templates), report.api (every handler by group),
// report.sectionTransitions (the two fields and every word each accepts),
// report.features, report.storage (usable, pages), report.problems (each with its fix)
```

`storage` is optional. The report is plain data. A storage that is missing operations, or whose tables do not exist yet, is a problem that names the fix.

## Versioning and compatibility

The package follows [semantic versioning](https://semver.org/). What counts as its public surface, so that changing it needs a major version:

- the exports of `@ordinatio/cms`, `/schemas`, `/errors`, `/variations` and `/editor`, and their signatures;
- the Editing API and Public API: handler names, parameters, request bodies, answer bodies, status codes and limit buckets (the tables in this README);
- the host settings and the storage contract (`authorize`, `isEnabled`, `limit`, `contentChanged`, `log`, `assetStore`, `preview`; `CmsStorage`);
- the row format of both storages, so a database or a folder of files from an older version keeps working;
- error codes and what they mean.

A new handler, a new optional host setting, a new optional field or a new section is a minor version. Fixes are patch versions. Something that is to be removed is first marked deprecated in the changelog and in its own documentation for at least one minor version, and still works. Styles are keyed by the `ocms-` class prefix, which is part of the saved-page format and does not change within a major version.

The package is **ES modules only** (`import`; there is no `require` entry). From CommonJS use `await import('@ordinatio/cms')`. TypeScript consumers need `@types/node`. Supported: Node 22 or later; Zod 4 (required); React 18 or later (only for `@ordinatio/cms/editor`); a Prisma client 7.3 or later (only for Postgres storage). Publish with `pnpm publish` (it turns the workspace dependency on `@ordinatio/errors` into a real version; a bare `npm publish` would not). Check a project with `pnpm check:pack` (packs the package, installs it into an empty project and imports everything documented).

## Quick Start

You need Node 22 or later. The package is ES modules only, so use `import`.

```bash
mkdir my-site && cd my-site && npm init -y && npm pkg set type=module
npm install @ordinatio/cms
```

Save this as `site.mjs` and run `node site.mjs`. It keeps content in memory, creates a page, adds a section, changes its words, publishes the page and draws it as HTML.

```js
import {
  buildPageData, renderPage, createCmsApi, createFileStorage, memoryFileStore, describeCms,
} from '@ordinatio/cms';

const storage = createFileStorage(memoryFileStore());

// The one thing the package will not decide for you: who may edit.
// Return { userId, organizationId, storage } to allow, or a Response (401/403) to refuse.
const cms = createCmsApi({
  authorize: async () => ({ userId: 'owner', organizationId: 'my-site', storage }),
});

const call = (handler, path, method, body, params) =>
  handler(new Request(`https://site.test${path}`, { method, body: body ? JSON.stringify(body) : undefined }), params);

console.log((await describeCms({ storage })).problems); // [] means ready

const page = await (await call(cms.views.create, '/api/cms/views', 'POST',
  { title: 'About', route: '/about', template: 'default' })).json();

const withSection = await (await call(cms.views.addSection, `/api/cms/views/${page.id}/slots`, 'POST',
  { slotName: 'intro', component: 'text-cta' }, { id: page.id })).json();
const section = withSection.slots.find((slot) => slot.slotName === 'intro');

await call(cms.views.update, `/api/cms/views/${page.id}`, 'PATCH',
  { slotId: section.id, data: { heading: 'Hello from About' } }, { id: page.id });

await call(cms.views.setStatus, `/api/cms/views/${page.id}`, 'POST', { action: 'publish' }, { id: page.id });

const data = await buildPageData(storage, '/about', 'my-site'); // null if not published
const { html } = renderPage(data, {}); // a full HTML document
console.log(html.includes('Hello from About'));
```

To keep content on disk instead of in memory, use `createFileStorage(folderFileStore(fs, './content'))`. For Postgres, see [Storage](#storage). `AGENTS.md` has the same example and the rules for changing a site safely.

---

## Schema Engine

Schema types define what entity and artifact structures exist. They are the meta-layer that governs content.

### Create Schema Type

```typescript
const productSchema = await createSchemaType(db, {
  slug: 'product',
  label: 'Product',
  kind: 'entity',     // 'entity' (canonical facts) or 'artifact' (authored content)
  fields: [
    { key: 'name', label: 'Name', dataType: 'text', required: true },
    { key: 'category', label: 'Category', dataType: 'enum', required: true,
      enumOptions: ['chairs', 'shirts', 'accessories'] },
    { key: 'price_range', label: 'Price Range', dataType: 'text', required: true,
      expiresInDays: 180 },  // Auto-stale after 6 months
    { key: 'description', label: 'Description', dataType: 'rich_text', required: false },
  ],
  constraints: [
    { field: 'name', operator: 'min_length', value: 2, message: 'Name must be at least 2 characters' },
  ],
}, callbacks);
```

### Supported Data Types

| Type | Description | Example |
|------|-------------|---------|
| `text` | Plain text string | "Custom Chair" |
| `number` | Numeric value | 2500 |
| `boolean` | True/false | true |
| `date` | Date value | "2026-06-01" |
| `enum` | Choice from options | "chairs" |
| `rich_text` | HTML content | "<p>Description...</p>" |
| `url` | URL string | "https://example.com" |
| `json` | Structured JSON | { "sizes": [...] } |

### Schema Validation

```typescript
import { validateAgainstSchema } from '@ordinatio/cms';

const result = validateAgainstSchema(fields, constraints, {
  name: 'Custom Chair',
  category: 'chairs',
  price_range: '$2,500 - $8,000',
});
// → { valid: true, errors: [], warnings: [] }

// With invalid data:
const invalid = validateAgainstSchema(fields, constraints, {
  name: 'A',  // Too short
  category: 'pants',  // Not in enum
});
// → { valid: false, errors: [
//     { field: 'name', code: 'constraint_violation', message: 'Name must be at least 2 characters' },
//     { field: 'category', code: 'constraint_violation', message: 'Category must be one of: chairs, shirts, accessories' },
//     { field: 'price_range', code: 'missing_required', message: 'Price Range is required' },
//   ], warnings: [] }
```

Pure function — no database access, no side effects. Warns about unknown fields.

---

## Artifacts (Content)

Artifacts are authored content: articles, FAQ, pages, docs, release notes. Each artifact has immutable version history and a verification lifecycle.

### CRUD Operations

```typescript
// Create
const article = await createArtifact(db, {
  contentType: 'ARTICLE',
  title: 'What Makes a Good Brief?',
  slug: 'what-makes-a-good-brief',
  summary: 'Everything you need to know about writing a brief.',
  bodyHtml: '<h2>The Definition</h2><p>A good brief is...</p>',
  tags: ['brief', 'writing', 'guide'],
});
// → Creates artifact + version 1 automatically

// Read
const fetched = await getArtifact(db, article.id);
const bySlug = await getArtifactBySlug(db, 'ARTICLE', 'what-makes-a-good-brief');

// List with filters
const { items, total } = await listArtifacts(db, {
  contentType: 'ARTICLE',
  status: 'VERIFIED',
  search: 'brief',
  tags: ['writing'],
  limit: 20,
});

// Update (auto-creates new version)
await updateArtifact(db, article.id, {
  bodyHtml: '<h2>The Definition</h2><p>Updated content...</p>',
  changeNote: 'Added internal links per SEO strategy',
});

// Publish
await publishArtifact(db, article.id, 'max');

// Archive
await archiveArtifact(db, article.id);
```

### Versioning

Every body change creates an immutable version. History is never deleted.

```typescript
// Create explicit version
await createVersion(db, articleId, {
  bodyHtml: '<p>New version content...</p>',
  changedBy: 'agent:seo_writer',
  changeNote: 'Keyword optimization pass',
});

// List versions (newest first)
const { versions, total } = await getVersions(db, articleId);
// → [{ version: 3, changeNote: 'Keyword optimization' }, { version: 2, ... }, ...]

// Get specific version
const v2 = await getVersion(db, articleId, 2);

// Rollback (creates a NEW version with old content — history preserved)
await rollbackToVersion(db, articleId, 1);
// → Creates version 4 with version 1's content
```

### Content Types

| Type | Slug Example | Use Case |
|------|-------------|----------|
| `ARTICLE` | `/articles/brief-guide` | Blog posts, guides, news |
| `PAGE` | `/about` | Static pages (about, services, contact) |
| `FAQ` | `/faq/pricing` | Questions and answers |
| `DOC` | `/docs/measurement-guide` | Technical documentation |
| `RELEASE_NOTE` | `/releases/spring-2026` | Changelog, updates |

---

## Verification System

### State Machine

```
DRAFT → PROPOSED → VERIFIED → STALE → DEPRECATED
  ↑        ↓          ↓         ↓
  └── (rejected) ──┘  └── DRAFT (re-edit)
                       └── PROPOSED (re-verify)
                       └── VERIFIED (mark as current)
```

| Transition | Meaning | Who |
|-----------|---------|-----|
| DRAFT → PROPOSED | Submitted for review | SEO Editor agent |
| PROPOSED → VERIFIED | Approved and published | Human (Max) |
| PROPOSED → DRAFT | Rejected — needs more work | Human |
| VERIFIED → STALE | Referenced facts changed | Freshness Monitor (auto) |
| STALE → VERIFIED | Confirmed still current | Human ("Mark as Current") |
| STALE → DRAFT | Needs rewrite | Human or agent |
| Any → DEPRECATED | Archived permanently | Human |

```typescript
import { canTransition, transition, getStatusLabel, getStatusBadge } from '@ordinatio/cms';

canTransition('DRAFT', 'PROPOSED');  // true
canTransition('DRAFT', 'VERIFIED'); // false (must go through PROPOSED)

transition('DRAFT', 'PROPOSED');    // returns 'PROPOSED'
transition('DRAFT', 'VERIFIED');    // throws CMS_200

getStatusLabel('VERIFIED');  // 'Published'
getStatusLabel('STALE');     // 'Needs Update'

getStatusBadge('VERIFIED');  // { label: 'Published', variant: 'default', color: 'green' }
getStatusBadge('STALE');     // { label: 'Needs Update', variant: 'outline', color: 'amber' }
```

### Verification Mutations

```typescript
// Submit for review
await proposeVerification(db, 'artifact', articleId, 'agent:seo_editor');

// Approve (human)
await approveVerification(db, 'artifact', articleId, 'max');

// Reject with reason
await rejectVerification(db, 'artifact', articleId, 'Needs more detail on fabric selection', 'max');

// Mark stale (auto — freshness monitor)
await markStale(db, 'artifact', articleId, '3 referenced facts have changed', 'system:freshness');

// Confirm still current (human — stale but content is accurate)
await markAsCurrent(db, 'artifact', articleId, 'max');

// Archive permanently
await deprecate(db, 'artifact', articleId, 'Replaced by new article', 'max');
```

Every transition creates a `CmsVerificationEvent` audit record with `fromStatus`, `toStatus`, `reason`, `verifiedBy`, and `timestamp`.

### Freshness Monitor

The killer feature. Automatically detects when published content becomes stale because referenced entity facts have changed.

```typescript
// Run freshness check (call periodically via cron)
const report = await checkFreshness(db);
// → {
//   checkedAt: '2026-04-09T10:00:00Z',
//   totalPublished: 28,
//   totalStale: 4,
//   newlyStale: 2,
//   artifacts: [
//     { id: 'art_1', title: 'Pricing Guide', staleDependencies: 3, markedStale: true },
//     { id: 'art_2', title: 'About Page', staleDependencies: 1, markedStale: true },
//   ]
// }

// Get stale content prioritized by urgency
const queue = await getRefreshQueue(db, { limit: 10 });
// → Sorted by staleDependencies count (worst first)

// Overall score (0-100)
const score = await getFreshnessScore(db);
// → 85 (85% of published content is current)
```

---

## Dependency Tracking

Tracks where every entity fact appears in content. When facts change, dependent content is flagged.

### Reference Scanner

Scans content for `{{entityType.entityId.fieldKey}}` references:

```typescript
import { scanForReferences, hasReferences, countReferences } from '@ordinatio/cms';

const refs = scanForReferences(
  '<p>Our chairs range from {{product.chair-001.price_range}} with {{product.chair-001.production_days}} delivery.</p>'
);
// → [
//   { entityType: 'product', entityId: 'chair-001', fieldKey: 'price_range', raw: '{{product.chair-001.price_range}}' },
//   { entityType: 'product', entityId: 'chair-001', fieldKey: 'production_days', raw: '{{product.chair-001.production_days}}' },
// ]

hasReferences(content);   // true/false
countReferences(content); // 2
```

Pure functions — no database access. Deduplicates automatically.

### Impact Analysis

```typescript
// What content uses this entity's facts?
const dependents = await getDependents(db, 'product', 'chair-001');
// → [{ artifactId, artifactTitle, artifactType, targetFieldKey, isStale }]

// What facts does this article reference?
const deps = await getArtifactDependencies(db, articleId);

// If I change chair.price_range, what breaks?
const impact = await getImpactAnalysis(db, 'product', 'chair-001', 'price_range');
// → { totalArtifacts: 4, dependents: [...] }

// Refresh dependencies after content edit (re-scans for references)
await refreshDependencies(db, articleId, newBodyHtml);

// Mark all dependencies on an entity as stale
await markDependenciesStale(db, 'product', 'chair-001', 'price_range');

// Clear stale flags after content is updated
await clearStaleDependencies(db, articleId);
```

---

## Artifact Renderer

Resolves `{{entityType.entityId.fieldKey}}` references in content by fetching live values from the knowledge graph.

```typescript
import { renderArtifact } from '@ordinatio/cms';
import type { EntityFieldResolver } from '@ordinatio/cms';

// Provide a resolver that fetches entity field values
const resolver: EntityFieldResolver = async (entityType, entityId, fieldKey) => {
  // Fetch from @ordinatio/entities or your own data source
  return {
    value: '$2,500 - $8,000',
    confidence: 0.95,
    source: 'manual',
    isStale: false,
  };
};

const result = await renderArtifact(bodyHtml, resolver);
// → {
//   html: '<p>Our chairs range from $2,500 - $8,000...</p>',
//   resolvedRefs: [{ ref, value, found: true, stale: false, confidence: 0.95, source: 'manual' }],
//   unresolvedCount: 0,
//   staleCount: 0,
// }
```

**Behavior:**
- Resolved references are replaced with formatted values
- Unresolved references are left as-is (template syntax preserved for editor visibility)
- Stale references are resolved but flagged in `resolvedRefs`
- Booleans format as "Yes"/"No", arrays as comma-separated, dates as locale strings
- Resolver errors are caught gracefully — reference stays as template syntax

---

## Feeds (RSS + JSON)

Generate standard feeds from published content. No external dependencies.

```typescript
import { generateRSS, generateJSONFeed, getFeedItems } from '@ordinatio/cms';

// Get published content ready for feeds
const items = await getFeedItems(db, { contentType: 'ARTICLE', maxItems: 50 });

// Generate RSS 2.0
const rss = generateRSS({
  title: 'Example Studio',
  description: 'News from the studio',
  siteUrl: 'https://site.example.com',
  feedUrl: 'https://site.example.com/feeds/rss.xml',
}, items);
// → Valid RSS 2.0 XML with Atom self-link

// Generate JSON Feed 1.1
const json = generateJSONFeed(config, items);
// → JSON Feed 1.1 compliant (https://jsonfeed.org/version/1.1/)
```

**RSS features:** Atom self-link, per-item categories, author, pubDate, GUID, XML escaping.

**JSON Feed features:** ISO dates, content_html, author objects, tags array.

---

## Asset Management

Store metadata for images, documents, and files. Actual file storage is delegated to the app layer (Vercel Blob, S3, etc.).

```typescript
// Register an asset (after uploading the file)
const asset = await createAsset(db, {
  filename: 'chair-collection-hero.jpg',
  mimeType: 'image/jpeg',
  size: 245000,
  storageUrl: 'https://blob.vercel.com/abc123',
  altText: 'Custom chair collection displayed in our showroom',
});

// Update metadata
await updateAssetMetadata(db, asset.id, { altText: 'Updated description' });

// List with filters
const { items } = await listAssets(db, { mimeType: 'image', search: 'chair' });

// Delete (record only — app handles file deletion)
await deleteAsset(db, asset.id);
```

---

## Static Site Generation

Resolves CMS views into fully hydrated page data. The consuming app (Next.js ISR, static export) renders the output.

```typescript
import { buildPageData, buildSiteIndex } from '@ordinatio/cms';

// Build data for a single page
const page = await buildPageData(db, '/products/chairs');
// → {
//   route: '/products/chairs',
//   title: 'Custom Chairs',
//   template: 'product-detail',
//   slots: [
//     { name: 'hero', component: 'ProductHero', data: {...}, props: {...} },
//     { name: 'features', component: 'FeatureList', data: {...} },
//   ],
//   builtAt: '2026-04-09T10:00:00Z',
// }

// Build site index (for sitemaps)
const index = await buildSiteIndex(db);
// → { routes: [{ route, title, template, publishedAt }], totalPages: 12 }
```

**Data sources for view slots:**
- `artifact` — Single content item by slug
- `artifact_list` — List of content items by type/tags
- `schema_type` — Entity type with field definitions
- `static` — Static props passed through

---

## Themes

The engine owns rendering, the section catalog and theme resolution. A **theme** owns everything that identifies one site: its brand colour, its page templates, and the hosts its sections may talk to. Engine code names no site.

```typescript
import { activateTheme, getActiveTheme, neutralTheme, themeStudio } from '@ordinatio/cms';
import type { CmsTheme } from '@ordinatio/cms';
```

| Field | What it is |
|-------|-----------|
| `id`, `name` | Identifier and display name |
| `palette.brand` | Literal colour baked into section stylesheets as the `var(--feature-blue, …)` fallback. To change it, pass a new `palette` object: stylesheets are cached per palette object |
| `baseTheme` | `ThemeConfig` used when a section renders outside a page template (single-section previews) |
| `templates` | Page templates on offer, in gallery order. Must include one with id `default` |
| `integrations.bookingWidgetBaseUrl` | Origin of the booking widget. Omit it and the footer renders without the widget |
| `sectionTransitions` | Optional. How sections hand over while a visitor scrolls, for every section with no pick of its own: `{ in, out }`. See [Section transitions](#section-transitions) |

**Which theme is active**

- Importing the package root activates `neutralTheme`, the engine's brand-free theme.
- **Until you activate your own theme, pages use the neutral look**: no brand colour, a plain `default` template, and no booking widget. A footer given `bookingTitle` and `bookingTypeSlug` loads the widget only from the active theme's `integrations.bookingWidgetBaseUrl`. Activate your theme in a module every entry point imports.
- `activateTheme(theme)` switches: the palette, base theme and integrations change, and the outgoing theme's templates are replaced by the incoming theme's. Templates you registered yourself with `registerTemplate()` stay, in the same gallery position.
- `themeStudio` is a small, complete second theme (a design studio: home, about, journal and contact templates, its own colours and starter words, no external hosts). Copy `src/themes/studio/` as the pattern for your own.
- `neutralTheme` is the engine's own brand-free theme: a plain `default` template plus the generic `hub` and `spoke-article` templates.
- A theme without a `default` template is refused with `CMS_349`; a booking host that is not a bare https origin (`https://host`, or `https://host:port` for a non-default port; lowercase, no path or trailing slash) is refused with `CMS_350`; a `palette.brand` that is not a CSS colour is refused with `CMS_351`.
- A refused or failed switch leaves the previous theme fully in place.

**Writing your own theme**

```typescript
import { activateTheme, neutralTheme, type CmsTheme } from '@ordinatio/cms';

const myTheme: CmsTheme = {
  ...neutralTheme,
  id: 'acme',
  name: 'Acme',
  palette: { brand: '#0b6e4f' },
  integrations: { bookingWidgetBaseUrl: 'https://booking.acme.example' },
};

activateTheme(myTheme);
```

Call `activateTheme()` once at startup, before rendering. The booking host is a theme value, never a page or section prop: page content must not be able to choose which origin's script runs on the site, and your Content-Security-Policy must allow that same host.

**Theme-writing checklist**

1. Give it an `id`, a `name` and a `palette.brand` that is a CSS colour.
2. Provide a template with id `default`; every template needs a `collection` and a `documentWrapper` (use `standardDocumentWrapper`).
3. Fill `sectionDefaults` for every section your templates use: a section with no entry starts empty when added in the editor or previewed (a template's own slots take whatever words the page stores).
4. Leave `integrations` empty unless you host a booking widget on a bare https origin.
5. Activate it once at startup, then render each template with its starter words and lock the bytes, as `themes/studio/index.test.ts` does.

**The `ocms-` class prefix**

Every section's CSS classes start with `ocms-`, whatever the theme. It stays for the first release: saved pages, page-level custom CSS and stored content already refer to those names, and renaming them silently breaks live pages. Do not rename or hand-edit them. A later rename would mean a versioned prefix setting, a one-time rewrite of saved CSS and content, and a compatibility period where both prefixes render; none of that is built.

**Stylesheets that depend on the theme**

A section stylesheet containing a theme value is registered as a function of the palette, wrapped in `themedCss()` so it is built once per palette:

```typescript
import { registerSection, themedCss } from '@ordinatio/cms';

registerSection(meta, render, themedCss(({ brand }) => `.my-card:hover { color: var(--feature-blue, ${brand}); }`));
```

---

## Section transitions

While a visitor scrolls, each section of a page can hand over to the next with a chosen move. There are two basic moves:

- **Slide over**: the next section slides up and covers the one being looked at. The covered one stays put.
- **Slide up**: the current section lifts away and shows the next one, which is already there underneath and stands perfectly still.

Each section has two settings, saved next to its other fields: `transitionIn` (how it comes in) and `transitionOut` (how it goes out). Both moves have livelier forms.

**Nothing moves unless you pick something.** A page where no section has a pick, and whose theme and template set no default, renders exactly as before: no extra element, no extra CSS, no script.

**How it comes in** (`transitionIn`), when it slides over the section before it:

| Word | What you see |
|------|--------------|
| `over` | Plain slide over |
| `tilt-right` | Crooked card: it comes up tilted and smaller, right side first, with a belly in its top edge, and straightens as it fills the window |
| `tilt-left` | The same, left side first |
| `pull` | Thumb pull: a bell-shaped bump in its top edge that flattens |
| `wave` | A row of round humps along its top edge, like a scalloped sticker |
| `zigzag` | Rounded teeth along its top edge, like a torn ticket |
| `porthole` | It stands still and shows through a circle that grows |
| `curtains` | It stands still and opens from the middle to both sides |

**How it goes out** (`transitionOut`):

| Word | What you see |
|------|--------------|
| `stay` | Plain: it stays, and the next section slides over it |
| `sink` | It stays and shrinks back, like a card pushed into the deck, while the next section comes over it |
| `sink-tilt-right`, `sink-tilt-left` | The same, with a tilt |
| `up` | Plain slide up: it lifts away and shows the next section |
| `up-tilt-right`, `up-tilt-left` | It slides up crooked and a little smaller |
| `up-melt` | It slides up, and a drip grows from its bottom edge |
| `up-teeth` | It slides up, with rounded teeth along its bottom edge |
| `up-peel` | Sticker peel: it does not slide. It stays put and is peeled away from its bottom right corner until it is gone |

**Setting a pick.** Send the two fields with the section's other fields through `cms.views.update` (in `data`, or in `content` for a section that follows a variation). Leave a field out, or send an empty string, for no pick. As with every save of `data`, send all of the section's fields, not only the two new ones.

```js
await call(cms.views.update, `/api/cms/views/${page.id}`, 'PATCH',
  { slotId: section.id, data: { heading: 'Hello', transitionIn: 'pull', transitionOut: 'sink' } }, { id: page.id });
```

A word that is not in the tables is refused with 400 and code `CMS_279`; the answer names the field and lists the words allowed. `getSectionFieldSchema(id).transitions` lists the two settings with every word that section accepts, and `describeCms().sectionTransitions` lists them all. The generic section form (`@ordinatio/cms/editor`) shows them as two dropdowns under the section's own fields.

**A default for every section.** A theme (`CmsTheme.sectionTransitions`) or one page template (`TemplateDefinition.sectionTransitions`) can set `{ in, out }` for every section that has no pick of its own. The template's default wins over the theme's; a section's own pick wins over both. A default with an unknown word is refused with `CMS_352` when the theme is activated or the template registered.

**Rules worth knowing**

- **Once one section on a page has a pick (or a default applies), the whole page hands over section by section.** A section with no pick then takes the plain moves: it comes in with `over` and goes out with `stay`.
- **The top bar and the bottom bar never take a move.** The bottom bar lies above every section.
- **Calm sections only get the plain moves.** A section people press things in (the two questions-and-answers sections, `faq-accordion` and `faq-feature`) accepts only `over`, `stay` and `up`. A lively default is turned into its plain form for them. Your own section can ask for the same with `transitions: 'calm'` in its definition (`'none'` for no moves at all).
- **A revealed section must fit in the window.** If it is a little too tall, its empty space above and below is trimmed. If it is still too tall, the hand-over falls back to slide over. `porthole` and `curtains` have the same rule.
- **A revealed section cannot lift away itself.** When two neighbours both ask for a slide up, the first one falls back to slide over.
- **A revealed section was already there**, so its own `transitionIn` is not played, and it always goes out the plain way: it stays and gets covered.
- **Not every pair of picks can be played on one section.** When a section slides up on its way out, a crooked way in (`tilt-right`, `tilt-left`) and the two openings (`porthole`, `curtains`) are not played; the shaped edges (`pull`, `wave`, `zigzag`) are. A section that came in through `porthole` or `curtains` always goes out the plain way.
- **Time to stand.** A covered section first fills the window, and the next one waits about a third of the window's height before it comes in. A section taller than the window scrolls through to its end before it stays.
- **When a visitor presses something that changes a section's height** (opens a question, switches a tab), the thing they pressed stays where it was.
- **Off in the editor.** The edit-mode preview (`editMode`) never moves sections.
- Sections that already stack by themselves (the `ocms-section--wipe` look) lose that inside a page with transitions: the transitions take over.

**Fallbacks.** The browser plays every move itself; a small script only measures the sections (once, and again when the window or a section changes size) and labels them.

| Situation | What the visitor gets |
|-----------|-----------------------|
| No JavaScript | The page scrolls the plain way |
| A browser that cannot tie an animation to the scroll | The two plain moves (slide over, slide up), nothing lively |
| The visitor asked for less motion (`prefers-reduced-motion`) | The two plain moves, nothing lively |
| A browser without sticky positioning | The page scrolls the plain way |

**Colors.** Two CSS variables, set anywhere above the sections (for example on `:root` in the page's custom CSS or your theme's stylesheet): `--ocms-transition-shadow` is the color of every shadow the moves throw (default black), and `--ocms-transition-peel-back` is the pale back of the sticker in `up-peel` (default a warm white). The color of a shaped edge is read from the section itself.

**What is added to the page.** Each section is wrapped in `<div class="ocms-transition" data-ocms-transition="in/out">`, one stylesheet (`<style data-ocms-transitions>`) follows the sections' own CSS, and one inline script (`<script data-ocms-transitions>`) ends the body. The script takes nothing from the visitor, the address or the network: the words are written by the server from the fixed list, and the script ignores any word it does not know. If your Content-Security-Policy allows inline scripts by nonce, pass `renderPage(data, { scriptNonce })`. The script itself is exported as `SECTION_TRANSITIONS_SCRIPT` if you would rather allow it by hash.

To see every move on one page: `pnpm build && node scripts/section-transitions-demo.mjs`, then open `prototypes/section-transitions/demo.html`.

---

## Storage

Every read and write the CMS makes goes through one contract, `CmsStorage`: a table object per CMS model (`cmsView`, `cmsArtifact`, …) with the find/create/update operations the CMS uses, plus `$transaction`. `CMS_STORAGE_OPERATIONS` lists exactly which operations each table must offer.

**Postgres (Prisma)**

Postgres storage is your own Prisma client, used unchanged:

```typescript
import { createPostgresStorage, createArtifact } from '@ordinatio/cms';

const storage = createPostgresStorage(prisma); // once, at start-up
await createArtifact(storage, organizationId, input);
```

`createPostgresStorage()` refuses a client generated without the CMS models (`CMS_360`, with the missing operations listed). It inspects the client only and runs no query: a project that added the models but never ran setup gets the database's own "table does not exist" error on its first CMS query.

**Creating the tables**

The package prints the SQL; your own database tool runs it. It never opens a database connection or reads a database URL itself.

```bash
npx ordinatio-cms setup-sql | psql -v ON_ERROR_STOP=1 "$DATABASE_URL"
npx ordinatio-cms setup-sql --schema tenant_a | psql -v ON_ERROR_STOP=1 "$DATABASE_URL"
```

(Run `npx` from a project where `@ordinatio/cms` is installed.)

In a script, put `set -o pipefail` first. Without it, if the first command fails (a bad `--schema`, or the package not being installed), `psql` receives nothing, creates nothing, and still exits 0.

- Adds whatever is missing of the 15 CMS tables, their indexes, the links between them and three enum types. Safe to run twice.
- It never drops or renames anything and never changes a column or a row. On a table that already exists it can only add an index or a link the table lacks; if existing rows would break that rule, the database refuses and nothing is changed.
- The script is one transaction of its own (`BEGIN` … `COMMIT`), so it is all-or-nothing in any SQL tool. `-v ON_ERROR_STOP=1` makes `psql` stop and report a failure with a non-zero exit code instead of carrying on to the end.
- **Schema.** The script selects a schema for its own transaction only: `public`, or the one you pass with `--schema`. It does not follow the connection's `search_path`, because tables in a schema your database client does not read look exactly like no tables. Pass the schema your client reads:
  - Prisma 7: the `schema` option of the driver adapter, or `public` if you set none.
  - Older Prisma: the name in `?schema=…` on your `DATABASE_URL`, or `public` if there is none.
  The schema must already exist.
- If your `DATABASE_URL` carries `?schema=…`, remove it for `psql`, which rejects that parameter.
- It does not add columns to a table that exists with an older shape. Compare against `sql/setup.sql` if you suspect that.
- Then copy `node_modules/@ordinatio/cms/prisma/cms.prisma` into your Prisma schema and regenerate your client. The models have no relations to anything outside the CMS.

From code, inside one transaction (the schema is selected for that transaction only). Give it a generous timeout: the statements run one at a time, and Prisma's default five seconds is not enough over a slow link to a remote database.

```typescript
import { setupCmsTables } from '@ordinatio/cms';

await prisma.$transaction(
  tx => setupCmsTables(sql => tx.$executeRawUnsafe(sql), { schema: 'public' }),
  { timeout: 60_000, maxWait: 10_000 },
);
```

`schema` is required. A refused statement raises `CMS_361`; a schema name that is not a plain identifier raises `CMS_362`.

**Files (no database)**

A site can run with no database at all. Each row is one JSON file, in a folder named after its table:

```typescript
import * as fs from 'node:fs/promises';
import { createFileStorage, folderFileStore, buildPageData } from '@ordinatio/cms';

const storage = createFileStorage(folderFileStore(fs, './content'));
const page = await buildPageData(storage, '/', '');
```

```
content/
  cmsView/<id>.json        one page
  cmsViewSlot/<id>.json    one section of a page
  cmsArtifact/<id>.json    one article
  …
```

- A file holds exactly the columns of the matching database table, so content can move to Postgres later unchanged.
- Files are read afresh on every call. Edit one by hand, or pull a change from version control, and the next render shows it. A file may leave out any column that has a fixed default; a file with an unknown column, a wrong value or a name that does not match its `id` is refused (`CMS_365`, naming the file) rather than half-read.
- File storage applies the database's rules on a value: required columns, types, maximum lengths, the whole-number range, allowed values, unique keys (`P2002`), a child needing its parent (`P2003`), and removal of a row's children with it. A refused value raises `CMS_364`.
- An `id` is the file's name: lower-case letters, digits, `_` and `-`, at most 64. Capitals are refused because many disks treat `Home.json` and `home.json` as one file.
- Dates in a file are ISO text with a time zone (`2026-03-07T10:00:00Z`). Anything looser is refused, since it would mean a different moment on a different machine.
- It implements what the CMS itself asks of storage. A filter or option beyond that is refused with `CMS_363`, never answered loosely, and is refused the same way whether or not the table has rows.
- **Text order.** File storage sorts text by its bytes: capitals before lower case, accented letters last. A database set up with a language collation (the usual default) sorts those differently, so a list ordered by a text column can come out in another order after moving to Postgres. Everything else about ordering matches, including where empty values go.
- Writes and transactions run one at a time; a transaction writes its files only when it finishes, and puts them back if writing fails partway (`CMS_366`, naming any file it could not put back). A write that waits more than five seconds for its turn gives up with `CMS_367`; the `lockWaitMs` option of `createFileStorage` changes the limit. Inside `$transaction`, make every call through the handle the callback receives.
- Do not edit a file by hand while the CMS is in the middle of saving that same row; the save writes what it read at its start.

**Where edits are saved in file mode.** On the machine the CMS runs on: `folderFileStore` writes into the folder it was given, and you commit and deploy those files like any other change. That chairs editing on your own computer or on a server with a disk that persists. A host whose disk is thrown away between requests (most serverless hosting) cannot keep edits this way; there, render from files and edit locally, or use Postgres. One process should own the writing: two processes writing the same folder are not guarded against each other.

Anywhere else files can live is four functions (`CmsFileStore`: `list`, `read`, `write`, `remove`). `memoryFileStore()` is the built-in second one, for tests and previews.

**Moving content between storages**

```typescript
import { asCmsStorage, copyCmsContent } from '@ordinatio/cms';

// files -> Postgres, once the tables exist and are empty
await prisma.$transaction(tx => copyCmsContent(fileStorage, asCmsStorage(tx)), { timeout: 60_000, maxWait: 10_000 });
```

It copies every row of every table the storage contract covers, keeping ids and timestamps, and works in either direction. The destination must hold no CMS content (`CMS_368`); run it inside one transaction so a failure leaves the destination empty.

- Rows are written one at a time. Give the transaction a time limit to match the site: over a link to a hosted database, allow about a minute per thousand rows.
- Going from Postgres to files, a row whose `id` has capitals or other characters a file name cannot safely hold is refused (`CMS_364`) and nothing is copied.
- The `CmsTemplateCollection` table is created by setup but is not part of the storage contract, so it is not copied.

**Writing another adapter**

An adapter is any object that satisfies `CmsStorage`. Two failures must be reported by `code` because the CMS reacts to them (`CMS_STORAGE_ERROR_CODES`): `P2002` when a write breaks a uniqueness rule, naming the columns that collided (the CMS retries a version-number collision and reports any other), and `P2025` when the row an update or delete targeted does not exist.

`CMS_STORAGE_BEHAVIOR` is the list of behaviours both built-in adapters are held to. Run it against yours, on a test database (each case leaves its rows behind):

```typescript
import { CMS_STORAGE_BEHAVIOR } from '@ordinatio/cms';

for (const behaviour of CMS_STORAGE_BEHAVIOR) {
  it(behaviour.name, () => behaviour.run(storage));
}
```

The cases follow the Postgres adapter where a choice had to be made: the keys of a stored JSON object come back shortest first and then in byte order, `%` and `_` in a text search are wildcards (as they are in an equality that ignores case), an update given no columns leaves `updatedAt` alone, and inside a transaction an update that finds no row fails alone while a duplicate loses the whole transaction. A unique violation must also say which columns collided, in a form `uniqueViolationColumns(error)` can read, because the CMS retries only a version-number collision.

The cases cannot hold every value an adapter might alter, so also prove yours keeps content exactly: fill file storage with `seedFullCmsContent()` (a row per table with every column filled, awkward and empty values included), copy it into your adapter and back into a second file storage, and compare the files.

```typescript
const before = memoryFileStore();
await seedFullCmsContent(createFileStorage(before));
await copyCmsContent(createFileStorage(before), yours);          // inside a transaction on `yours`
expect(await columnsNeverFilled(yours)).toEqual([]);
const after = memoryFileStore();
await createFileStorage(after).$transaction(tx => copyCmsContent(yours, tx));
expect(after.snapshot()).toEqual(before.snapshot());
```

---

## Editing API

The CMS answers editing requests but has no login of its own. It never reads a cookie, a session or a user table. Your application tells it, once per request, who is asking and which site they may edit; every handler runs inside that answer.

```ts
import { createCmsApi, createFileStorage, folderFileStore } from '@ordinatio/cms';
import * as fs from 'node:fs/promises';

const storage = createFileStorage(folderFileStore(fs, './content'));

export const cms = createCmsApi({
  async authorize(request) {
    const user = await myLogin(request);                       // your own check
    if (!user) return new Response('Sign in first', { status: 401 });
    return { userId: user.id, organizationId: 'my-site', storage };
  },
});
```

Each handler takes a web `Request` and returns a web `Response`, so it mounts in any framework. In Next.js:

```ts
// app/api/cms/sections/route.ts
import { cms } from '@/lib/cms';
export const GET = (request: Request) => cms.sections.list(request);
```

What the host supplies:

| Hook | Required | What it decides |
|---|---|---|
| `authorize(request)` | yes | Returns `{ userId, organizationId, storage }` for a caller who may edit, or the `Response` that refuses them. `createCmsApi` throws `CMS_370` without it. Anything else it returns is not a grant: the caller gets a 500 with code `CMS_371` and the handler does not run. |
| `isEnabled(feature, access)` | no | Switch a part of the CMS off for a caller; the request is answered 503 with `{ error, message, code: 'FEATURE_DISABLED', ref }` (a handler's second switch, where it has one, answers with its own body). Only `true` (or a promise of it) counts as on. Left out, everything is on. Features: `CMS_ENABLED`, `CMS_SECTION_PRESETS`, `CMS_SECTION_VARIATIONS`, `CMS_CUSTOM_TEMPLATES`, `CMS_PAGE_CUSTOM_CSS`. |
| `limit(access, bucket, kind)` | no | Return a `Response` (usually 429) to turn away a caller who is asking too often, or `null` to let the request through; any other answer stops the request. It is asked only by handlers that declare a limit; the table below says which. Left out, there is no limit. |
| `contentChanged(access, change)` | no | Told after a write that changes what visitors see: `{ scope: 'site' }`, or `{ scope: 'page', route }`. A host that keeps rendered pages refreshes them here. If it throws, the request is answered 500 although the content was saved. Left out, nothing happens. |
| `assetStore` | no | Where uploaded files are kept: `{ maxUploadBytes, put(pathname, file, { contentType }) → { url }, delete(url) }`. The CMS stores no file bytes: it checks the file's type and size, hands it to `put`, and keeps the address that comes back; if saving the row then fails it calls `delete`. Left out, `cms.assets.upload` answers 501. |
| `preview` | no | How previews look: `{ assetUrl?(assetId), baseUrl?(), brandVisual?(access) }`. `assetUrl` is where an uploaded asset is shown from (default `/api/cms/assets/<id>`); `baseUrl` is the origin relative links resolve against (default none); `brandVisual` returns `{ primaryColor?, secondaryColors?, typography? }` for the site, and a failure there previews the page unthemed with a warning. |
| `log` | no | Receives unexpected failures with the same code and reference the caller was given, plus notices (`info`, `warn`) such as a refused request or a finished write, and failures a handler answers under a code of its own (`error`). Left out, failures go to `console.error` and notices are dropped. |

`organizationId` is the site a request may touch: handlers filter what they read by it, so one storage can hold several sites. A single-site project returns the same value every time.

An unexpected failure is answered `500` with `{ error, code, ref }`; the cause goes to `log` (or the console), never to the caller.

Things the host keeps:

- **Routing.** A handler does not look at the HTTP method or path; mount each one on the route and method you want.
- **Route parameters.** Handlers that need them take a plain object as the second argument. Next.js hands them over as a promise: `cms.x.y(request, await context.params)`.
- **The request body.** `authorize` receives the same `Request` the handler will read, so read headers and cookies there, not the body.

Handlers available now:

| Handler | What it returns | Feature | Limit |
|---|---|---|---|
| `cms.assets.list` | The site's uploaded files, newest first, as `{ items, total }`; each item has `id`, `filename`, `mimeType`, `size`, `altText`, `createdAt` and no address. `?limit=` (1 to 100, default 50) and `?offset=`; a value that is not a number falls back to the default | `CMS_ENABLED` | none |
| `cms.assets.upload` | Adds one file from a multipart form: `file` and optional `altText`. The file must be one of the listed image or video types and no larger than the store's `maxUploadBytes`; it is kept under the site's own path with a random id. 201 with `{ id, filename, mimeType, size, altText }`; 400 for no file, a type that is not allowed or a file too large; 500 `CMS_275` if the store fails, `CMS_276` if the row cannot be saved (the stored file is then deleted); 501 when the host sets no `assetStore` | `CMS_ENABLED` | `cms-asset-upload`, `upload` |
| `cms.content.list` | The site's content (articles, FAQs, docs, release notes, pages), most recently changed first, with counts of versions and dependencies. `?type=` (or `ALL`), `?status=`, `?search=` (title or summary, any case), `?limit=` (1 to 100, default 20), `?offset=`. Answers `{ items, total, limit, offset }`; a value outside the lists or bounds is a 400 | `CMS_ENABLED` | none |
| `cms.content.create` | Starts a draft with its first version. Body: `{ contentType, title, slug, summary?, bodyHtml?, tags?, schemaTypeId? }`; the slug is lower case letters, digits and hyphens. The signed-in editor becomes the author. 201 with the content; 400 for a body that fails validation; 409 (`CMS_121`) when the site already has that slug for that type | `CMS_ENABLED` | `cms-content-create`, `create` |
| `cms.content.get` | One piece of content with its ten newest versions and its dependencies. Parameter: `id`. 404 for an unknown id or another site's | `CMS_ENABLED` | none |
| `cms.content.update` | Edits the content and saves the edit as a new version. Parameter: `id`. Body: `{ title?, summary?, bodyHtml?, tags?, changeNote? }`. 200 with the content; 400 for a body that fails validation; 404 for an unknown id or another site's | `CMS_ENABLED` | `cms-content-update`, `update` |
| `cms.content.act` | Moves content between verification states and records who did it and why. Parameter: `id`. Body: `{ action: 'publish' \| 'archive' \| 'propose' \| 'approve' \| 'reject' \| 'mark-current', reason? }`, giving VERIFIED, DEPRECATED, PROPOSED, VERIFIED, DRAFT and VERIFIED; publish and approve also stamp the publishing time. Any state may move to any other, archived content included. 200 with the content; 400 for a body that fails validation; 404 for an unknown id or another site's | `CMS_ENABLED` | `cms-content-action`, `update` |
| `cms.customTemplates.list` | The templates the site captured from its own pages, in the shape a page is started from | `CMS_ENABLED` | `cms-custom-template-list`, `read` |
| `cms.customTemplates.capture` | Captures a page's sections as a new template. Body: `{ name, category, description?, collection? }` plus exactly one of `viewId` or `route`. 201 with the template; 400 for a bad body, the locked master page, or a section that cannot be captured; 404 for an unknown page; 409 for a name already in use. Also needs `CMS_CUSTOM_TEMPLATES`: while that is off the answer is 400, not 503 | `CMS_ENABLED` | `cms-custom-template-capture`, `create` |
| `cms.globalSections.get` | A section every page shares. Parameter: `key` (`navigation` or `footer`). 400 for another key, 404 until it has been saved once | `CMS_ENABLED` | none |
| `cms.globalSections.update` | Sets what a shared section shows, creating it on the first save. Parameter: `key`. Body: `{ props }`. Reports `{ scope: 'site' }` to `contentChanged` | `CMS_ENABLED` | `cms-global-section-update`, `update` |
| `cms.health.summary` | Counts of published, draft, out-of-date, waiting and retired content, out-of-date dependencies, the site's entity types, and a 0-100 score | `CMS_ENABLED` | none |
| `cms.knowledge.list` | The site's active schema types with their fields; `?kind=` picks the family, `entity` by default | `CMS_ENABLED` | none |
| `cms.knowledge.get` | One schema type with its fields and the content that uses it (first 50, with counted totals). Parameter: `slug`. 404 for an unknown slug | `CMS_ENABLED` | none |
| `cms.knowledge.update` | Changes a schema type's label, description or fields and moves its version on by one. Parameter: `slug`. Body: any of `{ label, description, fields }`. 400 for a bad body, 404 for an unknown slug | `CMS_ENABLED` | `cms-knowledge-update`, `update` |
| `cms.pages.assemble` | Builds a draft page from an ordered list of section and variation names. Body: `{ title, route?, sections: [{ section, variationName }] (1 to 50), dryRun? }`. Every name must match exactly: if any does not, nothing is built and every miss is listed (409 `CMS_271`). The address defaults to a slug of the title, and the sections follow the named variations. `dryRun: true` answers the plan and whether the address is free, writing nothing. 201 `{ view, slots }`, or 200 `{ route, title, slots }` for a preview; 400 for a body that fails validation; 409 `CMS_273` for an address the site already uses; 500 `CMS_272` if the write fails. A preview is limited under `cms-page-assemble-preview` (`read`), everything else, a body that is not JSON included, under `cms-page-assemble` (`create`). Also needs `CMS_SECTION_VARIATIONS` (503 while off) | `CMS_SECTION_PRESETS` | by body, as described |
| `cms.pageTemplates.list` | The page templates the site saved from its own pages, newest first | `CMS_ENABLED` | none |
| `cms.pageTemplates.save` | Saves a page's sections as a named template. Body: `{ viewId, name, description? }`. 201 with the template; 400 for a bad body or a page with no sections, 404 for an unknown page, 409 for a name already in use | `CMS_ENABLED` | `cms-page-template-create`, `create` |
| `cms.pageTemplates.remove` | Deletes one saved template. Parameter: `id`. 204, or 404 for an unknown id | `CMS_ENABLED` | none |
| `cms.preview.page` | One page, drafts included, as an HTML document for the editor's frame, never cached. Parameter: `id`. `?editMode=1` (that exact value) adds the editor's overlay. Headers say which template rendered (`X-CMS-Template`, and `X-CMS-Template-Fallback` when it was not registered), the section count and the critical CSS size. A page that cannot be found or built is answered as an HTML error page with a reference (404, or 500 with the section list); the text is escaped. Themed with the host's `preview.brandVisual`, if given | `CMS_ENABLED` | `cms-preview-get`, `read` |
| `cms.preview.section` | One section as an HTML document. `?type=` (required, a registered section) with optional `presetId` (a variation of this site, of that type) or `slotId` (a section on one of this site's pages, of that type), else the theme's starter content; `?autoplay=1` adds a slow auto-scroll that stops for viewers who ask for reduced motion. 400 for a missing or unknown type, 404 for a variation or section that is not this site's. Sent with a restrictive content security policy | `CMS_SECTION_PRESETS` | none |
| `cms.reviews.list` | Content waiting on a person: proposed pieces and published pieces whose facts are out of date (first 50 of each, with counted totals) | `CMS_ENABLED` | none |
| `cms.sections.list` | The section library, with how many saved looks the site has for each | `CMS_SECTION_PRESETS` | none |
| `cms.templates.list` | Page templates and sections for starting a page | `CMS_ENABLED` | none |
| `cms.variations.list` | One section's saved looks for this site, with the base look first. Parameter: `type`. 404 for a section that is not registered | `CMS_SECTION_PRESETS` | none |
| `cms.variations.create` | Saves a new variation of a section under a name the system chooses (a name in the request is ignored), with its first version. Parameter: `type`. Body: `{ props, description? }`. 201 with the variation; 400 for a body that fails validation or an unregistered section; 409 if no free name could be drawn | `CMS_SECTION_PRESETS` | `cms-preset-create`, `create` |
| `cms.variations.blastRadius` | How many of the site's pages use a variation, and which. Parameters: `type`, `presetId`. 404 for an unknown variation | `CMS_SECTION_PRESETS` | `cms-variation-blast-radius`, `read` |
| `cms.variations.update` | Changes a variation. Parameters: `type`, `presetId`. Body: any of `{ props, name, description, sortOrder }`, plus `confirmBlastRadius`. A new look (`props`) makes a new version and, when pages use the variation, is answered 409 until `confirmBlastRadius` equals how many; the other fields need no confirmation. Reports `{ scope: 'site' }` to `contentChanged` when a new look is saved for a variation pages use. 200 with the variation; 400 for an edit that changes nothing or fails validation; 404 for an unknown variation; 409 for a name another variation has; 500 for a body that is not JSON | `CMS_SECTION_PRESETS` | `cms-variation-edit`, `update` |
| `cms.variations.remove` | Deletes a variation, first copying its look into every page that uses it, so no page changes and nothing is reported to `contentChanged`. Parameters: `type`, `presetId`. Query: `confirmBlastRadius`. 200 with `{ deleted, inlinedSlotCount }`; 404 for an unknown variation; 409, when pages use the variation, until `confirmBlastRadius` equals how many | `CMS_SECTION_PRESETS` | `cms-variation-delete`, `delete` |
| `cms.variations.history` | A variation's newest 100 versions, newest first, with the current one marked. Parameters: `type`, `presetId`. 404 for an unknown variation. Also needs `CMS_SECTION_VARIATIONS` (503 while off) | `CMS_SECTION_PRESETS` | `cms-variation-history`, `read` |
| `cms.variations.revert` | Makes an earlier version's look current again, as a new version. Parameters: `type`, `presetId`. Body: `{ targetVersion, confirmBlastRadius? }`. Reports `{ scope: 'site' }` to `contentChanged` when pages use the variation. 200 with the new version; 400 for a body that is not JSON or fails validation; 404 for an unknown variation or version; 409, when pages use the variation, until `confirmBlastRadius` equals how many. Also needs `CMS_SECTION_VARIATIONS` (503 while off) | `CMS_SECTION_PRESETS` | `cms-variation-revert`, `update` |
| `cms.views.list` | The site's pages, most recently changed first, each with its sections in order. `?status=` and `?route=` narrow the list; an unknown status is a 400 that lists the real ones | `CMS_ENABLED` | none |
| `cms.views.create` | Creates a draft page from a template (the theme's or one the site saved), with that template's sections. Body: `{ title, route, template, description?, metadata? }`. 201 with the page; 400 for a bad body or an unknown template; 409 when the site already has a page at that address | `CMS_ENABLED` | `cms-view-create`, `create` |
| `cms.views.get` | One page with its sections in order. Parameter: `id`. 404 for an unknown page or another site's | `CMS_ENABLED` | `cms-view-get`, `read` |
| `cms.views.update` | Saves one change to a page, all or nothing: a section's words (`slotId` with `data`, or `content` for a section that follows a variation), the variation a section follows (`presetId`, or null to stop), or the page's own CSS (`customCss`, null or blank to switch it off). Parameter: `id`. Reports `{ scope: 'page', route }` to `contentChanged`. 200 with the page; 400 for a body that fails validation or changes nothing, for a [section transition](#section-transitions) word the section does not accept (`CMS_279`), or for following a variation or setting CSS while `CMS_SECTION_VARIATIONS` or `CMS_PAGE_CUSTOM_CSS` is off; 404 for an unknown page, section or variation; 409 for the locked master page, or for new words on a section that follows a variation without saying so in `presetId` | `CMS_ENABLED` | `cms-view-slot-update`, `update` |
| `cms.views.setStatus` | Publishes, archives, or returns a page to draft. Parameter: `id`. Body: `{ action: 'publish' \| 'archive' \| 'draft' }`. Publishing also marks the images the page shows as public. Reports `{ scope: 'page', route }` to `contentChanged`. 200 with the page; 400 for a body that fails validation; 404 for an unknown page or another site's; 409 for the locked master page | `CMS_ENABLED` | `cms-view-action`, `update` |
| `cms.views.addSection` | Adds a section to a page, starting from the theme's starter content, or already following a variation. Parameter: `id`. Body: `{ slotName, component, sortOrder?, presetId? }`. Reports `{ scope: 'page', route }` to `contentChanged`. 201 with the page; 400 for a body that is not JSON or fails validation (an unknown `component` included), or for `presetId` while `CMS_SECTION_VARIATIONS` is off; 404 for an unknown page or another site's, or a variation that is missing, another site's or of another section; 409 for the locked master page, or an addition that would break the page's template (the answer lists what broke) | `CMS_ENABLED` | `cms-view-slot-add`, `create` |
| `cms.views.reorderSections` | Gives a page's sections new positions, all or nothing. Parameter: `id`. Body: `{ order: [{ slotId, sortOrder }] }`, 1 to 50 sections, none named twice. Reports `{ scope: 'page', route }` to `contentChanged`. 200 with the page; 400 for a body that is not JSON or fails validation; 404 for an unknown page or a section that is not on it; 409 for the locked master page, or a new order that would break the page's template | `CMS_ENABLED` | `cms-view-slot-reorder`, `update` |
| `cms.views.removeSection` | Removes a section from a page. Parameter: `id`. Body: `{ slotId }`. Reports `{ scope: 'page', route }` to `contentChanged`. 200 with the page; 400 for a body that is not JSON or fails validation; 404, with one code for every case, for a page or section that does not exist, is not this site's, or is not on that page; 409 for the locked master page, or a removal that would break the page's template | `CMS_ENABLED` | `cms-view-slot-delete`, `delete` |

A server-rendered page that shows the same lists can call the queries behind two of these handlers directly, so page and API cannot disagree: `readReviewQueues(storage, organizationId)` and `readEntityDependents(storage, organizationId, slug)`.

---

### Public handlers

What visitors read with no sign-in is a second set of handlers with a second kind of host, since there is no person to authorize, only a site to serve:

```ts
const publicCms = createCmsPublicApi({ resolveSite: () => siteFromConfig() });

// Next.js: app/api/cms/ai/route.ts
export const GET = (request: Request) => publicCms.ai.serve(request);
```

| Host setting | Required | What it decides |
|---|---|---|
| `resolveSite(request)` | yes | The one site this deployment serves: `{ storage, organizationId, name, settings }`, or `null` (answered 404). It comes from the host's own configuration, never from the request: a request that could name the site could read another's content under the first one's address. |
| `isEnabled(site?)` | no | Whether the CMS is on. Asked first with no site, as a global switch that costs no database work, then with the site; only `true` counts as on, and either answer of anything else is a 503 `{ error: 'CMS is disabled' }`. Left out, everything is on. |
| `limit(request, bucket)` | no | Return a `Response` to turn a visitor away as too frequent, or `null`. Asked before the site is looked up. |
| `siteUrl()` | no | The address the site is served from, used in what the CMS publishes about it. |
| `assetUrl(assetId)` | no | Where an uploaded asset is shown from. Left out, `/api/cms/assets/<id>`. |
| `log` | no | Where unexpected failures are reported. |

Every public handler checks, in this order: the global switch, the request's own validity (400), the visitor's limit, the site (404), the site's own switch, and then runs; a failure is a coded 500 with a reference.

| Handler | What it answers | Limit bucket |
|---|---|---|
| `publicCms.ai.serve` | `?endpoint=identity` (default): the site's name, description, address and capabilities. `index`: verified pages by address and verified content newest first, 500 of each at a time, with totals, `hasMorePages` / `hasMoreContent` and a validated `?offset=`. `knowledge-pack`: the site's active entity types and how many items are published. `updates`: verification events oldest first, 100 a page, from `?since=` (default seven days ago) and resumable with `nextSince` plus `nextSinceId`. An unknown endpoint, a bad offset or a bad date is a 400. Cached for an hour | `cms-public-ai` |
| `publicCms.feeds.serve` | The site's feed: its newest 50 verified content and published posts together, newest first. `?format=rss` (default) or `json` (JSON Feed 1.1); `?type=` narrows to one content type, and published posts are included only when the type is unset or `ARTICLE`. The feed is titled with the site's name and carries its own address. Any other format or type is a 400 (the format before any limit or lookup). Cached for an hour | `cms-public-feeds` |

## AI Communication Layer

Machine-readable endpoints for external AI systems to consume your knowledge.

```typescript
import { buildIdentity, buildKnowledgePack, buildUpdatesFeed } from '@ordinatio/cms';

// /ai/identity — Who is this website?
const identity = buildIdentity({
  name: 'Example Studio',
  description: 'A small design studio',
  url: 'https://site.example.com',
  industry: 'fashion',
});
// → { name, description, url, type, capabilities: ['structured-knowledge', ...] }

// /ai/knowledge-pack — Export all entity knowledge
const pack = await buildKnowledgePack(db);
// → { entityTypes: [{ slug, label, fields }], contentSummary: { totalPublished, byType } }

// /ai/updates — Recent changes
const updates = await buildUpdatesFeed(db, { since: sevenDaysAgo });
// → { updates: [{ type: 'published', entityType, entityId, timestamp }] }
```

---

## Agent Interface

Functions designed for AI agent consumption. The SEO Department's 5 agents use these.

```typescript
import {
  proposeNewContent,
  proposeContentUpdate,
  getStaleContentForAgent,
  getContentGaps,
  getAgentContextSummary,
} from '@ordinatio/cms';

// Agent proposes new content (enters PROPOSED status → Review Queue)
await proposeNewContent(db, {
  contentType: 'ARTICLE',
  title: 'Spring 2026 Fabric Collection',
  slug: 'spring-2026-fabrics',
  bodyHtml: '<p>This season we introduce...</p>',
  agent: { agentRole: 'seo_writer', reason: 'Content calendar Q2 item' },
});

// Agent proposes update to existing content
await proposeContentUpdate(db, articleId, {
  bodyHtml: '<p>Updated with new pricing...</p>',
  agent: { agentRole: 'seo_writer', reason: 'Price range changed from $2,000 to $2,500' },
});

// Agent checks what needs attention
const stale = await getStaleContentForAgent(db, { limit: 10 });
// → [{ id, title, contentType, staleDependencies, updatedAt }]

// Agent finds content gaps
const gaps = await getContentGaps(db);
// → [{ entityType: 'product', label: 'Product', hasContent: false, publishedCount: 0 }]

// Agent gets one-line summary for context window
const summary = await getAgentContextSummary(db);
// → "CMS Status: 28 published, 2 drafts, 4 stale, 1 pending review."
```

---

## Feature Flags

```typescript
import { CMS_FEATURES, isFeatureEnabled, requireCmsEnabled } from '@ordinatio/cms';
```

| Flag | Default | Description |
|------|---------|-------------|
| CMS_ENABLED | true | Master toggle |
| CMS_AUTO_VERSION | true | Auto-version on body changes |
| CMS_VERIFICATION | true | Verification workflow active |
| CMS_FRESHNESS_MONITORING | true | Staleness detection |
| CMS_AGENT_PROPOSALS | true | Agents can propose content |
| CMS_AI_ENDPOINTS | true | AI communication layer |
| CMS_FEEDS | true | RSS/JSON feed generation |
| CMS_SSG | true | Static site generation |

---

## Error System

28 error codes with timestamped references across 3 registries:

### Schema Errors (CMS_100-CMS_115)

| Code | Description |
|------|-------------|
| CMS_100 | Failed to create schema type |
| CMS_101 | Schema type slug already exists |
| CMS_102 | Failed to update schema type |
| CMS_103 | Schema type not found |
| CMS_104 | Failed to activate schema type |
| CMS_105 | Failed to deactivate schema type |
| CMS_106 | Schema type not found (query) |
| CMS_107 | Failed to list schema types |
| CMS_110 | Data failed schema validation |
| CMS_111 | Data has constraint violations |

### Artifact Errors (CMS_120-CMS_153)

| Code | Description |
|------|-------------|
| CMS_120 | Failed to create content |
| CMS_121 | Content slug already exists |
| CMS_122 | Failed to update content |
| CMS_123 | Content not found |
| CMS_124 | Failed to publish |
| CMS_125 | Failed to archive |
| CMS_131-133 | Query failures |
| CMS_150-153 | Version failures |

### Verification Errors (CMS_200-CMS_225)

| Code | Description |
|------|-------------|
| CMS_200 | Invalid state transition |
| CMS_201 | Unknown verification state |
| CMS_206-210 | Mutation failures (propose, approve, reject, stale, deprecate) |
| CMS_219-221 | Query failures |

### Section transition errors

| Code | Description |
|------|-------------|
| CMS_279 | A page edit set `transitionIn` or `transitionOut` to a word this section does not accept (400). Nothing was saved; the answer lists the words allowed |
| CMS_352 | A theme or a page template set a default section transition that is not on the list. The theme is not activated, the template not registered |

---

## Validation Schemas

10 Zod schemas for all inputs:

| Schema | Used For |
|--------|----------|
| `CreateSchemaTypeSchema` | Schema type creation |
| `UpdateSchemaTypeSchema` | Schema type updates |
| `SchemaFieldDefSchema` | Field definition validation |
| `SchemaConstraintSchema` | Constraint definition |
| `CreateArtifactSchema` | Content creation |
| `UpdateArtifactSchema` | Content updates |
| `CreateVersionSchema` | Version creation |
| `ProposeVerificationSchema` | Verification proposal |
| `ApproveVerificationSchema` | Verification approval |
| `RejectVerificationSchema` | Verification rejection |

---

## UI Pages

The CMS ships with 7 dashboard pages in the reference host app:

| Page | Route | Purpose |
|------|-------|---------|
| Content Library | `/dashboard/website/content` | Browse all content with search, type filters, stale warnings |
| New Content | `/dashboard/website/content/new` | Create article, page, FAQ with type selector + auto-slug |
| Content Editor | `/dashboard/website/content/[id]` | Tiptap WYSIWYG editor with auto-save, entity picker, word count |
| Knowledge Facts | `/dashboard/website/knowledge` | Browse entity types with field definitions |
| Entity Detail | `/dashboard/website/knowledge/[slug]` | Entity fields, data types, dependents |
| Review Queue | `/dashboard/website/reviews` | Pending approvals + stale content alerts |
| Health Dashboard | `/dashboard/website/health` | Score, stats, stale list, knowledge health bars |

### WYSIWYG Editor Features

- Tiptap rich text with full toolbar (bold, italic, headings, lists, links, images, alignment, color)
- **Entity reference picker** — "Insert Fact" button opens searchable dialog of entity fields
- **Auto-save** — 5-second debounce with status indicator (Saving.../Saved/Unsaved)
- **Word count + reading time** in footer bar
- **Keyboard shortcuts** — ⌘S save, ⌘Enter publish
- **HTML source toggle** — switch between WYSIWYG and raw HTML
- **Version history** in right panel

### API Routes (9)

All routes have: auth, tenant context, feature gate, rate limiting, Zod validation, structured error codes, activity logging.

| Route | Methods | Purpose |
|-------|---------|---------|
| `/api/cms/content` | GET, POST | List + create content |
| `/api/cms/content/[id]` | GET, PATCH, POST | Detail + update + actions |
| `/api/cms/knowledge` | GET | List schema types |
| `/api/cms/knowledge/[slug]` | GET, PATCH | Schema type detail + update |
| `/api/cms/reviews` | GET | Pending review items |
| `/api/cms/health` | GET | Health metrics |
| `/api/cms/feeds` | GET | RSS/JSON feeds (public) |
| `/api/cms/ai` | GET | AI communication (public) |

---

## Security and threat model

What the package exposes, who can reach it, and what stops misuse. Reviewed independently and fuzzed (`src/api/public-fuzz.test.ts`, `src/api/editing-fuzz.test.ts`: hostile query strings and request bodies never produce a server error).

| Surface | Who reaches it | What holds |
|---|---|---|
| Public feeds and AI endpoints (`createCmsPublicApi`) | Anyone | The site comes only from the host's `resolveSite(request)`, never from the query or body. A site without a non-empty id, a name and storage is refused as a host fault (500), so a missing tenant row cannot turn every query into an unfiltered one. Only verified pages and posts are served; `updates` serves only moves to a public state and never a review note. Order: global switch, input check, limit, site lookup, site switch. A host callback that throws, or a limit that returns anything but a Response or `null`, fails closed with a code and reference. |
| Editing API (`createCmsApi`) | Whoever your `authorize` admits | `authorize` must return a Response (refuse) or `{ userId, organizationId, storage }`; anything else, or a throw, is a refusal. Every read and write carries `organizationId`. A body that is not JSON is a 400. |
| Asset uploads | Editors | The bytes must match the declared type (PNG, JPEG, GIF, WebP, MP4, WebM). An SVG with script, event handlers, scripted links, embedded HTML or entity declarations is refused. A declared length far over the limit is refused before the body is read; descriptions are capped. **Your `assetStore` must serve files with `X-Content-Type-Options: nosniff`, ideally from an origin holding no sign-in cookies.** |
| Page custom CSS | Editors | Rejected whole, never partly stripped, if it can load anything (`url()`, `image-set()`, `image()`, `cross-fade()`, `src()`, `@import`), run anything (`expression()`, `behavior`, `-moz-binding`) or close the style element. CSS escapes are decoded before the check. |
| Links in sections | Editors | Every link a section writes goes through `safeHref`: http, https, mailto, tel, relative and `#` links pass unchanged; any other scheme becomes `#`. |
| Editor preview | Editors | Sent with a Content-Security-Policy that blocks outgoing requests, form submission, plugins and foreign framing. |
| Folder file storage | The host's own code | Row files are named from a fixed list of tables and ids matching `[a-z0-9_-]{1,64}`; a URL value never forms a path. |

**Author HTML.** Every field a section, article or feed writes as HTML (content and text blocks, article and intro bodies, card bodies, FAQ answers, the JSON feeds' `content_html`) goes through `sanitizeBodyHtml` first: headings, quotes, lists, tables, figures, links, images, and `class`/`id`/`title` pass unchanged; scripts, event handlers, inline styles, forms, frames and non-web link schemes are removed. Inline `style` attributes and `data:` image addresses are not kept, so use classes, the page's custom CSS and uploaded images. The only frame kept is a YouTube embed.

---

## Testing

```bash
pnpm --filter @ordinatio/cms test
```

**90 tests** across 8 test files:

| File | Tests | Coverage |
|------|-------|----------|
| `errors.test.ts` | 9 | Error builder, ref format, unknown codes, all registries |
| `features.test.ts` | 9 | Feature flags, defaults, overrides |
| `schema-validation.test.ts` | 15 | Required fields, types, enums, constraints, edge cases |
| `dependency-scanner.test.ts` | 12 | Reference extraction, dedup, HTML, edge cases |
| `artifact-renderer.test.ts` | 11 | Resolution, stale tracking, error handling, formatting |
| `feed-generator.test.ts` | 11 | RSS structure, XML escaping, JSON Feed, empty lists |
| `state-machine.test.ts` | 20 | All valid transitions, invalid transitions, labels, badges |
| `ai/identity.test.ts` | 3 | Identity builder, defaults, capabilities |

Plus **30 component tests** in the web app for CMS UI components.

---

## Companion: @ordinatio/ui

The [`@ordinatio/ui`](../ordinatio-ui/) package provides React components for CMS UIs:

| Component | Purpose |
|-----------|---------|
| `<ErrorBoundary>` | Crash handler with copyable error refs |
| `<EmailBodyRenderer>` | Iframe-isolated HTML rendering |
| `<EmailThreadView>` | Gmail-style conversation |
| `useKeyboardShortcuts()` | Declarative shortcuts |
| `cachedFetch()` | Stale-while-revalidate caching |

---

## SEO Department Agents

The CMS is operated by 5 specialist agents in the SEO Department:

| Agent | Role | CMS Tools Used |
|-------|------|---------------|
| **SEO Strategist** | Plans content calendar, sets keyword targets | health, knowledge, content list |
| **SEO Researcher** | Investigates topics, produces briefs | knowledge, content, AI info |
| **SEO Writer** | Writes from briefs, keyword-optimized | create, update, knowledge |
| **SEO Editor** | Reviews quality, submits to Review Queue | get, update, publish, knowledge |
| **Technical SEO** | Internal linking, meta tags, structured data | list, get, update, feeds, AI |

See `SEO_DEPT_CONTEXT.md` for the comprehensive agent context document (8.5KB).

---

## License

MIT — part of the Ordinatio platform.

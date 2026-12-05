# AGENTS.md — @ordinatio/cms

Read this first if you are an AI, or a developer who has just been handed this package and a request like "I need a website for my business".

## What this is

A website engine. Pages are made of sections (a hero, a text block, a footer), stored as plain rows, drawn as HTML by a theme. It stores content in **files or Postgres**, exposes an **editing API** as ordinary web `Request` → `Response` handlers, and has no login of its own: **you supply who may edit**.

## Step 0 — ask the package what is here

```js
import { describeCms } from '@ordinatio/cms';
const report = await describeCms({ storage });   // storage optional
```

`report.problems` lists anything that will stop a site working, each with the fix. `report.theme.templates` are the page types you can start from. `report.api` lists every handler you can mount. Run this whenever something does not work; do not guess.

## The five things you can do

1. **Keep content somewhere.** Files (no database): `createFileStorage(folderFileStore(fs, './content'))`; in memory for tests: `createFileStorage(memoryFileStore())`; Postgres: `createPostgresStorage(prisma)` after `npx ordinatio-cms setup-sql | psql …`.
2. **Mount the editing API.** `createCmsApi({ authorize })`. Every handler is `(request, params?) => Promise<Response>`; mount each under whatever route your framework uses.
3. **Make and change pages.** `cms.views.create`, `cms.views.addSection`, `cms.views.reorderSections`, `cms.views.removeSection`, `cms.views.update` (words, the variation a section follows, page CSS), `cms.views.setStatus` (publish, archive, draft). Pages start as drafts.
4. **See a page.** `cms.preview.page` renders any page, drafts included, as an HTML document. For visitors, render only what is published: `buildPageData(storage, route, organizationId)` returns `null` unless the page is published, then `renderPage(data, {}).html`.
5. **Publish and tell the world.** Publishing a page is `cms.views.setStatus` with `{ "action": "publish" }`. Supply `contentChanged` in the host to refresh whatever you cache. `createCmsPublicApi` serves an RSS/JSON feed and machine-readable pages with no sign-in.

## A working example

Copy, install the package, run with Node 22 or later (the package is ES modules only: use `import`). It creates a page, adds a section, publishes it, previews it, and renders it as a visitor would see it.

```js
import {
  buildPageData, renderPage, createCmsApi, createFileStorage, memoryFileStore, describeCms,
} from '@ordinatio/cms';

const storage = createFileStorage(memoryFileStore());

// The one thing the package will not decide for you: who may edit.
// Return { userId, organizationId, storage } to allow, or a Response (401/403) to refuse.
const cms = createCmsApi({
  authorize: async (request) => ({ userId: 'owner', organizationId: 'my-site', storage }),
});

const call = (handler, path, method, body, params) =>
  handler(new Request(`https://site.test${path}`, { method, body: body ? JSON.stringify(body) : undefined }), params);

console.log((await describeCms({ storage })).problems);   // [] means ready

const page = await (await call(cms.views.create, '/api/cms/views', 'POST',
  { title: 'About', route: '/about', template: 'default' })).json();

// Adding a section answers with the whole page, sections included.
const withSection = await (await call(cms.views.addSection, `/api/cms/views/${page.id}/slots`, 'POST',
  { slotName: 'intro', component: 'text-cta' }, { id: page.id })).json();
const section = withSection.slots.find((slot) => slot.slotName === 'intro');

// Change its words.
await call(cms.views.update, `/api/cms/views/${page.id}`, 'PATCH',
  { slotId: section.id, data: { heading: 'Hello from About' } }, { id: page.id });

await call(cms.views.setStatus, `/api/cms/views/${page.id}`, 'POST', { action: 'publish' }, { id: page.id });

const data = await buildPageData(storage, '/about', 'my-site');   // null if not published
const { html } = renderPage(data, {});                            // a full HTML document
```

Sections can hand over to each other with a move while a visitor scrolls (off unless picked): save `transitionIn` and `transitionOut` with a section's other fields through `cms.views.update`. The words each accepts are in `describeCms().sectionTransitions` and, per section, in `getSectionFieldSchema(id).transitions`; an unknown word is refused with `CMS_279`. The README section "Section transitions" explains each move.

The home page is the address `/`. The sections you can use are `listSections()` (each has an `id` for `component` and a description); the fields one takes are `getSectionFieldSchema(id)`.

## What you must not do

- **Never write the storage tables yourself.** Every change goes through a handler; the handlers check the site, the lock and the page's template. Writing around them is how a site is damaged.
- **Every read and write is for one site** (`organizationId`). Never pass one site's id where another's belongs.
- **The master page (`/_guide`) and any locked page refuse every edit** (409 `CMS_259`). Do not look for a way around it; make a variation or a new page.
- **A shared look (a variation) is not edited casually.** Changing one changes every page that follows it. `cms.variations.update` refuses, while any page uses the variation, until you send `confirmBlastRadius` equal to the number of pages affected; ask the owner before sending it.
- **A page's required sections cannot be removed or reordered out of their template's order** (409 `CMS_346`, with the violations listed). Fix the edit, not the guard.
- **Do not rename or hand-edit `ocms-` class names** in saved CSS or content; pages in the wild depend on them.
- **Do not publish the package to npm.** The owner does that.

## Errors are coded

Every failure answers `{ error, code, ref }`. The `ref` is also in the log. Look the code up in the Error System section of `README.md` instead of guessing from the message.

## Where to read more

`README.md` has the full reference: every handler with its parameters, status codes and limit bucket (Editing API), the host settings (`authorize`, `isEnabled`, `limit`, `contentChanged`, `log`, `assetStore`, `preview`), storage in detail, and themes.

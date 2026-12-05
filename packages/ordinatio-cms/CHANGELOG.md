# Changelog

All notable changes to `@ordinatio/cms`. The format follows [Keep a Changelog](https://keepachangelog.com/), and the package follows [Semantic Versioning](./README.md#versioning-and-compatibility).

## [Unreleased]

### Added

- **Section transitions.** While a visitor scrolls, each section can hand over to the next with a chosen move: the next section slides over it, or it slides up and shows the next one standing still underneath. Each section has two new settings, `transitionIn` (`over`, `tilt-right`, `tilt-left`, `pull`, `wave`, `zigzag`, `porthole`, `curtains`) and `transitionOut` (`stay`, `sink`, `sink-tilt-right`, `sink-tilt-left`, `up`, `up-tilt-right`, `up-tilt-left`, `up-melt`, `up-teeth`, `up-peel`), saved with the section's other fields through `cms.views.update`. Off unless picked: a page with no pick renders exactly as before.
  - A theme (`CmsTheme.sectionTransitions`) or a page template (`TemplateDefinition.sectionTransitions`) can set a default for every section.
  - Questions-and-answers sections only take the plain moves; the top bar and bottom bar take none. A section definition says so with the new optional `transitions: 'calm' | 'none'`.
  - `getSectionFieldSchema(id).transitions` lists the two settings with the words that section accepts; `describeCms().sectionTransitions` lists them all. The generic section form shows them as two dropdowns.
  - New error codes: `CMS_279` (a save with a word the section does not accept, 400) and `CMS_352` (a theme or template default with an unknown word).
  - `renderPage` takes an optional `scriptNonce` for the one inline script this adds to a page that uses transitions.
  - New exports: `SECTION_TRANSITIONS_IN`, `SECTION_TRANSITIONS_OUT`, `CALM_SECTION_TRANSITIONS_IN`, `CALM_SECTION_TRANSITIONS_OUT`, `SECTION_TRANSITION_IN_KEY`, `SECTION_TRANSITION_OUT_KEY`, `SECTION_TRANSITION_LABELS`, `allowedSectionTransitions`, `resolveSectionTransition`, `findSectionTransitionProblem`, `sectionTransitionsCss`, `SECTION_TRANSITIONS_SCRIPT`, and their types.
  - A demo page with every move: `pnpm build && node scripts/section-transitions-demo.mjs`.

## [1.0.3] - 2026-12-04

### Fixed

- Postgres storage on Prisma 7.10: a duplicate key was no longer recognised as a version clash or a name clash, because the newer Prisma reports the clashing key as a constraint name (`constraint.index`) instead of a list of fields. The engine now reads both. CI runs the Postgres tests on Prisma 7.3.0 and 7.10.1.

### Changed

- Project Showcase (`project-showcase`): the last card's picture now slides down on scroll like the others, so the white band shows between every two cards. Before, the last card stayed still and no band showed above it. A site that wants the old look can add `.ocms-project-showcase__item:last-child .ocms-project-showcase__cover { animation: none; transform: none; }` to its theme or page CSS.

## [1.0.2] - 2026-11-28

### Changed

- All style names and CSS variables now start with `ocms-` instead of the first site's prefix. Pages and variations saved under the previous prefix must be moved to the new one: replace the old prefix with `ocms-` in saved custom CSS, section props and section content. The package has no known users outside its author.
- The render-time rewrite of the previous prefix is gone, so anything still stored under the previous prefix renders unstyled until it is moved.

- The brand-specific theme, business contact details and the first site's name are no longer in the package: the bundled default is the neutral theme, and a host supplies its own branded theme.
- Importing the package root now activates the neutral theme. Hosts that relied on the previously bundled brand theme must activate their own with `activateTheme()`.

## [1.0.1] - 2026-11-25

### Changed

- Renamed the feature section family: its section ids, style names, CSS variables and the frosted-panel theme option now use the words "feature" and "frosted". Nothing else changed. Version 1.0.0 was withdrawn from npm two days after release and npm does not reuse a version number, so this rename ships as a patch. Anything saved under the 1.0.0 names must be moved to the new names; the package has no known users of 1.0.0 outside its author.

### Fixed

- The README Quick Start described the old content engine and did not work with this package. It now holds the working example from `AGENTS.md`.

## [1.0.0] - 2026-11-23

The first release.

### Added

- **Engine.** Pages made of sections, drawn as HTML by a theme; content artifacts with versions, verification states and dependency tracking; section variations (a shared look that pages follow, with confirmation before a change reaches every page); saved page templates; sitewide navigation and footer.
- **Editing API.** Web `Request` → `Response` handlers for pages, sections, content, assets, previews, page assembly by name, templates, variations and sitewide sections, mounted with `createCmsApi({ authorize })`. The package has no login: the host decides who may edit.
- **Public API.** `createCmsPublicApi` serves the machine-readable site description and an RSS/JSON feed with no sign-in, for a site the host names.
- **Storage.** Postgres (your own Prisma client, tables created by `npx ordinatio-cms setup-sql`) or plain files, with the same row format, so content can move between them.
- **Themes.** A theme supplies palette, page templates and starter content. A neutral theme is bundled and active by default; a second example theme is exported.
- **Editor pieces.** The click-to-edit overlay and the generic section form (`@ordinatio/cms/editor`).
- **For AI readers.** `describeCms()` reports what is installed and wired and what is wrong; `AGENTS.md` is a guide with an example that is run as a test.
- **Errors.** Every failure carries a code and a reference; the codes are listed in the README.

### Security

- Links, author HTML, uploads, page CSS, theme values and slot names are checked before they reach a page; the preview carries a content security policy; unreadable request bodies answer 400; the public endpoints were fuzzed with no server error. The threat model is in the README.

### Known limits

- ES modules only: there is no `require` entry. Use `import`, or `await import()` from CommonJS.
- The `ocms-` prefix on style class names is kept in 1.0.0 because saved page CSS depends on it.
- The dashboard screens of a host site are not part of the package.

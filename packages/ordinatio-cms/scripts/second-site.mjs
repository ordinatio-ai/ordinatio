// A small second site that uses only the installed package, as a stranger's
// project would. pack-check.mjs copies it into an empty project and runs it.
// It uses files on disk for storage, its own sign-in rule, the editing API,
// the public AI and feed handlers and the editor preview.

import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  buildPageData, createCmsApi, createCmsPublicApi, createFileStorage, describeCms, folderFileStore, renderPage,
} from '@ordinatio/cms';

const folder = mkdtempSync(join(tmpdir(), 'second-site-content-'));
const storage = createFileStorage(folderFileStore(fs, folder));
const SITE = 'second-site';
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

const cms = createCmsApi({
  authorize: async (request) => (request.headers.get('x-owner-key') === 'letmein'
    ? { userId: 'owner', organizationId: SITE, storage }
    : new Response('{"error":"sign in"}', { status: 401 })),
});
const publicCms = createCmsPublicApi({
  resolveSite: () => ({ storage, organizationId: SITE, name: 'Second Site', settings: {} }),
  siteUrl: () => 'https://second.example',
});
const call = (handler, path, method, body, params) => handler(
  new Request(`https://second.example${path}`, { method, headers: { 'x-owner-key': 'letmein' }, body: body ? JSON.stringify(body) : undefined }),
  params,
);

try {
  const report = await describeCms({ storage });
  expect(report.problems.length === 0, `describeCms reported problems: ${report.problems.join('; ')}`);

  const pages = {};
  for (const [title, route] of [['Home', '/'], ['About', '/about'], ['Contact', '/contact']]) {
    const created = await call(cms.views.create, '/api/cms/views', 'POST', { title, route, template: 'default' });
    expect(created.status === 201, `creating ${route} answered ${created.status}`);
    pages[route] = await created.json();
  }

  for (const route of Object.keys(pages)) {
    const page = pages[route];
    const withSection = await (await call(cms.views.addSection, '/s', 'POST', { slotName: 'intro', component: 'text-cta' }, { id: page.id })).json();
    const section = withSection.slots?.find((slot) => slot.slotName === 'intro');
    expect(Boolean(section), `no section came back for ${route}`);
    const edited = await call(cms.views.update, '/u', 'PATCH', { slotId: section.id, data: { heading: `Words for ${route}` } }, { id: page.id });
    expect(edited.status === 200, `editing ${route} answered ${edited.status}`);
    const published = await call(cms.views.setStatus, '/a', 'POST', { action: 'publish' }, { id: page.id });
    expect(published.status === 200, `publishing ${route} answered ${published.status}`);
  }

  for (const route of Object.keys(pages)) {
    const data = await buildPageData(storage, route, SITE);
    expect(data !== null && renderPage(data, {}).html.includes(`Words for ${route}`), `${route} did not render its edited words`);
  }
  expect(await buildPageData(storage, '/missing', SITE) === null, 'an unknown address rendered');

  const unsigned = await cms.views.list(new Request('https://second.example/api/cms/views'));
  expect(unsigned.status === 401, `a request with no sign-in answered ${unsigned.status}`);

  const identity = await publicCms.ai.serve(new Request('https://second.example/api/cms/ai'));
  expect(identity.status === 200 && (await identity.text()).includes('Second Site'), 'the AI identity did not name the site');
  const feed = await publicCms.feeds.serve(new Request('https://second.example/api/cms/feeds?format=json'));
  const feedBody = await feed.json();
  expect(feed.status === 200 && feedBody.title === 'Second Site', 'the feed did not carry the site name');

  const plain = await (await call(cms.preview.page, '/p', 'GET', undefined, { id: pages['/about'].id })).text();
  const editing = await (await call(cms.preview.page, '/p?editMode=1', 'GET', undefined, { id: pages['/about'].id })).text();
  expect(editing.length > plain.length, 'the editor preview added no overlay');

  expect(readdirSync(join(folder, 'cmsView')).length === 3, 'the pages were not saved as files');
} catch (error) {
  failures.push(`threw: ${error?.stack ?? error}`);
} finally {
  rmSync(folder, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('second site ok');

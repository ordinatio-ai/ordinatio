// Builds one page that shows the section transitions, as a single HTML file
// you can open in a browser. Scroll it slowly: every section says in its
// headline how it comes in and how it goes out.
//
// Run from the package folder:
//   pnpm build && node scripts/section-transitions-demo.mjs
// It writes prototypes/section-transitions/demo.html (not kept in git).
//
// The page uses only sections and the neutral theme that ship with the
// package, no pictures and nothing from the network. The picks are set the
// same way a site sets them: as transitionIn / transitionOut next to each
// section's other fields.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderPage } from '../dist/index.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'prototypes', 'section-transitions', 'demo.html');

/** One plain section with a headline and a line of text. */
const card = (name, heading, body, moves) => [name, 'cta-centered', { heading, body, ...moves }];

const sections = [
  ['navigation', 'navigation', { siteName: 'Section transitions', links: [] }],
  ['top', 'hero-centered', {
    heading: 'Scroll slowly',
    subheading: 'Each section below says how it comes in and how it goes out. This first one simply stays, and the next one comes over it.',
    transitionOut: 'stay',
  }],
  card('a', 'In: tilt-right. Out: sink.', 'I came up as a crooked card, right side first, and straightened. When the next section comes, I sink back like a card pushed into the deck.', { transitionIn: 'tilt-right', transitionOut: 'sink' }),
  ['b', 'features-grid', {
    heading: 'In: pull. Out: up-melt.',
    subtitle: 'I came in with a bump in my top edge, as if pulled up by a thumb. I leave by sliding up, and a drip grows from my bottom edge.',
    items: [
      { icon: '1', title: 'Slide over', description: 'The next section covers the one you are looking at.' },
      { icon: '2', title: 'Slide up', description: 'The section lifts away and shows the next one underneath.' },
      { icon: '3', title: 'Lively forms', description: 'Both moves have livelier forms, picked per section.' },
    ],
    transitionIn: 'pull', transitionOut: 'up-melt',
  }],
  ['c', 'stats-banner', {
    heading: 'I was already here. Out: stay.',
    items: [{ value: '2', label: 'basic moves' }, { value: '8', label: 'ways in' }, { value: '10', label: 'ways out' }],
    transitionOut: 'stay',
  }],
  card('d', 'In: wave. Out: sink-tilt-left.', 'A row of round humps along my top edge, like a scalloped sticker. I sink back with a tilt, left side up.', { transitionIn: 'wave', transitionOut: 'sink-tilt-left' }),
  card('e', 'In: zigzag. Out: up-peel.', 'Rounded teeth along my top edge, like a torn ticket. I do not slide away: I am peeled off from my bottom right corner, like a sticker.', { transitionIn: 'zigzag', transitionOut: 'up-peel' }),
  card('f', 'I was under the sticker. I stay.', 'I stood perfectly still while the section before me was peeled away. A section that was revealed always stays and gets covered.', {}),
  card('g', 'In: porthole. Out: stay.', 'I stood still and showed through a circle that grew.', { transitionIn: 'porthole', transitionOut: 'stay' }),
  card('h', 'In: over (plain). Out: up-teeth.', 'I slid over the plain way. I leave by sliding up, with rounded teeth along my bottom edge.', { transitionIn: 'over', transitionOut: 'up-teeth' }),
  card('i', 'I was already here. I stay.', 'Next come the questions. They simply slide over me.', {}),
  ['questions', 'faq-accordion', {
    heading: 'Questions only get the plain moves (in: over, out: up)',
    items: [
      { question: 'Why are questions calm?', answer: 'People press things here. A lively move would get in the way.' },
      { question: 'What happens when I open a question?', answer: 'The section grows, and the question you pressed stays where it was.' },
      { question: 'What was picked for this section?', answer: 'Porthole and melt. The page turned them into the plain slide over and slide up.' },
    ],
    // Lively picks on purpose: the page writes their plain forms instead.
    transitionIn: 'porthole', transitionOut: 'up-melt',
  }],
  card('j', 'I was already here. I stay.', 'The questions lifted away the plain way and showed me.', {}),
  card('k', 'In: curtains. Out: stay.', 'I stood still and opened from the middle to both sides.', { transitionIn: 'curtains', transitionOut: 'stay' }),
  card('l', 'In: over (plain). Out: up-tilt-right.', 'I leave by sliding up crooked, right side first.', { transitionIn: 'over', transitionOut: 'up-tilt-right' }),
  card('m', 'I was already here. I stay.', 'The section before me lifted away crooked.', {}),
  card('n', 'In: over (plain). Out: up-tilt-left.', 'I slide up crooked the other way, left side first.', { transitionIn: 'over', transitionOut: 'up-tilt-left' }),
  card('o', 'I was already here. I stay.', 'One more crooked card is coming.', {}),
  card('p', 'In: tilt-left. Out: sink-tilt-right.', 'I came up crooked, left side first. I sink back with a tilt, right side up, while the last section comes over me.', { transitionIn: 'tilt-left', transitionOut: 'sink-tilt-right' }),
  card('q', 'In: over (plain). The end.', 'After me comes the bottom bar, which never takes a move.', { transitionIn: 'over' }),
  ['footer', 'footer', { siteName: 'Section transitions demo', copyright: 'Made by scripts/section-transitions-demo.mjs' }],
];

// A different color per section, so it is easy to see which one is on top.
const COLORS = ['#14213d', '#fca311', '#e5e5e5', '#2a9d8f', '#e76f51', '#264653', '#f4a261', '#8ecae6', '#ffb703', '#ffffff'];
const DARK = new Set(['#14213d', '#264653', '#2a9d8f', '#e76f51']);
const moving = sections.filter(([name]) => name !== 'navigation' && name !== 'footer');
const customCss = moving.map((_, index) => {
  const color = COLORS[index % COLORS.length];
  const ink = DARK.has(color) ? '#ffffff' : '#111111';
  const part = `div.ocms-transition:nth-of-type(${index + 1}) > .ocms-transition__box > *`;
  return `${part} { background: ${color} !important; }\n${part}, ${part} h1, ${part} h2, ${part} h3, ${part} p, ${part} summary, ${part} div { color: ${ink} !important; }`;
}).join('\n');

const { html } = renderPage({
  route: '/section-transitions-demo',
  title: 'Section transitions demo',
  description: 'Every section transition of @ordinatio/cms on one page.',
  template: 'default',
  metadata: null,
  slots: sections.map(([name, component, data], sortOrder) => ({ name, component, data, props: null, sortOrder })),
  publishedAt: null,
  builtAt: new Date().toISOString(),
  customCss,
});

if (!html.includes('data-ocms-transitions')) {
  console.error('The page came out without section transitions. Run "pnpm build" first, so dist/ holds the current code.');
  process.exit(1);
}

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`Wrote ${out} (${Math.round(html.length / 1024)} KB). Open it in a browser and scroll slowly.`);

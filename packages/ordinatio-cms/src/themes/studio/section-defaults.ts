// Starter content for the sections the studio theme's templates use. A
// section with no entry here starts empty, which the engine allows.
//
// no-test-ok — data only; themes/studio/index.test.ts asserts its shape.

export const SECTION_DEFAULTS_STUDIO: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  'navigation': { siteName: 'Northfield Studio', links: [{ text: 'About', url: '/about' }, { text: 'Journal', url: '/journal' }, { text: 'Contact', url: '/contact' }], ctaText: 'Start a project', ctaUrl: '/contact', animation: 'none' },
  'hero-centered': { heading: 'Design that earns its place', subheading: 'We build brands and websites for small businesses that want to be remembered.', ctaText: 'Start a project', ctaUrl: '/contact', secondaryCtaText: 'Read the journal', secondaryCtaUrl: '/journal', animation: 'none' },
  'features-grid': { heading: 'What we do', items: [{ icon: '✏️', title: 'Identity', description: 'A name, a mark and a voice you can keep for years.' }, { icon: '🖥️', title: 'Websites', description: 'Fast pages you can edit yourself.' }, { icon: '📣', title: 'Launch', description: 'Everything you need on the first day.' }], animation: 'none' },
  'stats-banner': { heading: 'The studio in numbers', items: [{ label: 'Projects shipped', value: '120' }, { label: 'Years in practice', value: '9' }, { label: 'Clients who came back', value: '70%' }], animation: 'none' },
  'cta-centered': { heading: 'Have something in mind?', body: 'Tell us about it. We reply within two working days.', ctaText: 'Start a project', ctaUrl: '/contact', animation: 'none' },
  'text-block': { label: 'Our story', heading: 'A small team on purpose', content: '<p>We keep the studio small so the people you meet are the people who do the work.</p>', animation: 'none' },
  'faq-accordion': { heading: 'Questions we hear often', items: [{ question: 'How long does a project take?', answer: 'Most take four to eight weeks from the first call.' }, { question: 'Can we edit the site ourselves?', answer: 'Yes. Every page is edited in place.' }], animation: 'none' },
  'article-list': { heading: 'From the journal', items: [{ title: 'Why we say no to most briefs', excerpt: 'Fit matters more than size.', slug: '/journal/saying-no', publishedAt: '2026-03-02' }], animation: 'none' },
  'contact-details': { rows: [{ title: 'Get in touch', blocks: [{ label: 'Write us', body: '<p>Write us<br><a href="mailto:hello@northfield.example">hello@northfield.example</a></p>' }] }] },
  'inquiry-form': { heading: 'Tell us about your project', locations: ['Remote', 'Chicago', 'Somewhere else'], submitText: 'Send enquiry', successText: 'Thank you. We will reply within two working days.', errorText: 'Something went wrong. Please check your details and try again.', anchorId: 'enquire', returnPath: '/contact', backgroundUrl: '', animation: 'none' },
  'footer': { siteName: 'Northfield Studio', copyright: '© 2026 Northfield Studio.', animation: 'none' },
};

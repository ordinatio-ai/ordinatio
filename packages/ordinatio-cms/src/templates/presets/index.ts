// ===========================================
// CMS TEMPLATES — AUTO-REGISTRATION
// ===========================================
// Importing this file registers all section
// renderers and activates the neutral theme.
// Must be imported before calling renderPage().
// ===========================================

// --- Register all sections ---
import '../sections/hero';
import '../sections/navigation';
import '../sections/features';
import '../sections/testimonials';
import '../sections/cta';
import '../sections/stats';
import '../sections/pricing';
import '../sections/faq';
import '../sections/article';
import '../sections/team';
import '../sections/logo-cloud';
import '../sections/footer';
import '../sections/content-block';
import '../sections/product-sizzle';
import '../sections/hero-variants';
import '../sections/feature-sections';
import '../sections/custom-sections';
import '../sections/inquiry-form';
import '../sections/use-case-ticker';
import '../sections/notes-feed';

// --- Activate the neutral theme ---
// Importing the package root renders with the brand-free neutral theme, so a
// host needs no activation call to get a working page. A host that wants
// another theme calls activateTheme() afterwards.
import { activateTheme } from '../../themes/activate';
import { neutralTheme } from '../../themes/neutral';

activateTheme(neutralTheme);

// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';

const site = 'https://salhania-solutions.fr';

/** Pages traduites dont les URL diffèrent selon la langue (hors accueil). */
const translatedPages = [
	{ fr: '/mentions-legales/', en: '/en/legal-notice/' },
	{ fr: '/confidentialite/', en: '/en/privacy/' },
	{ fr: '/commande/', en: '/en/order/' },
];

// https://astro.build/config
export default defineConfig({
	site,
	i18n: {
		locales: ['fr', 'en'],
		defaultLocale: 'fr',
		routing: {
			prefixDefaultLocale: false,
			redirectToDefaultLocale: false,
		},
	},
	// Aucun bloc de code sur le site : Shiki (styles en ligne) est inutile et incompatible avec la CSP.
	markdown: { syntaxHighlight: false },
	security: {
		csp: {
			directives: [
				"default-src 'self'",
				"img-src 'self' data: https://images.pexels.com",
				"font-src 'self'",
				"connect-src 'self'",
				"object-src 'none'",
				"base-uri 'self'",
				"form-action 'self'",
			],
		},
	},
	integrations: [
		sitemap({
			i18n: {
				defaultLocale: 'fr',
				locales: {
					fr: 'fr-FR',
					en: 'en-US',
				},
			},
			serialize(item) {
				const path = new URL(item.url).pathname;
				const page = translatedPages.find((p) => p.fr === path || p.en === path);
				if (page) {
					item.links = [
						{ lang: 'fr-FR', url: new URL(page.fr, site).href },
						{ lang: 'en-US', url: new URL(page.en, site).href },
					];
				}
				return item;
			},
		}),
	],
	vite: {
		plugins: [tailwindcss()],
	},
});

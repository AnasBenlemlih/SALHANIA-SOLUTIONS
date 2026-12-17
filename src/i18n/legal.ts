import type { Locale } from './translations';

/**
 * Informations légales de la société.
 * Les valeurs « [à compléter] » doivent être renseignées avant la mise en production.
 */
const TO_COMPLETE = '[à compléter]';

export const company = {
	name: 'SALHANIA SOLUTIONS',
	legalForm: TO_COMPLETE, // ex. SAS, SASU
	shareCapital: TO_COMPLETE, // ex. 1 000 €
	siren: '107 142 671',
	rcs: TO_COMPLETE, // ex. RCS Nanterre 107 142 671
	vatNumber: TO_COMPLETE,
	address: '5 rue Nadar, 92500 Rueil-Malmaison, France',
	email: 'contact@salhania-solutions.fr',
	publicationDirector: TO_COMPLETE, // nom du Président
	retention: TO_COMPLETE, // ex. 3 ans à compter du dernier contact
} as const;

const host = {
	name: 'Vercel Inc.',
	address: '440 N Barranca Ave #4133, Covina, CA 91723, États-Unis',
	website: 'https://vercel.com',
} as const;

export interface LegalSection {
	heading: string;
	paragraphs: readonly string[];
}

export interface LegalPageContent {
	title: string;
	paths: Record<Locale, string>;
	seoDescription: string;
	sections: readonly LegalSection[];
}

export const legalPaths = {
	notice: { fr: '/mentions-legales/', en: '/en/legal-notice/' },
	privacy: { fr: '/confidentialite/', en: '/en/privacy/' },
} as const satisfies Record<string, Record<Locale, string>>;

export const legalTranslations = {
	fr: {
		footerLabel: 'Informations légales',
		updated: 'Dernière mise à jour : décembre 2026',
		notice: {
			title: 'Mentions légales',
			paths: legalPaths.notice,
			seoDescription: 'Mentions légales du site de SALHANIA SOLUTIONS.',
			sections: [
				{
					heading: 'Éditeur du site',
					paragraphs: [
						`${company.name}, ${company.legalForm} au capital de ${company.shareCapital}.`,
						`Siège social : ${company.address}.`,
						`SIREN : ${company.siren} — ${company.rcs}.`,
						`Numéro de TVA intracommunautaire : ${company.vatNumber}.`,
						`Contact : ${company.email}.`,
					],
				},
				{
					heading: 'Directeur de la publication',
					paragraphs: [`${company.publicationDirector}, en qualité de Président.`],
				},
				{
					heading: 'Hébergement',
					paragraphs: [`${host.name}, ${host.address} — ${host.website}.`],
				},
				{
					heading: 'Propriété intellectuelle',
					paragraphs: [
						`L’ensemble des contenus de ce site (textes, visuels, éléments graphiques) est la propriété de ${company.name} ou utilisé avec autorisation. Toute reproduction ou représentation, totale ou partielle, sans autorisation préalable est interdite.`,
					],
				},
				{
					heading: 'Données personnelles',
					paragraphs: [
						'Le traitement des données transmises via le formulaire de devis est décrit dans notre politique de confidentialité.',
					],
				},
			],
		},
		privacy: {
			title: 'Politique de confidentialité',
			paths: legalPaths.privacy,
			seoDescription:
				'Comment SALHANIA SOLUTIONS traite les données personnelles transmises via son site.',
			sections: [
				{
					heading: 'Responsable du traitement',
					paragraphs: [
						`${company.name}, ${company.address}, SIREN ${company.siren}. Contact : ${company.email}.`,
					],
				},
				{
					heading: 'Données collectées',
					paragraphs: [
						'Via le formulaire de devis : nom et prénom, entreprise, adresse e-mail, téléphone (facultatif), service recherché, ville et code postal, description du besoin.',
						'Si vous nous écrivez directement par e-mail, nous traitons les informations contenues dans votre message.',
					],
				},
				{
					heading: 'Finalités et base légale',
					paragraphs: [
						'Ces données servent uniquement à répondre à votre demande et à établir un devis. Le traitement repose sur les mesures précontractuelles prises à votre demande (article 6.1.b du RGPD).',
						'Elles ne sont ni vendues ni utilisées à des fins de prospection sans votre accord.',
					],
				},
				{
					heading: 'Destinataires',
					paragraphs: [
						`Les données sont destinées à ${company.name}. Pour l’hébergement du site et l’acheminement des e-mails, nous faisons appel à des sous-traitants : Vercel Inc. (hébergement) et Resend (envoi des e-mails), situés aux États-Unis. Ces transferts sont encadrés par des garanties appropriées au sens du RGPD (clauses contractuelles types de la Commission européenne ou cadre de protection des données UE–États-Unis).`,
					],
				},
				{
					heading: 'Durée de conservation',
					paragraphs: [`Les données sont conservées pendant ${company.retention}.`],
				},
				{
					heading: 'Mesure d’audience',
					paragraphs: [
						'Le site utilise Vercel Web Analytics et Speed Insights pour mesurer sa fréquentation et ses performances. Ces outils ne déposent pas de cookie et produisent des statistiques agrégées, sans identifier les visiteurs.',
					],
				},
				{
					heading: 'Vos droits',
					paragraphs: [
						`Vous disposez d’un droit d’accès, de rectification, d’effacement, de limitation, d’opposition et de portabilité de vos données. Pour les exercer, écrivez à ${company.email}.`,
						'Si vous estimez que vos droits ne sont pas respectés, vous pouvez adresser une réclamation à la CNIL (www.cnil.fr).',
					],
				},
			],
		},
	},
	en: {
		footerLabel: 'Legal information',
		updated: 'Last updated: December 2026',
		notice: {
			title: 'Legal notice',
			paths: legalPaths.notice,
			seoDescription: 'Legal notice for the SALHANIA SOLUTIONS website.',
			sections: [
				{
					heading: 'Website publisher',
					paragraphs: [
						`${company.name}, ${company.legalForm} with a share capital of ${company.shareCapital}.`,
						`Registered office: ${company.address}.`,
						`SIREN: ${company.siren} — ${company.rcs}.`,
						`EU VAT number: ${company.vatNumber}.`,
						`Contact: ${company.email}.`,
					],
				},
				{
					heading: 'Publication director',
					paragraphs: [`${company.publicationDirector}, President.`],
				},
				{
					heading: 'Hosting',
					paragraphs: [`${host.name}, 440 N Barranca Ave #4133, Covina, CA 91723, USA — ${host.website}.`],
				},
				{
					heading: 'Intellectual property',
					paragraphs: [
						`All content on this website (text, images, graphic elements) is owned by ${company.name} or used with permission. Any full or partial reproduction without prior authorization is prohibited.`,
					],
				},
				{
					heading: 'Personal data',
					paragraphs: [
						'How we process data sent through the quote form is described in our privacy policy.',
					],
				},
			],
		},
		privacy: {
			title: 'Privacy policy',
			paths: legalPaths.privacy,
			seoDescription:
				'How SALHANIA SOLUTIONS processes personal data sent through its website.',
			sections: [
				{
					heading: 'Data controller',
					paragraphs: [
						`${company.name}, ${company.address}, SIREN ${company.siren}. Contact: ${company.email}.`,
					],
				},
				{
					heading: 'Data collected',
					paragraphs: [
						'Through the quote form: full name, company, email address, phone (optional), required service, city and postal code, description of your needs.',
						'If you email us directly, we process the information contained in your message.',
					],
				},
				{
					heading: 'Purposes and legal basis',
					paragraphs: [
						'This data is used only to respond to your request and prepare a quote. Processing is based on pre-contractual steps taken at your request (Article 6(1)(b) GDPR).',
						'It is never sold or used for marketing without your consent.',
					],
				},
				{
					heading: 'Recipients',
					paragraphs: [
						`The data is intended for ${company.name}. We use processors for website hosting and email delivery: Vercel Inc. (hosting) and Resend (email delivery), based in the United States. These transfers are covered by appropriate safeguards under the GDPR (European Commission standard contractual clauses or the EU–US Data Privacy Framework).`,
					],
				},
				{
					heading: 'Retention period',
					paragraphs: [`Data is kept for ${company.retention}.`],
				},
				{
					heading: 'Audience measurement',
					paragraphs: [
						'This website uses Vercel Web Analytics and Speed Insights to measure traffic and performance. These tools set no cookies and produce aggregated statistics without identifying visitors.',
					],
				},
				{
					heading: 'Your rights',
					paragraphs: [
						`You have the right to access, rectify, erase, restrict, object to and port your data. To exercise these rights, email ${company.email}.`,
						'If you believe your rights have not been respected, you may lodge a complaint with the CNIL, the French data protection authority (www.cnil.fr).',
					],
				},
			],
		},
	},
} as const;

export type LegalPageKey = keyof typeof legalPaths;

import { z } from 'zod';

/** Envoi d'une commande validée : un e-mail à Salhania, un e-mail de confirmation au client (via Resend). */

const categories = ['food', 'drink', 'supplies', 'equipment', 'other'] as const;
const units = ['piece', 'kg', 'liter', 'bottle', 'box', 'pack'] as const;
const MAX_ITEMS = 80;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)));

const schema = z.object({
	locale: z.enum(['fr', 'en']),
	customer: z.object({
		name: z.string().trim().min(1).max(100),
		company: z.string().trim().min(1).max(120),
		email: z.string().trim().max(160).pipe(z.email()),
		phone: z.string().trim().max(40),
		city: z.string().trim().min(1).max(150),
		deliveryDate: isoDate,
		comment: z.string().trim().max(2000),
	}),
	items: z
		.array(
			z.object({
				title: z.string().trim().min(1).max(120),
				category: z.enum(categories),
				quantity: z.number().int().min(1).max(9999),
				unit: z.enum(units),
				estimated: z.boolean(),
				note: z.string().trim().max(160),
			}),
		)
		.min(1)
		.max(MAX_ITEMS),
	website: z.string().max(200),
	requestId: z.uuid(),
});

type Order = z.infer<typeof schema>;
type Locale = Order['locale'];

const labels = {
	fr: {
		units: { piece: 'pièce(s)', kg: 'kg', liter: 'litre(s)', bottle: 'bouteille(s)', box: 'boîte(s)', pack: 'lot(s)' },
		categories: { food: 'Alimentaire', drink: 'Boisson', supplies: 'Consommable', equipment: 'Matériel', other: 'Autre' },
		article: 'Article', category: 'Catégorie', quantity: 'Quantité', note: 'Précision', estimated: 'estimée',
		name: 'Nom', company: 'Entreprise', email: 'E-mail', phone: 'Téléphone', city: 'Livraison', date: 'Date souhaitée',
		comment: 'Remarque', none: 'Non renseigné',
		adminSubject: 'Nouvelle commande',
		clientSubject: 'Votre demande de commande a bien été reçue',
		clientIntro: (name: string) => `Bonjour ${name},\n\nNous avons bien reçu votre demande de commande. L'équipe SALHANIA SOLUTIONS revient vers vous rapidement pour la confirmer et vous adresser un devis.`,
		clientOutro: 'Pour toute modification, répondez simplement à cet e-mail.\n\nSALHANIA SOLUTIONS',
		recap: 'Récapitulatif',
	},
	en: {
		units: { piece: 'piece(s)', kg: 'kg', liter: 'liter(s)', bottle: 'bottle(s)', box: 'box(es)', pack: 'pack(s)' },
		categories: { food: 'Food', drink: 'Drink', supplies: 'Supplies', equipment: 'Equipment', other: 'Other' },
		article: 'Item', category: 'Category', quantity: 'Quantity', note: 'Details', estimated: 'estimated',
		name: 'Name', company: 'Company', email: 'Email', phone: 'Phone', city: 'Delivery', date: 'Requested date',
		comment: 'Comment', none: 'Not provided',
		adminSubject: 'New order',
		clientSubject: 'We have received your order request',
		clientIntro: (name: string) => `Hello ${name},\n\nWe have received your order request. The SALHANIA SOLUTIONS team will get back to you shortly to confirm it and send you a quote.`,
		clientOutro: 'To change anything, simply reply to this email.\n\nSALHANIA SOLUTIONS',
		recap: 'Summary',
	},
} as const;

const escapeHtml = (value: string) =>
	value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

/** Retire les retours à la ligne pour qu'aucune valeur ne puisse ajouter de lignes à l'objet d'un e-mail. */
const oneLine = (value: string) => value.replace(/[\r\n]+/g, ' ');

const formatDate = (iso: string, locale: Locale) =>
	new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

export function renderOrder(order: Order, locale: Locale) {
	const t = labels[locale];
	const c = order.customer;
	const qty = (item: Order['items'][number]) =>
		`${item.quantity} ${t.units[item.unit]}${item.estimated ? ` (${t.estimated})` : ''}`;
	const details: [string, string][] = [
		[t.name, c.name],
		[t.company, c.company],
		[t.email, c.email],
		[t.phone, c.phone || t.none],
		[t.city, c.city],
		[t.date, formatDate(c.deliveryDate, locale)],
	];
	if (c.comment) details.push([t.comment, c.comment]);
	const text = [
		...details.map(([label, value]) => `${label} : ${value}`),
		'',
		...order.items.map((item) => `- ${item.title} : ${qty(item)}${item.note ? ` — ${item.note}` : ''}`),
	].join('\n');
	const cell = 'style="padding:6px 10px;border-bottom:1px solid #e2e8f0;text-align:left;vertical-align:top"';
	const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#0f172a">
<table style="border-collapse:collapse;margin-bottom:16px">${details
		.map(([label, value]) => `<tr><th ${cell}>${escapeHtml(label)}</th><td ${cell}>${escapeHtml(value).replace(/\n/g, '<br>')}</td></tr>`)
		.join('')}</table>
<table style="border-collapse:collapse;width:100%"><thead><tr><th ${cell}>${t.article}</th><th ${cell}>${t.category}</th><th ${cell}>${t.quantity}</th><th ${cell}>${t.note}</th></tr></thead><tbody>${order.items
		.map(
			(item) =>
				`<tr><td ${cell}>${escapeHtml(item.title)}</td><td ${cell}>${t.categories[item.category]}</td><td ${cell}>${escapeHtml(qty(item))}</td><td ${cell}>${escapeHtml(item.note)}</td></tr>`,
		)
		.join('')}</tbody></table></div>`;
	return { text, html };
}

const reply = (status: number, code: string) =>
	Response.json({ code }, { status, headers: { 'Cache-Control': 'no-store' } });

const resendOk = z.object({ id: z.string().min(1) });
const emailSchema = z.string().trim().pipe(z.email());

/** Date du jour à Paris, au format AAAA-MM-JJ. */
const parisDate = (date: Date) =>
	new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

export function createOrderSubmitHandler(deps: { fetchImpl: typeof fetch; env: Record<string, string | undefined>; now: () => Date }) {
	const send = async (apiKey: string, idempotencyKey: string, payload: Record<string, unknown>) => {
		const result = await deps.fetchImpl('https://api.resend.com/emails', {
			method: 'POST',
			headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
			body: JSON.stringify(payload),
			signal: AbortSignal.timeout(10000),
		});
		if (!result.ok) {
			console.error('Resend rejected an order email:', result.status);
			return false;
		}
		return resendOk.safeParse(await result.json()).success;
	};

	return async function handle(request: Request): Promise<Response> {
		if (request.method !== 'POST') return reply(405, 'method');
		if (request.headers.get('origin') !== new URL(request.url).origin) return reply(403, 'origin');
		if (!request.headers.get('content-type')?.startsWith('application/json')) return reply(415, 'format');
		let body: unknown;
		try {
			const raw = await request.text();
			if (new TextEncoder().encode(raw).length > 60000) return reply(413, 'size');
			body = JSON.parse(raw);
		} catch {
			return reply(400, 'invalid');
		}
		const parsed = schema.safeParse(body);
		if (!parsed.success) return reply(400, 'invalid');
		const order = parsed.data;
		if (order.website !== '') return reply(200, 'accepted');
		if (order.customer.deliveryDate < parisDate(deps.now())) return reply(400, 'date');

		const { RESEND_API_KEY, QUOTE_FROM_EMAIL, QUOTE_TO_EMAIL } = deps.env;
		const recipient = emailSchema.safeParse(QUOTE_TO_EMAIL ?? '');
		if (!RESEND_API_KEY || !QUOTE_FROM_EMAIL || !recipient.success) {
			console.error('Order email configuration missing or invalid.');
			return reply(503, 'unavailable');
		}
		const admin = renderOrder(order, 'fr');
		const client = renderOrder(order, order.locale);
		const t = labels[order.locale];
		try {
			const adminSent = await send(RESEND_API_KEY, `order-admin-${order.requestId}`, {
				from: QUOTE_FROM_EMAIL,
				to: [recipient.data],
				reply_to: order.customer.email,
				subject: oneLine(`${labels.fr.adminSubject} — ${order.customer.company} — ${formatDate(order.customer.deliveryDate, 'fr')}`),
				text: admin.text,
				html: admin.html,
			});
			if (!adminSent) return reply(502, 'unavailable');
		} catch {
			console.error('Order email request failed or timed out.');
			return reply(502, 'unavailable');
		}
		// La commande est transmise : un échec de la confirmation n'annule pas la demande.
		try {
			const clientSent = await send(RESEND_API_KEY, `order-client-${order.requestId}`, {
				from: QUOTE_FROM_EMAIL,
				to: [order.customer.email],
				reply_to: recipient.data,
				subject: t.clientSubject,
				text: `${t.clientIntro(order.customer.name)}\n\n${t.recap}\n\n${client.text}\n\n${t.clientOutro}`,
				html: `<p style="font-family:Arial,sans-serif;font-size:14px">${escapeHtml(t.clientIntro(order.customer.name)).replace(/\n/g, '<br>')}</p><h2 style="font-family:Arial,sans-serif;font-size:16px">${t.recap}</h2>${client.html}<p style="font-family:Arial,sans-serif;font-size:14px">${escapeHtml(t.clientOutro).replace(/\n/g, '<br>')}</p>`,
			});
			return reply(200, clientSent ? 'accepted' : 'accepted-no-confirmation');
		} catch {
			console.error('Order confirmation email failed or timed out.');
			return reply(200, 'accepted-no-confirmation');
		}
	};
}

export default {
	fetch: createOrderSubmitHandler({ fetchImpl: fetch, env: process.env, now: () => new Date() }),
};

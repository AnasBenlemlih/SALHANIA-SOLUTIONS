const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

/** Charge un fichier de api/ dans un contexte isolé, avec des modules et un environnement simulés. */
function load(file, { env = {}, modules = {} } = {}) {
	const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
		compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
	}).outputText;
	const exports = {};
	vm.runInNewContext(source, {
		exports,
		require: (name) => (name in modules ? modules[name] : require(name)),
		Response, Request, TextEncoder, URL, AbortSignal, Intl, Date, Math, Number, btoa,
		fetch: () => { throw new Error('network disabled in tests'); },
		process: { env }, console: { error() {} },
	});
	return exports;
}

class APIError extends Error {
	constructor(status) { super('api'); this.status = status; }
}
class RateLimitError extends APIError {}
class FakeAnthropic {}
FakeAnthropic.APIError = APIError;
FakeAnthropic.RateLimitError = RateLimitError;
const rulesModule = load('api/_order-rules.ts');
// Résultats recopiés dans ce contexte pour que deepStrictEqual compare les mêmes prototypes.
const rules = { ...rulesModule, parseOrderWithRules: (...args) => JSON.parse(JSON.stringify(rulesModule.parseOrderWithRules(...args))) };
const localModule = load('api/_order-local.ts', { modules: { './_order-rules.js': rulesModule } });
const anthropicModules = {
	'./_order-rules.js': rulesModule,
	'./_order-local.js': localModule,
	'@anthropic-ai/sdk': { __esModule: true, default: FakeAnthropic },
	'@anthropic-ai/sdk/helpers/beta/zod': { betaZodOutputFormat: (schema) => ({ type: 'json_schema', schema }) },
};

const ORIGIN = 'https://example.com';
const post = (path, data, origin = ORIGIN) =>
	new Request(`${ORIGIN}${path}`, {
		method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify(data),
	});

// ---------- Analyse du texte ----------

function parseSetup(output, { fail } = {}) {
	const { createOrderParseHandler } = load('api/order-parse.ts', { modules: anthropicModules });
	const calls = [];
	const client = {
		beta: {
			messages: {
				parse: async (params) => {
					calls.push(params);
					if (fail) throw fail;
					return { stop_reason: 'end_turn', parsed_output: output };
				},
			},
		},
	};
	const handler = createOrderParseHandler({ createClient: () => client, now: () => new Date('2026-12-19T10:00:00Z') });
	return { handler, calls };
}
const sample = 'Je veux pour le 25/12/2026 du pain, fromage pour 20 personnes, café et une machine à panini';
const modelOutput = {
	deliveryDate: '2026-12-25',
	headcount: 20,
	items: [
		{ title: 'Baguette tradition', category: 'food', quantity: 10.4, unit: 'piece', estimated: true, note: '', photoQuery: 'fresh baguette <script>' },
		{ title: 'Machine à panini', category: 'equipment', quantity: 0, unit: 'piece', estimated: false, note: '', photoQuery: 'panini press' },
		{ title: '   ', category: 'other', quantity: 1, unit: 'piece', estimated: true, note: '', photoQuery: '' },
	],
};

test('parse: the text is sent as data with the model, effort and fallback settings', async () => {
	const { handler, calls } = parseSetup(modelOutput);
	const response = await handler(post('/api/order-parse', { text: sample, locale: 'fr', website: '' }));
	assert.equal(response.status, 200);
	const params = calls[0];
	assert.equal(params.model, 'claude-opus-5-5');
	assert.equal(params.output_config.effort, 'low');
	assert.equal(params.fallbacks, 'default');
	assert.ok(params.messages[0].content.includes(`<demande_client>\n${sample}\n</demande_client>`));
	assert.ok(params.messages[0].content.includes('Date du jour : 2026-12-19'));
});

test('parse: output is cleaned (bounds, empty titles, photo keywords)', async () => {
	const { handler } = parseSetup(modelOutput);
	const body = await (await handler(post('/api/order-parse', { text: sample, locale: 'fr', website: '' }))).json();
	assert.equal(body.code, 'ok');
	assert.equal(body.deliveryDate, '2026-12-25');
	assert.equal(body.headcount, 20);
	assert.equal(body.items.length, 2);
	assert.equal(body.items[0].quantity, 10);
	assert.equal(body.items[1].quantity, 1);
	assert.equal(body.items[0].photoQuery, 'fresh baguette script');
});

test('parse: a past date is reported and dropped, an empty list is reported', async () => {
	const past = await (await parseSetup({ ...modelOutput, deliveryDate: '2026-12-01' }).handler(
		post('/api/order-parse', { text: sample, locale: 'fr', website: '' }))).json();
	assert.equal(past.deliveryDate, null);
	assert.equal(past.pastDate, true);
	const empty = await (await parseSetup({ deliveryDate: null, headcount: null, items: [] }).handler(
		post('/api/order-parse', { text: 'bonjour, merci beaucoup', locale: 'fr', website: '' }))).json();
	assert.equal(empty.code, 'empty');
});

test('parse: invalid input, other origins and the honeypot never reach the model', async () => {
	const { handler, calls } = parseSetup(modelOutput);
	assert.equal((await handler(post('/api/order-parse', { text: 'court', locale: 'fr', website: '' }))).status, 400);
	assert.equal((await handler(post('/api/order-parse', { text: 'a'.repeat(1001), locale: 'fr', website: '' }))).status, 400);
	assert.equal((await handler(post('/api/order-parse', { text: sample, locale: 'de', website: '' }))).status, 400);
	assert.equal((await handler(post('/api/order-parse', { text: sample, locale: 'fr', website: '' }, 'https://evil.example'))).status, 403);
	const bot = await handler(post('/api/order-parse', { text: sample, locale: 'fr', website: 'x' }));
	assert.equal((await bot.json()).code, 'empty');
	assert.equal(calls.length, 0);
});

test('parse: without a key or when Claude fails, the free rules answer', async () => {
	const { createOrderParseHandler } = load('api/order-parse.ts', { modules: anthropicModules });
	const noKey = createOrderParseHandler({ createClient: () => null, now: () => new Date('2026-12-19T10:00:00Z') });
	const free = await (await noKey(post('/api/order-parse', { text: sample, locale: 'fr', website: '' }))).json();
	assert.equal(free.engine, 'rules');
	assert.equal(free.code, 'ok');
	for (const fail of [new RateLimitError(429), new APIError(500), new Error('timeout')]) {
		const response = await parseSetup(modelOutput, { fail }).handler(post('/api/order-parse', { text: sample, locale: 'fr', website: '' }));
		assert.equal(response.status, 200);
		assert.equal((await response.json()).engine, 'rules');
	}
});

test('local LLM: unknown words are refined through the protected tunnel, failures keep the rules', async () => {
	const { createOrderParseHandler } = load('api/order-parse.ts', { modules: anthropicModules });
	const calls = [];
	const tunnel = async (url, init) => {
		calls.push([String(url), init]);
		return Response.json({ message: { content: JSON.stringify({ items: [
			{ title: 'Ballons de baudruche assortis', category: 'supplies', unit: 'pack', quantity: 2, photoQuery: 'party balloons' },
		] }) } });
	};
	const local = { url: 'https://demo.ngrok-free.app', auth: 'salhania:secret', model: 'qwen2.5:7b' };
	const text = 'Pour 20 personnes : du pain et des ballons';
	const handler = createOrderParseHandler({ createClient: () => null, now: () => new Date('2026-12-19T10:00:00Z'), local, fetchImpl: tunnel });
	const body = await (await handler(post('/api/order-parse', { text, locale: 'fr', website: '' }))).json();
	assert.equal(body.engine, 'rules+local');
	assert.deepEqual(body.items.map((i) => i.title), ['Baguette tradition', 'Ballons de baudruche assortis']);
	assert.equal(body.items[0].quantity, 5);
	assert.equal(calls[0][0], 'https://demo.ngrok-free.app/api/chat');
	assert.equal(calls[0][1].headers.Authorization, `Basic ${Buffer.from('salhania:secret').toString('base64')}`);
	assert.ok(JSON.parse(calls[0][1].body).messages[1].content.includes('1. Ballons'));

	const down = createOrderParseHandler({ createClient: () => null, now: () => new Date('2026-12-19T10:00:00Z'), local,
		fetchImpl: async () => { throw new Error('tunnel closed'); } });
	const fallback = await (await down(post('/api/order-parse', { text, locale: 'fr', website: '' }))).json();
	assert.equal(fallback.engine, 'rules');
	assert.equal(fallback.items[1].title, 'Ballons');
});

test('rules: the example order becomes a precise list with date and estimated quantities', () => {
	const text = "je veux pour le 25/12/2026 une commande de pain, fromage , pour 20 personnes , cafe, jus orange fraiche, l'eau, bar proteine, fruits mixte, fruits secs";
	const result = rules.parseOrderWithRules(text, 'fr', '2026-12-19');
	assert.equal(result.deliveryDate, '2026-12-25');
	assert.equal(result.headcount, 20);
	const byTitle = Object.fromEntries(result.items.map((item) => [item.title, item]));
	assert.deepEqual(Object.keys(byTitle), [
		'Baguette tradition', 'Plateau de fromages', 'Café en grains', 'Jus d’orange frais pressé',
		'Eau minérale plate (bouteille 50 cl)', 'Barres protéinées', 'Corbeille de fruits frais de saison', 'Fruits secs assortis',
	]);
	assert.equal(byTitle['Baguette tradition'].quantity, 5);
	assert.equal(byTitle['Eau minérale plate (bouteille 50 cl)'].quantity, 20);
	assert.equal(byTitle['Barres protéinées'].estimated, true);
});

test('rules: equipment, explicit quantities, units, English and unknown items', () => {
	const fr = rules.parseOrderWithRules('2 machines à panini, un air fryer, 10 kg de fromage et des ballons', 'fr', '2026-12-19');
	assert.deepEqual(fr.items.map((i) => [i.title, i.quantity, i.unit, i.category]), [
		['Machine à panini', 2, 'piece', 'equipment'],
		['Friteuse à air chaud (air fryer)', 1, 'piece', 'equipment'],
		['Plateau de fromages', 10, 'kg', 'food'],
		['Ballons', 1, 'piece', 'other'],
	]);
	assert.equal(fr.items[1].estimated, true);
	assert.equal(fr.items[0].estimated, false);
	const en = rules.parseOrderWithRules('Tomorrow, for 12 people: coffee machine, orange juice and croissants', 'en', '2026-12-19');
	assert.equal(en.deliveryDate, '2026-12-20');
	assert.deepEqual(en.items.map((i) => [i.title, i.quantity]), [['Coffee machine', 1], ['Fresh orange juice', 3], ['Assorted pastries', 18]]);
	assert.equal(rules.parseOrderWithRules('bonjour, merci beaucoup', 'fr', '2026-12-19').items.length, 0);
});

// ---------- Photos ----------

test('photo: returns a Pexels photo with credit, cached, and falls back without a key', async () => {
	const { handlePhoto } = load('api/order-photo.ts');
	const pexels = async () => Response.json({ photos: [{
		url: 'https://www.pexels.com/photo/1', photographer: 'Ana', photographer_url: 'https://www.pexels.com/@ana', alt: 'bread',
		src: { small: 'https://images.pexels.com/photos/1/small.jpg', medium: 'https://images.pexels.com/photos/1/medium.jpg' },
	}] });
	const get = (q, site = 'same-origin') => new Request(`${ORIGIN}/api/order-photo?q=${encodeURIComponent(q)}`, { headers: { 'sec-fetch-site': site } });
	const ok = await handlePhoto(get('fresh baguette'), pexels, 'key');
	const body = await ok.json();
	assert.equal(body.code, 'ok');
	assert.equal(body.photographer, 'Ana');
	assert.match(ok.headers.get('cache-control'), /s-maxage/);
	assert.equal((await (await handlePhoto(get('fresh baguette'), pexels, undefined)).json()).code, 'none');
	assert.equal((await handlePhoto(get('<script>'), pexels, 'key')).status, 400);
	assert.equal((await handlePhoto(get('bread', 'cross-site'), pexels, 'key')).status, 403);
	const down = await handlePhoto(get('bread'), async () => { throw new Error('down'); }, 'key');
	assert.equal((await down.json()).code, 'none');
});

// ---------- Envoi de la commande ----------

const env = { RESEND_API_KEY: 'test-only', QUOTE_FROM_EMAIL: 'devis@notifications.example.com', QUOTE_TO_EMAIL: 'contact@salhania-solutions.fr' };
const order = {
	locale: 'en',
	customer: { name: 'Jane', company: 'Acme <b>', email: 'jane@example.com', phone: '', city: 'Paris', deliveryDate: '2026-12-25', comment: '' },
	items: [{ title: 'Baguette <img src=x>', category: 'food', quantity: 10, unit: 'piece', estimated: true, note: '' }],
	website: '',
	requestId: '5ec3e620-5b1d-4efb-b99d-279c914b09f2',
};
function submitSetup(responder = async () => Response.json({ id: 'email-id' })) {
	const { createOrderSubmitHandler } = load('api/order-submit.ts');
	const calls = [];
	const handler = createOrderSubmitHandler({
		fetchImpl: async (...args) => { calls.push(args); return responder(calls.length); },
		env, now: () => new Date('2026-12-19T10:00:00Z'),
	});
	return { handler, calls };
}

test('submit: Salhania then the customer receive escaped emails with idempotency keys', async () => {
	const { handler, calls } = submitSetup();
	const response = await handler(post('/api/order-submit', order));
	assert.equal((await response.json()).code, 'accepted');
	assert.equal(calls.length, 2);
	const admin = JSON.parse(calls[0][1].body);
	const client = JSON.parse(calls[1][1].body);
	assert.deepEqual(admin.to, ['contact@salhania-solutions.fr']);
	assert.equal(admin.reply_to, 'jane@example.com');
	assert.ok(admin.html.includes('Baguette &lt;img src=x&gt;'));
	assert.ok(!admin.html.includes('<img'));
	assert.ok(admin.subject.includes('Acme <b>'));
	assert.deepEqual(client.to, ['jane@example.com']);
	assert.equal(client.subject, 'We have received your order request');
	assert.ok(client.text.includes('10 piece(s) (estimated)'));
	assert.equal(calls[0][1].headers['Idempotency-Key'], `order-admin-${order.requestId}`);
	assert.equal(calls[1][1].headers['Idempotency-Key'], `order-client-${order.requestId}`);
});

test('submit: invalid orders, past dates, bots and other origins send nothing', async () => {
	const { handler, calls } = submitSetup();
	const tooMany = Array.from({ length: 81 }, () => order.items[0]);
	for (const data of [{ ...order, items: [] }, { ...order, items: tooMany }, { ...order, customer: { ...order.customer, email: 'bad' } }]) {
		assert.equal((await handler(post('/api/order-submit', data))).status, 400);
	}
	const past = await handler(post('/api/order-submit', { ...order, customer: { ...order.customer, deliveryDate: '2026-12-01' } }));
	assert.equal((await past.json()).code, 'date');
	assert.equal((await handler(post('/api/order-submit', order, 'https://evil.example'))).status, 403);
	assert.equal((await (await handler(post('/api/order-submit', { ...order, website: 'bot' }))).json()).code, 'accepted');
	assert.equal(calls.length, 0);
});

test('submit: a failed Salhania email is an error, a failed confirmation is not', async () => {
	const adminDown = submitSetup(async () => Response.json({}, { status: 500 }));
	assert.equal((await adminDown.handler(post('/api/order-submit', order))).status, 502);
	assert.equal(adminDown.calls.length, 1);
	const clientDown = submitSetup(async (n) => (n === 1 ? Response.json({ id: 'ok' }) : Response.json({}, { status: 500 })));
	const response = await clientDown.handler(post('/api/order-submit', order));
	assert.equal(response.status, 200);
	assert.equal((await response.json()).code, 'accepted-no-confirmation');
});

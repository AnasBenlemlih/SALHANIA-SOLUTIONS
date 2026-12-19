/**
 * Analyse gratuite d'une demande de commande, sans IA : dictionnaire de produits courants,
 * date, nombre de personnes et quantités. Sert quand ANTHROPIC_API_KEY est absente ou que l'API échoue.
 * Le fichier commence par « _ » : Vercel ne le publie pas comme fonction.
 */

export type Category = 'food' | 'drink' | 'supplies' | 'equipment' | 'other';
export type Unit = 'piece' | 'kg' | 'liter' | 'bottle' | 'box' | 'pack';

export interface ParsedItem {
	title: string;
	category: Category;
	quantity: number;
	unit: Unit;
	estimated: boolean;
	note: string;
	photoQuery: string;
}

export interface ParsedOrder {
	deliveryDate: string | null;
	headcount: number | null;
	items: ParsedItem[];
}

interface Product {
	/** Motif sur le texte en minuscules sans accents. */
	match: RegExp;
	fr: string;
	en: string;
	category: Category;
	unit: Unit;
	/** Quantité par personne quand un nombre de personnes est donné. */
	perPerson: number;
	photo: string;
}

const p = (pattern: string, fr: string, en: string, category: Category, unit: Unit, perPerson: number, photo: string): Product => ({
	match: new RegExp(`(?:^|[^a-z])(?:${pattern})(?=$|[^a-z])`),
	fr, en, category, unit, perPerson, photo,
});

// Ordre important : les expressions longues avant les mots courts (« machine a cafe » avant « cafe »).
const catalog: Product[] = [
	// Matériel
	p('air ?fryers?|friteuses? (?:a air|sans huile)|airfryers?', 'Friteuse à air chaud (air fryer)', 'Air fryer', 'equipment', 'piece', 0, 'air fryer kitchen'),
	p('(?:machines?|presses?|appareils?|grills?) (?:a |de )?paninis?|panini (?:press|makers?|machines?|grills?)', 'Machine à panini', 'Panini press', 'equipment', 'piece', 0, 'panini press grill'),
	p('machines? (?:a |de )?(?:cafe|expresso|espresso)|coffee (?:machines?|makers?)|cafetieres?', 'Machine à café', 'Coffee machine', 'equipment', 'piece', 0, 'coffee machine'),
	p('fontaines? (?:a |d.)?eau|water (?:coolers?|fountains?|dispensers?)', 'Fontaine à eau', 'Water cooler', 'equipment', 'piece', 0, 'water cooler dispenser'),
	p('bouilloires?|kettles?', 'Bouilloire électrique', 'Electric kettle', 'equipment', 'piece', 0, 'electric kettle'),
	p('micro.?ondes?|microwaves?', 'Four micro-ondes', 'Microwave oven', 'equipment', 'piece', 0, 'microwave oven'),
	p('refrigerateurs?|frigos?|fridges?|refrigerators?', 'Réfrigérateur', 'Refrigerator', 'equipment', 'piece', 0, 'refrigerator'),
	p('grille.?pains?|toasters?', 'Grille-pain', 'Toaster', 'equipment', 'piece', 0, 'toaster'),
	p('mixeurs?|blenders?', 'Blender', 'Blender', 'equipment', 'piece', 0, 'blender'),
	p('distributeurs? automatiques?|vending machines?', 'Distributeur automatique', 'Vending machine', 'equipment', 'piece', 0, 'vending machine'),
	// Boissons
	p('jus (?:d.)?oranges?(?: frais| fraiche| presse)*|orange juice', 'Jus d’orange frais pressé', 'Fresh orange juice', 'drink', 'liter', 0.25, 'fresh orange juice'),
	p('jus de pommes?|apple juice', 'Jus de pomme', 'Apple juice', 'drink', 'liter', 0.2, 'apple juice'),
	p('jus|juices?', 'Jus de fruits assortis', 'Assorted fruit juices', 'drink', 'liter', 0.25, 'fruit juice'),
	p('eaux? (?:gazeuses?|petillantes?)|sparkling water', 'Eau gazeuse (bouteille 50 cl)', 'Sparkling water (50 cl bottle)', 'drink', 'bottle', 0.5, 'sparkling water bottle'),
	p('eaux?|water', 'Eau minérale plate (bouteille 50 cl)', 'Still mineral water (50 cl bottle)', 'drink', 'bottle', 1, 'mineral water bottle'),
	p('capsules?|dosettes?|pods?', 'Capsules de café', 'Coffee capsules', 'drink', 'box', 0.1, 'coffee capsules'),
	p('cafes?|coffees?', 'Café en grains', 'Coffee beans', 'drink', 'kg', 0.02, 'coffee beans'),
	p('thes?|teas?|infusions?', 'Thés et infusions assortis', 'Assorted teas', 'drink', 'box', 0.1, 'tea bags'),
	p('laits?|milk', 'Lait demi-écrémé', 'Semi-skimmed milk', 'drink', 'liter', 0.05, 'milk bottle'),
	p('sodas?|cocas?|colas?|boissons? fraiches?|soft drinks?', 'Sodas assortis (canette 33 cl)', 'Assorted soft drinks (33 cl can)', 'drink', 'piece', 0.5, 'soda cans'),
	// Alimentaire
	p('fruits? secs?|dried fruits?|noix|amandes?|nuts', 'Fruits secs assortis', 'Assorted dried fruit and nuts', 'food', 'kg', 0.03, 'dried fruits nuts'),
	p('fruits?|fruit', 'Corbeille de fruits frais de saison', 'Fresh seasonal fruit basket', 'food', 'kg', 0.2, 'fresh fruit basket'),
	p('(?:barres?|bars?) (?:de )?(?:proteines?|proteinees?|cereales?)|protein bars?|cereal bars?', 'Barres protéinées', 'Protein bars', 'food', 'piece', 1, 'protein bar'),
	p('viennoiseries?|croissants?|pains? au chocolat|pastries|pastry', 'Viennoiseries assorties', 'Assorted pastries', 'food', 'piece', 1.5, 'croissant pastries'),
	p('pains?|baguettes?|breads?', 'Baguette tradition', 'Traditional baguette', 'food', 'piece', 0.25, 'fresh baguette bread'),
	p('fromages?|cheeses?', 'Plateau de fromages', 'Cheese platter', 'food', 'kg', 0.05, 'cheese platter'),
	p('charcuteries?|cold cuts?|jambons?|ham', 'Plateau de charcuterie', 'Cold cuts platter', 'food', 'kg', 0.05, 'charcuterie board'),
	p('sandwichs?|sandwiches', 'Sandwichs assortis', 'Assorted sandwiches', 'food', 'piece', 1, 'sandwiches'),
	p('salades?|salads?', 'Salades composées', 'Mixed salads', 'food', 'piece', 1, 'mixed salad bowl'),
	p('biscuits?|cookies?|gateaux secs?', 'Biscuits assortis', 'Assorted biscuits', 'food', 'pack', 0.2, 'cookies biscuits'),
	p('gateaux?|cakes?|patisseries?', 'Gâteau', 'Cake', 'food', 'piece', 0.1, 'cake'),
	p('chocolats?|chocolate', 'Chocolats assortis', 'Assorted chocolates', 'food', 'box', 0.1, 'chocolates'),
	p('yaourts?|yogh?urts?', 'Yaourts nature', 'Plain yogurts', 'food', 'piece', 1, 'yogurt'),
	p('chips|crisps', 'Chips (sachet)', 'Crisps (bag)', 'food', 'pack', 0.2, 'potato chips'),
	p('sucres?|sugar', 'Sucre en morceaux', 'Sugar cubes', 'food', 'box', 0.05, 'sugar cubes'),
	// Consommables
	p('gobelets?|verres? jetables?|cups?', 'Gobelets jetables (lot de 50)', 'Disposable cups (pack of 50)', 'supplies', 'pack', 0.04, 'disposable cups'),
	p('assiettes?|plates?', 'Assiettes jetables (lot de 50)', 'Disposable plates (pack of 50)', 'supplies', 'pack', 0.02, 'disposable plates'),
	p('serviettes?|napkins?', 'Serviettes en papier (lot de 100)', 'Paper napkins (pack of 100)', 'supplies', 'pack', 0.02, 'paper napkins'),
	p('couverts?|cutlery', 'Couverts jetables (lot de 50)', 'Disposable cutlery (pack of 50)', 'supplies', 'pack', 0.02, 'disposable cutlery'),
	p('touillettes?|stirrers?', 'Touillettes en bois (lot de 100)', 'Wooden stirrers (pack of 100)', 'supplies', 'pack', 0.01, 'wooden coffee stirrers'),
	p('papiers? toilettes?|toilet paper', 'Papier toilette', 'Toilet paper', 'supplies', 'pack', 0, 'toilet paper rolls'),
	p('essuie.?tout|paper towels?', 'Essuie-tout', 'Paper towels', 'supplies', 'pack', 0, 'paper towels'),
	p('sacs? poubelles?|bin bags?|trash bags?', 'Sacs poubelle', 'Bin bags', 'supplies', 'pack', 0, 'trash bags'),
];

const unitWords: [RegExp, Unit][] = [
	[/^(?:kg|kilos?|kilogrammes?)$/, 'kg'],
	[/^(?:l|litres?|liters?|litres)$/, 'liter'],
	[/^(?:bouteilles?|bottles?)$/, 'bottle'],
	[/^(?:boites?|boxes|box|cartons?)$/, 'box'],
	[/^(?:packs?|lots?|paquets?|sachets?)$/, 'pack'],
];

const months: Record<string, number> = {
	janvier: 1, january: 1, jan: 1, fevrier: 2, february: 2, feb: 2, mars: 3, march: 3, avril: 4, april: 4, mai: 5, may: 5,
	juin: 6, june: 6, juillet: 7, july: 7, aout: 8, august: 8, septembre: 9, september: 9, octobre: 10, october: 10,
	novembre: 11, november: 11, decembre: 12, december: 12, dec: 12,
};

const normalize = (text: string) =>
	text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[’`]/g, "'");

const pad = (n: number) => String(n).padStart(2, '0');

function toIso(year: number, month: number, day: number): string | null {
	const date = new Date(Date.UTC(year, month - 1, day));
	if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
	return `${year}-${pad(month)}-${pad(day)}`;
}

/** Cherche une date (25/12/2026, 25 décembre, 2026-12-25, demain…) ; `today` au format AAAA-MM-JJ. */
function findDate(text: string, today: string): { iso: string | null; raw: string | null } {
	const [ty, tm, td] = today.split('-').map(Number);
	let m = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
	if (m) return { iso: toIso(+m[1], +m[2], +m[3]), raw: m[0] };
	m = text.match(/\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/);
	if (m) {
		let year = m[3] ? +m[3] : ty;
		if (year < 100) year += 2000;
		if (!m[3] && (+m[2] < tm || (+m[2] === tm && +m[1] < td))) year += 1;
		return { iso: toIso(year, +m[2], +m[1]), raw: m[0] };
	}
	m = text.match(new RegExp(`\\b(\\d{1,2})(?:er)? (${Object.keys(months).join('|')})\\b(?: (\\d{4}))?`));
	if (m) {
		const month = months[m[2]];
		let year = m[3] ? +m[3] : ty;
		if (!m[3] && (month < tm || (month === tm && +m[1] < td))) year += 1;
		return { iso: toIso(year, month, +m[1]), raw: m[0] };
	}
	const relative = text.match(/\b(apres.?demain|demain|day after tomorrow|tomorrow)\b/);
	if (relative) {
		const days = /apres|after/.test(relative[1]) ? 2 : 1;
		const date = new Date(Date.UTC(ty, tm - 1, td + days));
		return { iso: date.toISOString().slice(0, 10), raw: relative[0] };
	}
	return { iso: null, raw: null };
}

const HEADCOUNT = /\b(\d{1,5}) ?(?:personnes?|pers\b|invites?|convives?|participants?|collaborateurs?|salaries?|people|persons?|guests?|attendees?)/;

// Mots de liaison retirés avant de juger si un morceau de texte inconnu est un article.
const FILLER =
	/\b(?:je|j|nous|on|il|me|nous|veux|voudrais|voudrions|aimerais|souhaite|souhaitons|faut|faudrait|besoin|avons|ai|commander|commande|une|un|des|du|de|la|le|les|l|d|pour|avec|aussi|egalement|svp|merci|bonjour|et|ou|plus|ainsi|que|a|au|aux|en|i|we|want|would|like|need|an|a|the|of|for|and|with|some|please|order|also|plus|quelques|tous|toutes|beaucoup|bonsoir|salut|cordialement|stp|hello|hi|thanks|thank|you|regards|bien|tres)\b/g;

/** Analyse le texte et renvoie la liste d'articles reconnus, dans la langue demandée. */
export function parseOrderWithRules(text: string, locale: 'fr' | 'en', today: string): ParsedOrder {
	let normalized = normalize(text);
	const date = findDate(normalized, today);
	if (date.raw) normalized = normalized.replace(date.raw, ' ');
	const head = normalized.match(HEADCOUNT);
	const headcount = head ? Number(head[1]) || null : null;
	if (head) normalized = normalized.replace(head[0], ' ');

	const items: ParsedItem[] = [];
	const seen = new Set<string>();
	const segments = normalized.split(/[,;\n+]|\bet\b|\band\b|\bainsi que\b|\bavec\b|\bwith\b|\bplus\b/);

	for (const original of segments) {
		let segment = ` ${original.trim()} `;
		if (!segment.trim()) continue;
		let matched = false;
		for (const product of catalog) {
			const found = segment.match(product.match);
			if (!found) continue;
			matched = true;
			// Quantité explicite juste avant le produit : « 3 machines », « 10 kg de fromage », « 2 x café ».
			const before = segment.slice(0, found.index! + 1);
			const qty = before.match(/(\d{1,4}) ?(?:x )?([a-z]+)?\s*(?:de |d'|of )?\s*$/);
			segment = segment.replace(found[0], ' ');
			const key = product.fr;
			if (seen.has(key)) continue;
			seen.add(key);
			let quantity = 1;
			let unit = product.unit;
			let estimated = true;
			if (qty) {
				quantity = Number(qty[1]);
				estimated = false;
				const word = qty[2];
				const explicitUnit = word ? unitWords.find(([pattern]) => pattern.test(word))?.[1] : undefined;
				if (explicitUnit) unit = explicitUnit;
			} else if (headcount && product.perPerson > 0) {
				quantity = Math.ceil(headcount * product.perPerson);
			}
			items.push({
				title: locale === 'fr' ? product.fr : product.en,
				category: product.category,
				quantity: Math.min(9999, Math.max(1, quantity)),
				unit,
				estimated,
				note: '',
				photoQuery: product.photo,
			});
		}
		if (matched) continue;
		// Morceau non reconnu : on le garde comme article « Autre » s'il reste un vrai mot.
		const rest = original.replace(/\d+/g, ' ').replace(FILLER, ' ').replace(/[^a-z' -]/g, ' ').replace(/\s+/g, ' ').trim();
		if (rest.length >= 3 && rest.length <= 40 && rest.split(' ').length <= 5) {
			const title = rest.charAt(0).toUpperCase() + rest.slice(1);
			if (seen.has(title)) continue;
			seen.add(title);
			items.push({ title, category: 'other', quantity: 1, unit: 'piece', estimated: true, note: '', photoQuery: rest });
		}
	}

	return { deliveryDate: date.iso, headcount, items: items.slice(0, 40) };
}

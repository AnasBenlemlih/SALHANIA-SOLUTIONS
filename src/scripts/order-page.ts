/** Logique navigateur de la page « Commander » : génération par l'IA, liste éditable, envoi et abandon. */

type Category = 'food' | 'drink' | 'supplies' | 'equipment' | 'other';
type Unit = 'piece' | 'kg' | 'liter' | 'bottle' | 'box' | 'pack';

interface Photo {
	src: string;
	photographer: string;
	photographerUrl: string;
}

interface Item {
	id: string;
	title: string;
	category: Category;
	quantity: number;
	unit: Unit;
	estimated: boolean;
	note: string;
	photoQuery: string;
	/** undefined = pas encore cherchée, null = aucune photo. */
	photo?: Photo | null;
}

interface State {
	items: Item[];
	deliveryDate: string;
	headcount: number | null;
}

type Texts = Record<string, string> & {
	categories: Record<Category, string>;
	units: Record<Unit, string>;
};

const STORAGE_KEY = 'salhania-order-v1';
const MAX_ITEMS = 80;
const categories: Category[] = ['food', 'drink', 'supplies', 'equipment', 'other'];
const units: Unit[] = ['piece', 'kg', 'liter', 'bottle', 'box', 'pack'];
const icons: Record<Category, string> = { food: '🥖', drink: '🥤', supplies: '📦', equipment: '🔌', other: '🛒' };

const fill = (template: string, values: Record<string, string | number>) =>
	template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));

/** Clé de doublon : titre sans accents ni casse + unité (arbitrage PO). */
const itemKey = (item: Pick<Item, 'title' | 'unit'>) =>
	`${item.title.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()}|${item.unit}`;

const clampQuantity = (value: number) => Math.min(9999, Math.max(1, Math.round(Number.isFinite(value) ? value : 1)));

const todayIso = () => {
	const now = new Date();
	return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

function loadState(): State {
	try {
		const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
		if (saved && Array.isArray(saved.items)) {
			const items = (saved.items as Item[]).filter(
				(item) => typeof item.title === 'string' && categories.includes(item.category) && units.includes(item.unit),
			);
			return {
				items: items.slice(0, MAX_ITEMS).map((item) => ({ ...item, quantity: clampQuantity(item.quantity) })),
				deliveryDate: typeof saved.deliveryDate === 'string' ? saved.deliveryDate : '',
				headcount: typeof saved.headcount === 'number' ? saved.headcount : null,
			};
		}
	} catch {
		// Stockage illisible ou désactivé : on repart d'une liste vide.
	}
	return { items: [], deliveryDate: '', headcount: null };
}

export function initOrderPage() {
	const app = document.querySelector<HTMLElement>('#order-app');
	const textsNode = document.querySelector('#order-texts');
	if (!app || !textsNode) return;
	const t = JSON.parse(textsNode.textContent ?? '{}') as Texts;
	const locale = app.dataset.locale === 'en' ? 'en' : 'fr';

	const $ = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
	const generateForm = $<HTMLFormElement>('#order-generate');
	const textInput = $<HTMLTextAreaElement>('#order-text');
	const generateButton = generateForm.querySelector<HTMLButtonElement>('button[type="submit"]')!;
	const generateStatus = $<HTMLParagraphElement>('#order-generate-status');
	const website = $<HTMLInputElement>('#order-website');
	const dateInput = $<HTMLInputElement>('#order-date');
	const headcountNode = $<HTMLParagraphElement>('#order-headcount');
	const toolbar = $<HTMLDivElement>('#order-toolbar');
	const selectAll = $<HTMLInputElement>('#order-select-all');
	const removeSelected = $<HTMLButtonElement>('#order-remove-selected');
	const list = $<HTMLUListElement>('#order-items');
	const emptyNode = $<HTMLParagraphElement>('#order-empty');
	const photoNote = $<HTMLParagraphElement>('#order-photo-note');
	const addForm = $<HTMLFormElement>('#order-add');
	const validateButton = $<HTMLButtonElement>('#order-validate');
	const abandonButton = $<HTMLButtonElement>('#order-abandon');
	const listStatus = $<HTMLParagraphElement>('#order-list-status');
	const submitForm = $<HTMLFormElement>('#order-submit');
	const submitButton = submitForm.querySelector<HTMLButtonElement>('button[type="submit"]')!;
	const submitStatus = $<HTMLParagraphElement>('#order-submit-status');
	const dialog = $<HTMLDialogElement>('#order-abandon-dialog');

	let state = loadState();
	let requestId = crypto.randomUUID();
	const selected = new Set<string>();

	const save = () => {
		requestId = crypto.randomUUID();
		try {
			if (state.items.length || state.deliveryDate) localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
			else localStorage.removeItem(STORAGE_KEY);
		} catch {
			// Stockage plein ou désactivé : la liste reste utilisable sur la page.
		}
	};

	dateInput.min = todayIso();
	dateInput.value = state.deliveryDate;

	function renderItem(item: Item): HTMLLIElement {
		const li = document.createElement('li');
		li.className = 'flex items-start gap-3 py-4';

		const check = document.createElement('input');
		check.type = 'checkbox';
		check.className = 'mt-6 h-4 w-4 shrink-0 accent-teal-700';
		check.checked = selected.has(item.id);
		check.setAttribute('aria-label', fill(t.select, { title: item.title }));
		check.addEventListener('change', () => {
			if (check.checked) selected.add(item.id);
			else selected.delete(item.id);
			updateSelection();
		});

		const figure = document.createElement('div');
		figure.className = 'flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-stone-100 text-2xl';
		if (item.photo) {
			const img = document.createElement('img');
			img.src = item.photo.src;
			img.alt = '';
			img.width = 64;
			img.height = 64;
			img.loading = 'lazy';
			img.className = 'h-16 w-16 object-cover';
			figure.append(img);
		} else {
			const icon = document.createElement('span');
			icon.setAttribute('aria-hidden', 'true');
			icon.textContent = icons[item.category];
			figure.append(icon);
		}

		const text = document.createElement('div');
		text.className = 'min-w-0 flex-1';
		const title = document.createElement('p');
		title.className = 'font-medium text-slate-950';
		title.textContent = item.title;
		const meta = document.createElement('p');
		meta.className = 'mt-0.5 text-xs text-slate-600';
		meta.textContent = [t.categories[item.category], item.note].filter(Boolean).join(' · ');
		text.append(title, meta);
		if (item.photo) {
			const credit = document.createElement('a');
			credit.href = item.photo.photographerUrl;
			credit.target = '_blank';
			credit.rel = 'noopener noreferrer';
			credit.className = 'mt-0.5 block text-xs text-slate-500 underline-offset-2 hover:underline';
			credit.textContent = `${t.photoCredit} : ${item.photo.photographer} (Pexels)`;
			text.append(credit);
		}

		const controls = document.createElement('div');
		controls.className = 'mt-2 flex flex-wrap items-center gap-2';
		const quantity = document.createElement('input');
		quantity.type = 'number';
		quantity.min = '1';
		quantity.max = '9999';
		quantity.value = String(item.quantity);
		quantity.className = 'w-20 rounded-lg border border-slate-300 px-2 py-2 text-right focus-visible:outline-2 focus-visible:outline-teal-700';
		quantity.setAttribute('aria-label', fill(t.quantity, { title: item.title }));
		quantity.addEventListener('change', () => {
			item.quantity = clampQuantity(Number(quantity.value));
			item.estimated = false;
			quantity.value = String(item.quantity);
			save();
			render();
		});
		const unit = document.createElement('select');
		unit.className = 'rounded-lg border border-slate-300 px-2 py-2 text-sm focus-visible:outline-2 focus-visible:outline-teal-700';
		unit.setAttribute('aria-label', fill(t.unit, { title: item.title }));
		for (const value of units) {
			const option = new Option(t.units[value], value, false, value === item.unit);
			unit.append(option);
		}
		unit.addEventListener('change', () => {
			item.unit = unit.value as Unit;
			save();
		});
		controls.append(quantity, unit);
		if (item.estimated) {
			const badge = document.createElement('span');
			badge.className = 'rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900';
			badge.textContent = t.estimated;
			badge.title = t.estimatedHelp;
			controls.append(badge);
		}

		const remove = document.createElement('button');
		remove.type = 'button';
		remove.className = 'rounded-full p-2 text-slate-500 transition hover:bg-red-50 hover:text-red-800 focus-visible:outline-2 focus-visible:outline-teal-700';
		remove.setAttribute('aria-label', fill(t.remove, { title: item.title }));
		remove.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
		remove.addEventListener('click', () => {
			removeItems(new Set([item.id]));
		});

		text.append(controls);
		li.append(check, figure, text, remove);
		return li;
	}

	function updateSelection() {
		removeSelected.disabled = selected.size === 0;
		selectAll.checked = state.items.length > 0 && selected.size === state.items.length;
		selectAll.indeterminate = selected.size > 0 && selected.size < state.items.length;
	}

	function render() {
		const hasItems = state.items.length > 0;
		list.replaceChildren(...state.items.map(renderItem));
		emptyNode.hidden = hasItems;
		toolbar.hidden = !hasItems;
		photoNote.hidden = !state.items.some((item) => item.photo);
		validateButton.disabled = !hasItems;
		abandonButton.disabled = !hasItems && !state.deliveryDate;
		headcountNode.hidden = !state.headcount;
		headcountNode.textContent = state.headcount ? fill(t.headcount, { count: state.headcount }) : '';
		for (const id of [...selected]) if (!state.items.some((item) => item.id === id)) selected.delete(id);
		updateSelection();
		if (!hasItems) submitForm.hidden = true;
	}

	function removeItems(ids: Set<string>) {
		state.items = state.items.filter((item) => !ids.has(item.id));
		for (const id of ids) selected.delete(id);
		save();
		render();
	}

	/** Ajoute des articles ; un doublon (même titre et unité) additionne sa quantité. */
	function mergeItems(incoming: Omit<Item, 'id'>[]) {
		let added = 0;
		for (const next of incoming) {
			const existing = state.items.find((item) => itemKey(item) === itemKey(next));
			if (existing) {
				existing.quantity = clampQuantity(existing.quantity + next.quantity);
				existing.estimated = existing.estimated || next.estimated;
			} else if (state.items.length < MAX_ITEMS) {
				state.items.push({ ...next, id: crypto.randomUUID() });
			} else continue;
			added += 1;
		}
		return added;
	}

	async function loadPhotos() {
		const pending = state.items.filter((item) => item.photo === undefined && item.photoQuery.length >= 2);
		await Promise.all(
			pending.map(async (item) => {
				try {
					const response = await fetch(`/api/order-photo?q=${encodeURIComponent(item.photoQuery)}`, {
						signal: AbortSignal.timeout(8000),
					});
					const body = await response.json();
					item.photo =
						body && body.code === 'ok' && typeof body.src === 'string' && body.src.startsWith('https://images.pexels.com/')
							? { src: body.src, photographer: String(body.photographer), photographerUrl: String(body.photographerUrl) }
							: null;
				} catch {
					item.photo = null;
				}
			}),
		);
		if (pending.length) {
			save();
			render();
		}
	}

	// ----- Génération -----
	generateButton.disabled = false;
	generateForm.addEventListener('submit', async (event) => {
		event.preventDefault();
		const text = textInput.value.trim();
		if (text.length < 10) {
			generateStatus.textContent = t.tooShort;
			textInput.setAttribute('aria-invalid', 'true');
			textInput.focus();
			return;
		}
		textInput.removeAttribute('aria-invalid');
		generateButton.disabled = true;
		textInput.disabled = true;
		generateButton.textContent = t.generating;
		generateStatus.textContent = t.generating;
		try {
			const response = await fetch('/api/order-parse', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ text, locale, website: website.value }),
				signal: AbortSignal.timeout(45000),
			});
			const body = await response.json();
			if (response.status === 429) {
				generateStatus.textContent = t.busy;
			} else if (!response.ok || !body || !Array.isArray(body.items)) {
				generateStatus.textContent = response.status === 400 ? t.tooShort : t.error;
			} else if (body.items.length === 0) {
				generateStatus.textContent = t.empty;
			} else {
				const added = mergeItems(
					(body.items as Omit<Item, 'id'>[]).map((item) => ({ ...item, quantity: clampQuantity(item.quantity), photo: undefined })),
				);
				const messages = [fill(t.added, { count: added })];
				if (typeof body.deliveryDate === 'string' && !state.deliveryDate) {
					state.deliveryDate = body.deliveryDate;
					dateInput.value = body.deliveryDate;
				}
				if (body.pastDate) messages.push(t.pastDate);
				if (typeof body.headcount === 'number') state.headcount = body.headcount;
				textInput.value = '';
				save();
				render();
				generateStatus.textContent = messages.join(' ');
				void loadPhotos();
			}
		} catch {
			generateStatus.textContent = t.error;
		} finally {
			generateButton.disabled = false;
			textInput.disabled = false;
			generateButton.textContent = t.generate;
		}
	});

	// ----- Édition -----
	dateInput.addEventListener('change', () => {
		state.deliveryDate = dateInput.value;
		dateInput.removeAttribute('aria-invalid');
		save();
		render();
	});
	selectAll.addEventListener('change', () => {
		selected.clear();
		if (selectAll.checked) for (const item of state.items) selected.add(item.id);
		render();
	});
	removeSelected.addEventListener('click', () => removeItems(new Set(selected)));
	addForm.addEventListener('submit', (event) => {
		event.preventDefault();
		if (!addForm.reportValidity()) return;
		const data = new FormData(addForm);
		const title = String(data.get('title') ?? '').trim();
		if (!title) return;
		mergeItems([
			{
				title: title.slice(0, 120),
				category: (categories.includes(data.get('category') as Category) ? data.get('category') : 'other') as Category,
				quantity: clampQuantity(Number(data.get('quantity'))),
				unit: (units.includes(data.get('unit') as Unit) ? data.get('unit') : 'piece') as Unit,
				estimated: false,
				note: '',
				photoQuery: '',
				photo: null,
			},
		]);
		addForm.reset();
		save();
		render();
		listStatus.textContent = fill(t.added, { count: 1 });
		addForm.querySelector<HTMLInputElement>('input[name="title"]')!.focus();
	});

	// ----- Abandon -----
	abandonButton.addEventListener('click', () => dialog.showModal());
	dialog.addEventListener('close', () => {
		if (dialog.returnValue !== 'confirm') {
			abandonButton.focus();
			return;
		}
		state = { items: [], deliveryDate: '', headcount: null };
		selected.clear();
		dateInput.value = '';
		save();
		render();
		listStatus.textContent = t.abandoned;
		textInput.focus();
	});

	// ----- Validation et envoi -----
	validateButton.addEventListener('click', () => {
		if (!state.deliveryDate || state.deliveryDate < todayIso()) {
			listStatus.textContent = t.dateInvalid;
			dateInput.setAttribute('aria-invalid', 'true');
			dateInput.focus();
			return;
		}
		listStatus.textContent = '';
		submitForm.hidden = false;
		submitForm.querySelector<HTMLElement>('#order-form-title')!.focus();
	});
	submitForm.addEventListener('input', (event) => {
		if (event.target instanceof HTMLElement) event.target.removeAttribute('aria-invalid');
	});
	submitForm.addEventListener('invalid', (event) => {
		if (event.target instanceof HTMLElement) event.target.setAttribute('aria-invalid', 'true');
	}, true);
	submitForm.addEventListener('submit', async (event) => {
		event.preventDefault();
		if (!submitForm.reportValidity()) return;
		if (!state.items.length) return;
		if (!state.deliveryDate || state.deliveryDate < todayIso()) {
			submitStatus.textContent = t.dateInvalid;
			dateInput.focus();
			return;
		}
		const data = new FormData(submitForm);
		const value = (name: string) => String(data.get(name) ?? '').trim();
		const fields = Array.from(submitForm.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea'));
		submitButton.disabled = true;
		fields.forEach((field) => { field.disabled = true; });
		submitStatus.textContent = t.sending;
		try {
			const response = await fetch('/api/order-submit', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					locale,
					customer: {
						name: value('name'),
						company: value('company'),
						email: value('email'),
						phone: value('phone'),
						city: value('city'),
						deliveryDate: state.deliveryDate,
						comment: value('comment'),
					},
					items: state.items.map(({ title, category, quantity, unit, estimated, note }) => ({
						title, category, quantity, unit, estimated, note,
					})),
					website: website.value,
					requestId,
				}),
				signal: AbortSignal.timeout(20000),
			});
			const body = await response.json();
			if (response.ok && body && (body.code === 'accepted' || body.code === 'accepted-no-confirmation')) {
				state = { items: [], deliveryDate: '', headcount: null };
				dateInput.value = '';
				save();
				submitForm.reset();
				render();
				listStatus.textContent = body.code === 'accepted' ? t.sent : t.sentNoConfirmation;
				listStatus.tabIndex = -1;
				listStatus.focus();
			} else {
				submitStatus.textContent = body?.code === 'date' ? t.dateInvalid : response.status === 400 ? t.invalid : t.sendError;
			}
		} catch {
			submitStatus.textContent = t.sendError;
		} finally {
			submitButton.disabled = false;
			fields.forEach((field) => { field.disabled = false; });
		}
	});

	render();
	void loadPhotos();
}

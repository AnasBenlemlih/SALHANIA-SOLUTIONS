import { z } from 'zod';

/**
 * Photo d'illustration d'un article, cherchée sur Pexels à partir de mots-clés.
 * Réponse mise en cache par le CDN de Vercel : une même recherche n'appelle Pexels qu'une fois par jour.
 */

const querySchema = z
	.string()
	.trim()
	.min(2)
	.max(60)
	.regex(/^[\p{L}\p{N} -]+$/u);

const pexelsSchema = z.object({
	photos: z.array(
		z.object({
			url: z.url(),
			photographer: z.string(),
			photographer_url: z.url(),
			alt: z.string().nullable().optional(),
			src: z.object({ small: z.url(), medium: z.url() }),
		}),
	),
});

const json = (status: number, body: Record<string, unknown>, cache: string) =>
	Response.json(body, { status, headers: { 'Cache-Control': cache } });
const noStore = 'no-store';
// Mise en cache côté CDN uniquement (s-maxage) ; le navigateur garde la réponse une heure.
const cached = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800';

export async function handlePhoto(request: Request, fetchImpl: typeof fetch, apiKey: string | undefined): Promise<Response> {
	if (request.method !== 'GET') return json(405, { code: 'method' }, noStore);
	const site = request.headers.get('sec-fetch-site');
	if (site && site !== 'same-origin') return json(403, { code: 'origin' }, noStore);
	const query = querySchema.safeParse(new URL(request.url).searchParams.get('q') ?? '');
	if (!query.success) return json(400, { code: 'invalid' }, noStore);
	if (!apiKey) return json(200, { code: 'none' }, cached);
	try {
		const url = new URL('https://api.pexels.com/v1/search');
		url.searchParams.set('query', query.data);
		url.searchParams.set('per_page', '1');
		url.searchParams.set('orientation', 'square');
		const result = await fetchImpl(url, { headers: { Authorization: apiKey }, signal: AbortSignal.timeout(5000) });
		if (!result.ok) {
			console.error('Pexels rejected the photo search:', result.status);
			return json(200, { code: 'none' }, 'public, max-age=300, s-maxage=600');
		}
		const parsed = pexelsSchema.safeParse(await result.json());
		const photo = parsed.success ? parsed.data.photos[0] : undefined;
		if (!photo || !photo.src.small.startsWith('https://images.pexels.com/')) return json(200, { code: 'none' }, cached);
		return json(
			200,
			{
				code: 'ok',
				src: photo.src.small,
				alt: photo.alt ?? '',
				photographer: photo.photographer,
				photographerUrl: photo.photographer_url,
				pageUrl: photo.url,
			},
			cached,
		);
	} catch {
		console.error('Photo search failed or timed out.');
		return json(200, { code: 'none' }, 'public, max-age=300, s-maxage=600');
	}
}

export default {
	fetch: (request: Request) => handlePhoto(request, fetch, process.env.PEXELS_API_KEY),
};

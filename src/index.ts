/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run `npm run deploy` to publish your worker
 *
 * Bind resources to your worker in `wrangler.jsonc`. After adding bindings, a type definition for the
 * `Env` object can be regenerated with `npm run cf-typegen`.
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */

export default {
	async fetch(request: Request, env: any) {
		if (request.method !== 'POST') {
			return new Response('POST only', { status: 405 });
		}

		let payload;

		try {
			payload = await request.json();
		} catch {
			return new Response('Invalid JSON', { status: 400 });
		}

		try {
			const { url, path, referer } = payload as { url: string; path: string; referer?: string };

			if (!url || !path) {
				return new Response('Missing fields', { status: 400 });
			}
			// Check if file already exists
			const existing = await env.MEDIA_BUCKET.head(path);

			if (existing) {
				return new Response(
					JSON.stringify({
						status: 'skipped',
						path,
					}),
				);
			}

			// Fetch image from source
			const imageResponse = await fetch(url, {
				headers: {
					Referer: referer || url,
					'User-Agent': 'Mozilla/5.0',
				},
			});

			if (!imageResponse.ok) {
				return new Response(
					JSON.stringify({
						error: 'download failed',
						status: imageResponse.status,
					}),
					{ status: 500 },
				);
			}

			// STREAM directly to R2 (no buffering)
			await env.MEDIA_BUCKET.put(path, imageResponse.body);

			return new Response(
				JSON.stringify({
					status: 'stored',
					path,
				}),
			);
		} catch (err) {
			return new Response(
				JSON.stringify({
					error: err instanceof Error ? err.message : String(err),
				}),
				{ status: 500 },
			);
		}
	},
};

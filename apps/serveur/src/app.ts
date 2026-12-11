import { relative, sep } from 'node:path';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';

export const PAGES_CLIENT = ['/tele', '/manette'] as const;

const CSP = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "img-src 'self' data:",
    "connect-src 'self'",
].join('; ');

const DOSSIER_EMPREINTES = `assets${sep}`;

export async function creerApp(options: {
    dossierWeb: string;
}): Promise<FastifyInstance> {
    const app = Fastify({ trustProxy: true });

    app.addHook('onRequest', async (requete, reponse) => {
        reponse.headers({
            'Content-Security-Policy': CSP,
            'Cross-Origin-Opener-Policy': 'same-origin',
            'Permissions-Policy': 'camera=(), geolocation=(), microphone=()',
            'Referrer-Policy': 'strict-origin-when-cross-origin',
            'X-Content-Type-Options': 'nosniff',
            'X-Frame-Options': 'DENY',
            'X-Robots-Tag': 'noindex, nofollow',
        });
        if (requete.protocol === 'https') {
            reponse.header(
                'Strict-Transport-Security',
                'max-age=31536000; includeSubDomains',
            );
        }
    });

    app.get('/up', async () => ({ etat: 'ok' }));

    await app.register(fastifyStatic, {
        root: options.dossierWeb,
        cacheControl: false,
        setHeaders: (reponse, chemin) => {
            reponse.header(
                'Cache-Control',
                relative(options.dossierWeb, chemin).startsWith(
                    DOSSIER_EMPREINTES,
                )
                    ? 'public, max-age=31536000, immutable'
                    : 'no-cache',
            );
        },
    });

    for (const page of PAGES_CLIENT) {
        app.get(page, async (_requete, reponse) =>
            reponse.sendFile('index.html'),
        );
    }

    return app;
}

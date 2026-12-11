import type { FastifyInstance } from 'fastify';
import { creerApp } from './app.ts';
import type { Config } from './config.ts';

export async function demarrer(config: Config): Promise<FastifyInstance> {
    const app = await creerApp({ dossierWeb: config.dossierWeb });
    await app.listen({ host: config.hote, port: config.port });
    return app;
}

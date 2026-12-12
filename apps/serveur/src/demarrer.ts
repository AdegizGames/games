import type { FastifyInstance } from 'fastify';
import { creerApp } from './app.ts';
import { creerArbitre } from './arbitre.ts';
import { migrer, ouvrirBd } from './bd.ts';
import type { Config } from './config.ts';

export async function demarrer(config: Config): Promise<FastifyInstance> {
    const bd = ouvrirBd(config.urlBd);
    try {
        await migrer(bd);
        const app = await creerApp({
            dossierWeb: config.dossierWeb,
            bd,
            arbitre: creerArbitre({ cleApi: config.cleArbitre }),
            cleCartes: config.cleCartes,
        });
        app.addHook('onClose', async () => {
            await bd.end();
        });
        await app.listen({ host: config.hote, port: config.port });
        return app;
    } catch (erreur) {
        await bd.end();
        throw erreur;
    }
}

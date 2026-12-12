import { fileURLToPath } from 'node:url';

export interface Config {
    hote: string;
    port: number;
    dossierWeb: string;
    urlBd: string;
    urlPublique: string;
    cleArbitre: string | undefined;
    cleCartes: string | undefined;
}

const DOSSIER_WEB_PAR_DEFAUT = fileURLToPath(
    new URL('../../web/dist', import.meta.url),
);

export function lireConfig(env: Record<string, string | undefined>): Config {
    const port = Number(env.PORT || 8080);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error(`PORT invalide : ${String(env.PORT)}`);
    }
    if (!env.DATABASE_URL) {
        throw new Error('DATABASE_URL manquant');
    }
    return {
        hote: env.HOTE ?? '0.0.0.0',
        port,
        dossierWeb: env.DOSSIER_WEB ?? DOSSIER_WEB_PAR_DEFAUT,
        urlBd: env.DATABASE_URL,
        urlPublique: env.URL_PUBLIQUE ?? `http://localhost:${String(port)}`,
        cleArbitre: env.ANTHROPIC_API_KEY || undefined,
        cleCartes: env.GOOGLE_MAPS_CLE || undefined,
    };
}

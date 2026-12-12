import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { type OptionsApp, TEMOIN, creerApp } from '../app.ts';
import type { Bd } from '../bd.ts';
import { type Role, creerInvitation } from '../comptes.ts';
import { ouvrirBdEssai } from './bd.ts';

export const MOT_DE_PASSE = 'un-mot-de-passe-long';

export interface AppEssai {
    app: FastifyInstance;
    bd: Bd;
    dossierWeb: string;
    avancer: (ms: number) => void;
    inscrire: (pseudo: string, role?: Role) => Promise<Record<string, string>>;
    jumeler: (
        cookies: Record<string, string>,
    ) => Promise<Record<string, string>>;
    fermer: () => Promise<void>;
}

export function creerDossierWeb(): string {
    const dossier = mkdtempSync(join(tmpdir(), 'games-web-'));
    writeFileSync(join(dossier, 'index.html'), '<h1>accueil</h1>');
    mkdirSync(join(dossier, 'assets'));
    writeFileSync(join(dossier, 'assets', 'app-abc123.js'), 'export {};');
    mkdirSync(join(dossier, '.well-known'));
    writeFileSync(join(dossier, '.well-known', 'assetlinks.json'), '[]');
    return dossier;
}

export async function ouvrirAppEssai(
    options: Pick<
        OptionsApp,
        | 'alea'
        | 'arbitre'
        | 'cleCartes'
        | 'delaiCoupAutomatiqueMs'
        | 'delaiFermetureSalleMs'
        | 'delaiPingMs'
    > = {},
): Promise<AppEssai> {
    const base = await ouvrirBdEssai();
    const dossierWeb = creerDossierWeb();
    let instant = 1_000_000;
    const app = await creerApp({
        dossierWeb,
        bd: base.bd,
        maintenant: () => instant,
        ...options,
    });
    return {
        app,
        bd: base.bd,
        dossierWeb,
        avancer: (ms) => {
            instant += ms;
        },
        inscrire: async (pseudo, role = 'joueur') => {
            const { jeton } = await creerInvitation(base.bd, role, null);
            const reponse = await app.inject({
                method: 'POST',
                url: '/api/inscription',
                payload: {
                    jeton,
                    pseudo,
                    courriel: `${pseudo}@exemple.test`,
                    motDePasse: MOT_DE_PASSE,
                },
            });
            if (reponse.statusCode !== 201) {
                throw new Error(`Inscription refusée : ${reponse.body}`);
            }
            return { [TEMOIN]: reponse.cookies[0]?.value ?? '' };
        },
        jumeler: async (cookies) => {
            const demande = await app.inject({
                method: 'POST',
                url: '/api/tele/jumelages',
                payload: {},
            });
            const { code, secret } = demande.json<{
                code: string;
                secret: string;
            }>();
            await app.inject({
                method: 'POST',
                url: '/api/tele/jumelages/approuver',
                payload: { code },
                cookies,
            });
            const etat = await app.inject({
                method: 'POST',
                url: '/api/tele/jumelages/etat',
                payload: { secret },
            });
            return { [TEMOIN]: etat.cookies[0]?.value ?? '' };
        },
        fermer: async () => {
            await app.close();
            await base.fermer();
            rmSync(dossierWeb, { recursive: true });
        },
    };
}

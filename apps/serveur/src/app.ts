import { relative, sep } from 'node:path';
import fastifyCookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import Fastify, {
    type FastifyInstance,
    type FastifyReply,
    type FastifyRequest,
} from 'fastify';
import { type Bd, transaction } from './bd.ts';
import {
    type Compte,
    DUREE_SESSION_JOURS,
    type Role,
    compteDeSession,
    consommerInvitation,
    creerCompte,
    creerInvitation,
    creerSession,
    identifiantsPris,
    lierInvitation,
    listerInvitations,
    purgerSessions,
    revoquerInvitation,
    roleInvitation,
    supprimerSession,
    trouverCompte,
} from './comptes.ts';
import { LimiteTentatives, cleLimite } from './limite.ts';
import {
    genererJeton,
    hacherMotDePasse,
    verifierMotDePasse,
} from './securite.ts';

declare module 'fastify' {
    interface FastifyRequest {
        compte: Compte | null;
    }
}

export interface OptionsApp {
    dossierWeb: string;
    bd: Bd;
    maintenant?: () => number;
}

export const PAGES_CLIENT = [
    '/tele',
    '/manette',
    '/connexion',
    '/inscription',
    '/admin',
] as const;

export const TEMOIN = 'session';
export const TENTATIVES_MAX = 5;
export const FENETRE_TENTATIVES_MS = 15 * 60 * 1000;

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
const METHODES_SURES = new Set(['GET', 'HEAD', 'OPTIONS']);

const texte = (min: number, max: number) =>
    ({ type: 'string', minLength: min, maxLength: max }) as const;

const CORPS_CONNEXION = {
    type: 'object',
    required: ['identifiant', 'motDePasse'],
    additionalProperties: false,
    properties: { identifiant: texte(1, 254), motDePasse: texte(1, 200) },
} as const;

const CORPS_JETON = {
    type: 'object',
    required: ['jeton'],
    additionalProperties: false,
    properties: { jeton: texte(1, 100) },
} as const;

const CORPS_INSCRIPTION = {
    type: 'object',
    required: ['jeton', 'pseudo', 'courriel', 'motDePasse'],
    additionalProperties: false,
    properties: {
        jeton: texte(1, 100),
        pseudo: { type: 'string', pattern: '^[\\p{L}\\p{N}_-]{3,20}$' },
        courriel: {
            type: 'string',
            maxLength: 254,
            pattern: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$',
        },
        motDePasse: texte(10, 200),
    },
} as const;

const CORPS_INVITATION = {
    type: 'object',
    additionalProperties: false,
    properties: { role: { type: 'string', enum: ['admin', 'joueur'] } },
} as const;

const PARAMETRE_ID = {
    type: 'object',
    required: ['id'],
    properties: { id: { type: 'string', format: 'uuid' } },
} as const;

class ErreurMetier extends Error {
    readonly code: number;

    constructor(code: number, message: string) {
        super(message);
        this.code = code;
    }
}

function memeOrigine(origine: string, hote: string): boolean {
    try {
        return new URL(origine).host === hote;
    } catch {
        return false;
    }
}

function profil(compte: Compte) {
    return {
        pseudo: compte.pseudo,
        courriel: compte.courriel,
        role: compte.role,
    };
}

async function exigerConnexion(requete: FastifyRequest, reponse: FastifyReply) {
    if (!requete.compte) {
        return reponse.code(401).send({ erreur: 'non_connecte' });
    }
}

async function exigerAdmin(requete: FastifyRequest, reponse: FastifyReply) {
    if (requete.compte?.role !== 'admin') {
        return reponse.code(403).send({ erreur: 'interdit' });
    }
}

export async function creerApp(options: OptionsApp): Promise<FastifyInstance> {
    const { bd } = options;
    const app = Fastify({ trustProxy: true });
    const limite = new LimiteTentatives(
        TENTATIVES_MAX,
        FENETRE_TENTATIVES_MS,
        options.maintenant ?? Date.now,
    );
    const leurre = await hacherMotDePasse(genererJeton());

    await app.register(fastifyCookie);
    app.decorateRequest('compte', null);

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
        const origine = requete.headers.origin;
        if (
            !METHODES_SURES.has(requete.method) &&
            origine !== undefined &&
            !memeOrigine(origine, requete.host)
        ) {
            return reponse.code(403).send({ erreur: 'origine' });
        }
    });

    app.get('/up', async (_requete, reponse) => {
        try {
            await bd.query('SELECT 1');
            return { etat: 'ok' };
        } catch {
            return reponse.code(503).send({ etat: 'bd_injoignable' });
        }
    });

    async function ouvrirSession(
        requete: FastifyRequest,
        reponse: FastifyReply,
        compte: Compte,
    ) {
        const jeton = await creerSession(bd, compte.id);
        reponse.setCookie(TEMOIN, jeton, {
            path: '/',
            httpOnly: true,
            sameSite: 'lax',
            secure: requete.protocol === 'https',
            maxAge: DUREE_SESSION_JOURS * 24 * 60 * 60,
        });
        return profil(compte);
    }

    await app.register(
        async (api) => {
            api.setErrorHandler((erreur, _requete, reponse) => {
                if (erreur instanceof ErreurMetier) {
                    return reponse
                        .code(erreur.code)
                        .send({ erreur: erreur.message });
                }
                throw erreur;
            });

            api.addHook('preHandler', async (requete, reponse) => {
                reponse.header('Cache-Control', 'no-store');
                const jeton = requete.cookies[TEMOIN];
                requete.compte =
                    jeton === undefined
                        ? null
                        : await compteDeSession(bd, jeton);
            });

            api.post<{ Body: { identifiant: string; motDePasse: string } }>(
                '/connexion',
                { schema: { body: CORPS_CONNEXION } },
                async (requete, reponse) => {
                    const cle = cleLimite(requete.ip);
                    if (limite.bloque(cle)) {
                        throw new ErreurMetier(429, 'trop_de_tentatives');
                    }
                    limite.echec(cle);
                    const compte = await trouverCompte(
                        bd,
                        requete.body.identifiant,
                    );
                    const bon = await verifierMotDePasse(
                        compte?.motDePasse ?? leurre,
                        requete.body.motDePasse,
                    );
                    if (!compte || !bon) {
                        throw new ErreurMetier(401, 'identifiants');
                    }
                    limite.annuler(cle);
                    await purgerSessions(bd);
                    return ouvrirSession(requete, reponse, compte);
                },
            );

            api.post('/deconnexion', async (requete, reponse) => {
                await supprimerSession(bd, requete.cookies[TEMOIN] ?? '');
                return reponse
                    .clearCookie(TEMOIN, { path: '/' })
                    .code(204)
                    .send();
            });

            api.get('/moi', { preHandler: exigerConnexion }, async (requete) =>
                profil(requete.compte as Compte),
            );

            api.post<{ Body: { jeton: string } }>(
                '/invitations/verifier',
                { schema: { body: CORPS_JETON } },
                async (requete) => {
                    const role = await roleInvitation(bd, requete.body.jeton);
                    if (!role) {
                        throw new ErreurMetier(404, 'invitation');
                    }
                    return { role };
                },
            );

            api.post<{
                Body: {
                    jeton: string;
                    pseudo: string;
                    courriel: string;
                    motDePasse: string;
                };
            }>(
                '/inscription',
                { schema: { body: CORPS_INSCRIPTION } },
                async (requete, reponse) => {
                    const { jeton, pseudo, courriel } = requete.body;
                    const compte = await transaction(bd, async (tx) => {
                        const invitation = await consommerInvitation(tx, jeton);
                        if (!invitation) {
                            throw new ErreurMetier(404, 'invitation');
                        }
                        const pris = await identifiantsPris(
                            tx,
                            pseudo,
                            courriel,
                        );
                        if (pris) {
                            throw new ErreurMetier(409, `${pris}_pris`);
                        }
                        const cree = await creerCompte(tx, {
                            pseudo,
                            courriel,
                            motDePasse: await hacherMotDePasse(
                                requete.body.motDePasse,
                            ),
                            role: invitation.role,
                        });
                        await lierInvitation(tx, invitation.id, cree.id);
                        return cree;
                    });
                    reponse.code(201);
                    return ouvrirSession(requete, reponse, compte);
                },
            );

            api.post<{ Body: { role?: Role } }>(
                '/invitations',
                {
                    preHandler: [exigerConnexion, exigerAdmin],
                    schema: { body: CORPS_INVITATION },
                },
                async (requete, reponse) => {
                    const invitation = await creerInvitation(
                        bd,
                        requete.body.role ?? 'joueur',
                        (requete.compte as Compte).id,
                    );
                    return reponse.code(201).send(invitation);
                },
            );

            api.get(
                '/invitations',
                { preHandler: [exigerConnexion, exigerAdmin] },
                async () => listerInvitations(bd),
            );

            api.delete<{ Params: { id: string } }>(
                '/invitations/:id',
                {
                    preHandler: [exigerConnexion, exigerAdmin],
                    schema: { params: PARAMETRE_ID },
                },
                async (requete, reponse) => {
                    const revoquee = await revoquerInvitation(
                        bd,
                        requete.params.id,
                    );
                    return reponse.code(revoquee ? 204 : 404).send();
                },
            );
        },
        { prefix: '/api' },
    );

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

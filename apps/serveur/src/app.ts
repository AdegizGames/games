import { relative, sep } from 'node:path';
import fastifyCookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import Fastify, {
    type FastifyInstance,
    type FastifyReply,
    type FastifyRequest,
} from 'fastify';
import { type Arbitre, SANS_ARBITRE } from './arbitre.ts';
import { abeceChoc } from './jeux/abece-choc.ts';
import { courtepointe } from './jeux/courtepointe.ts';
import { entreDeux } from './jeux/entre-deux.ts';
import { filRouge } from './jeux/fil-rouge.ts';
import { geoFlair, geoFlairRues } from './jeux/geo-flair.ts';
import { gribouillis } from './jeux/gribouillis.ts';
import { type Bd, type Requeteur, transaction } from './bd.ts';
import {
    type Appareil,
    type Compte,
    type CompteConnecte,
    DUREE_SESSION_JOURS,
    type Role,
    compteDeSession,
    compteParId,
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
    definirFavori,
    listerFavoris,
} from './comptes.ts';
import { ALEA_REEL, type Alea, type Jeu } from './jeux/jeu.ts';
import { motMystere } from './jeux/mot-mystere.ts';
import { nuancier } from './jeux/nuancier.ts';
import { nuitAuVillage } from './jeux/nuit-au-village.ts';
import { pokerDeCuisine } from './jeux/poker-de-cuisine.ts';
import { havre } from './jeux/havre.ts';
import { magnatsDuQuartier } from './jeux/magnats-du-quartier.ts';
import { paniqueAuChalet } from './jeux/panique-au-chalet.ts';
import { ptitBac } from './jeux/ptit-bac.ts';
import { ramiDesFous } from './jeux/rami-des-fous.ts';
import { secoueLettres } from './jeux/secoue-lettres.ts';
import { sansPitie } from './jeux/sans-pitie.ts';
import { songeCreux } from './jeux/songe-creux.ts';
import { serpentsEchelles } from './jeux/serpents-echelles.ts';
import { trouDeCul } from './jeux/trou-de-cul.ts';
import { tuilesEtLettres } from './jeux/tuiles-et-lettres.ts';
import {
    approuverJumelage,
    consommerJumelage,
    creerJumelage,
} from './jumelage.ts';
import { LimiteTentatives, cleLimite } from './limite.ts';
import {
    genererJeton,
    hacherMotDePasse,
    verifierMotDePasse,
} from './securite.ts';
import { brancherTempsReel } from './temps-reel.ts';

declare module 'fastify' {
    interface FastifyRequest {
        compte: CompteConnecte | null;
    }
}

export interface OptionsApp {
    dossierWeb: string;
    bd: Bd;
    maintenant?: () => number;
    delaiFermetureSalleMs?: number;
    delaiCoupAutomatiqueMs?: number;
    delaiPingMs?: number;
    alea?: Alea;
    arbitre?: Arbitre;
    cleCartes?: string | undefined;
}

export const JEUX: Jeu[] = [
    serpentsEchelles,
    trouDeCul,
    sansPitie,
    ramiDesFous,
    pokerDeCuisine,
    abeceChoc,
    motMystere,
    secoueLettres,
    ptitBac,
    tuilesEtLettres,
    gribouillis,
    filRouge,
    entreDeux,
    nuancier,
    nuitAuVillage,
    songeCreux,
    geoFlair,
    courtepointe,
    paniqueAuChalet,
    magnatsDuQuartier,
    havre,
];

export const PAGES_CLIENT = [
    '/tele',
    '/manette',
    '/connexion',
    '/inscription',
    '/admin',
    '/jumeler',
] as const;

export const TEMOIN = 'session';
export const TENTATIVES_MAX = 5;
export const FENETRE_TENTATIVES_MS = 15 * 60 * 1000;
export const JUMELAGES_MAX = 20;
export const DELAI_FERMETURE_SALLE_MS = 60 * 1000;
export const DELAI_COUP_AUTOMATIQUE_MS = 15 * 1000;
export const DELAI_PING_MS = 30 * 1000;

const CSP = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "img-src 'self' data:",
    "media-src 'self'",
    "connect-src 'self'",
].join('; ');

const GOOGLE = [
    'https://*.googleapis.com',
    'https://*.gstatic.com',
    'https://*.google.com',
    'https://*.googleusercontent.com',
    'https://*.ggpht.com',
].join(' ');

export const CSP_CARTES = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "script-src 'self' https://maps.googleapis.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    `img-src 'self' data: blob: ${GOOGLE}`,
    "media-src 'self'",
    `connect-src 'self' data: blob: ${GOOGLE}`,
    'worker-src blob:',
].join('; ');

const PAGES_AVEC_CARTES = new Set(['/tele', '/manette']);

export function jeuxOfferts(cleCartes: string | undefined): Jeu[] {
    return cleCartes === undefined
        ? JEUX
        : JEUX.map((jeu) => (jeu === geoFlair ? geoFlairRues : jeu));
}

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

const CORPS_SECRET = {
    type: 'object',
    required: ['secret'],
    additionalProperties: false,
    properties: { secret: texte(1, 100) },
} as const;

const CORPS_CODE = {
    type: 'object',
    required: ['code'],
    additionalProperties: false,
    properties: { code: texte(1, 20) },
} as const;

const PARAMETRE_ID = {
    type: 'object',
    required: ['id'],
    properties: { id: { type: 'string', format: 'uuid' } },
} as const;

const PARAMETRE_JEU = {
    type: 'object',
    required: ['jeu'],
    properties: { jeu: texte(1, 40) },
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

function profil(compte: Compte, appareil: Appareil) {
    return {
        pseudo: compte.pseudo,
        courriel: compte.courriel,
        role: compte.role,
        appareil,
    };
}

async function exigerConnexion(requete: FastifyRequest, reponse: FastifyReply) {
    if (!requete.compte) {
        return reponse.code(401).send({ erreur: 'non_connecte' });
    }
}

async function exigerPersonnel(requete: FastifyRequest, reponse: FastifyReply) {
    if (requete.compte?.appareil !== 'personnel') {
        return reponse.code(403).send({ erreur: 'interdit' });
    }
}

async function exigerAdmin(requete: FastifyRequest, reponse: FastifyReply) {
    if (requete.compte?.role !== 'admin') {
        return reponse.code(403).send({ erreur: 'interdit' });
    }
}

async function exigerOrigine(requete: FastifyRequest, reponse: FastifyReply) {
    if (!memeOrigine(requete.headers.origin ?? '', requete.host)) {
        return reponse.code(403).send({ erreur: 'origine' });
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
    const limiteJumelages = new LimiteTentatives(
        JUMELAGES_MAX,
        FENETRE_TENTATIVES_MS,
        options.maintenant ?? Date.now,
    );
    const leurre = await hacherMotDePasse(genererJeton());

    await app.register(fastifyCookie);
    await app.register(fastifyWebsocket, { options: { maxPayload: 2048 } });
    app.decorateRequest('compte', null);

    app.addHook('onRequest', async (requete, reponse) => {
        reponse.headers({
            'Content-Security-Policy':
                options.cleCartes !== undefined &&
                PAGES_AVEC_CARTES.has(requete.url.split('?')[0] as string)
                    ? CSP_CARTES
                    : CSP,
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
        appareil: Appareil,
        requeteur: Requeteur = bd,
    ) {
        const jeton = await creerSession(requeteur, compte.id, appareil);
        reponse.setCookie(TEMOIN, jeton, {
            path: '/',
            httpOnly: true,
            sameSite: 'lax',
            secure: requete.protocol === 'https',
            maxAge: DUREE_SESSION_JOURS * 24 * 60 * 60,
        });
        return profil(compte, appareil);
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
                    return ouvrirSession(requete, reponse, compte, 'personnel');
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
                profil(
                    requete.compte as CompteConnecte,
                    (requete.compte as CompteConnecte).appareil,
                ),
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
                    return ouvrirSession(requete, reponse, compte, 'personnel');
                },
            );

            api.post<{ Body: { role?: Role } }>(
                '/invitations',
                {
                    preHandler: [exigerConnexion, exigerPersonnel, exigerAdmin],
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
                { preHandler: [exigerConnexion, exigerPersonnel, exigerAdmin] },
                async () => listerInvitations(bd),
            );

            api.delete<{ Params: { id: string } }>(
                '/invitations/:id',
                {
                    preHandler: [exigerConnexion, exigerPersonnel, exigerAdmin],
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

            api.get('/cartes', { preHandler: exigerConnexion }, async () => ({
                cle: options.cleCartes ?? null,
            }));

            api.get(
                '/favoris',
                { preHandler: exigerConnexion },
                async (requete) =>
                    listerFavoris(bd, (requete.compte as Compte).id),
            );

            for (const [methode, favori] of [
                ['PUT', true],
                ['DELETE', false],
            ] as const) {
                api.route<{ Params: { jeu: string } }>({
                    method: methode,
                    url: '/favoris/:jeu',
                    preHandler: exigerConnexion,
                    schema: { params: PARAMETRE_JEU },
                    handler: async (requete, reponse) => {
                        const { jeu } = requete.params;
                        if (!JEUX.some((offert) => offert.id === jeu)) {
                            return reponse.code(404).send({ erreur: 'jeu' });
                        }
                        await definirFavori(
                            bd,
                            (requete.compte as Compte).id,
                            jeu,
                            favori,
                        );
                        return reponse.code(204).send();
                    },
                });
            }

            api.post('/tele/jumelages', async (requete, reponse) => {
                const cle = cleLimite(requete.ip);
                if (limiteJumelages.bloque(cle)) {
                    throw new ErreurMetier(429, 'trop_de_tentatives');
                }
                limiteJumelages.echec(cle);
                return reponse.code(201).send(await creerJumelage(bd));
            });

            api.post<{ Body: { secret: string } }>(
                '/tele/jumelages/etat',
                { schema: { body: CORPS_SECRET } },
                async (requete, reponse) => {
                    return transaction(bd, async (tx) => {
                        const issue = await consommerJumelage(
                            tx,
                            requete.body.secret,
                        );
                        if (issue.etat !== 'approuve') {
                            return issue;
                        }
                        return {
                            etat: issue.etat,
                            profil: await ouvrirSession(
                                requete,
                                reponse,
                                await compteParId(tx, issue.compteId),
                                'tele',
                                tx,
                            ),
                        };
                    });
                },
            );

            api.post<{ Body: { code: string } }>(
                '/tele/jumelages/approuver',
                {
                    preHandler: [exigerConnexion, exigerPersonnel],
                    schema: { body: CORPS_CODE },
                },
                async (requete, reponse) => {
                    const { id } = requete.compte as CompteConnecte;
                    const cle = `jumelage:${id}`;
                    if (limite.bloque(cle)) {
                        throw new ErreurMetier(429, 'trop_de_tentatives');
                    }
                    if (!(await approuverJumelage(bd, requete.body.code, id))) {
                        limite.echec(cle);
                        throw new ErreurMetier(404, 'code_inconnu');
                    }
                    return reponse.code(204).send();
                },
            );

            brancherTempsReel(api, {
                gardes: [exigerConnexion, exigerOrigine],
                maintenant: options.maintenant ?? Date.now,
                jeux: jeuxOfferts(options.cleCartes),
                arbitre: options.arbitre ?? SANS_ARBITRE,
                alea: options.alea ?? ALEA_REEL,
                delaiCoupAutomatiqueMs:
                    options.delaiCoupAutomatiqueMs ?? DELAI_COUP_AUTOMATIQUE_MS,
                delaiPingMs: options.delaiPingMs ?? DELAI_PING_MS,
                delaiFermetureSalleMs:
                    options.delaiFermetureSalleMs ?? DELAI_FERMETURE_SALLE_MS,
            });
        },
        { prefix: '/api' },
    );

    await app.register(fastifyStatic, {
        root: options.dossierWeb,
        cacheControl: false,
        dotfiles: 'allow',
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

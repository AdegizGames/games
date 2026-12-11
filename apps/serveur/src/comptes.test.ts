import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FENETRE_TENTATIVES_MS, TEMOIN, TENTATIVES_MAX } from './app.ts';
import { creerInvitation } from './comptes.ts';
import { type AppEssai, MOT_DE_PASSE, ouvrirAppEssai } from './essais/app.ts';

let essai: AppEssai;

beforeAll(async () => {
    essai = await ouvrirAppEssai();
});

afterAll(async () => {
    await essai.fermer();
});

const poster = (
    url: string,
    payload: object,
    options: { cookies?: Record<string, string>; https?: boolean } = {},
) =>
    essai.app.inject({
        method: 'POST',
        url,
        payload,
        cookies: options.cookies ?? {},
        headers: options.https ? { 'x-forwarded-proto': 'https' } : {},
    });

const inscription = (jeton: string, pseudo: string, surcharge: object = {}) =>
    poster('/api/inscription', {
        jeton,
        pseudo,
        courriel: `${pseudo}@exemple.test`,
        motDePasse: MOT_DE_PASSE,
        ...surcharge,
    });

const connexion = (identifiant: string, motDePasse: string = MOT_DE_PASSE) =>
    poster('/api/connexion', { identifiant, motDePasse });

describe('inscription', () => {
    it('crée le compte, consomme le lien et ouvre une session', async () => {
        const { jeton } = await creerInvitation(essai.bd, 'joueur', null);

        const verification = await poster('/api/invitations/verifier', {
            jeton,
        });
        expect(verification.json()).toEqual({ role: 'joueur' });

        const reponse = await inscription(jeton, 'Camille');
        expect(reponse.statusCode).toBe(201);
        expect(reponse.json()).toEqual({
            pseudo: 'Camille',
            courriel: 'Camille@exemple.test',
            role: 'joueur',
            appareil: 'personnel',
        });
        expect(reponse.headers['cache-control']).toBe('no-store');
        const temoin = reponse.cookies[0];
        expect(temoin).toMatchObject({
            name: TEMOIN,
            httpOnly: true,
            sameSite: 'Lax',
            path: '/',
        });
        expect(temoin?.secure).toBeUndefined();

        const apres = await poster('/api/invitations/verifier', { jeton });
        expect(apres.statusCode).toBe(404);
        const rejeu = await inscription(jeton, 'Autre');
        expect(rejeu.statusCode).toBe(404);
        expect(rejeu.json()).toEqual({ erreur: 'invitation' });
    });

    it('marque le témoin Secure en HTTPS', async () => {
        const { jeton } = await creerInvitation(essai.bd, 'joueur', null);
        const reponse = await poster(
            '/api/inscription',
            {
                jeton,
                pseudo: 'Securise',
                courriel: 'securise@exemple.test',
                motDePasse: MOT_DE_PASSE,
            },
            { https: true },
        );
        expect(reponse.cookies[0]?.secure).toBe(true);
    });

    it('ne stocke ni le mot de passe ni les jetons en clair', async () => {
        const { jeton } = await creerInvitation(essai.bd, 'joueur', null);
        const reponse = await inscription(jeton, 'Hache');
        const compte = await essai.bd.query<{ mot_de_passe: string }>(
            "SELECT mot_de_passe FROM comptes WHERE pseudo = 'Hache'",
        );
        expect(compte.rows[0]?.mot_de_passe).toMatch(/^\$argon2id\$/);
        const clair = await essai.bd.query(
            'SELECT 1 FROM sessions WHERE jeton_hache = $1 UNION SELECT 1 FROM invitations WHERE jeton_hache = $2',
            [reponse.cookies[0]?.value, jeton],
        );
        expect(clair.rowCount).toBe(0);
    });

    it('refuse un lien inconnu ou expiré', async () => {
        const inconnu = await inscription('jeton-inconnu', 'Inconnu');
        expect(inconnu.statusCode).toBe(404);

        const { id, jeton } = await creerInvitation(essai.bd, 'joueur', null);
        await essai.bd.query(
            "UPDATE invitations SET expire_le = now() - interval '1 minute' WHERE id = $1",
            [id],
        );
        const expire = await inscription(jeton, 'Expire');
        expect(expire.statusCode).toBe(404);
    });

    it('refuse un pseudo ou un courriel déjà pris sans consommer le lien', async () => {
        await essai.inscrire('Doublon');
        const { jeton } = await creerInvitation(essai.bd, 'joueur', null);

        const pseudoPris = await inscription(jeton, 'doublon', {
            courriel: 'autre@exemple.test',
        });
        expect(pseudoPris.statusCode).toBe(409);
        expect(pseudoPris.json()).toEqual({ erreur: 'pseudo_pris' });

        const courrielPris = await inscription(jeton, 'Nouveau', {
            courriel: 'DOUBLON@exemple.test',
        });
        expect(courrielPris.statusCode).toBe(409);
        expect(courrielPris.json()).toEqual({ erreur: 'courriel_pris' });

        const reussite = await inscription(jeton, 'Nouveau');
        expect(reussite.statusCode).toBe(201);
    });

    it('ignore un rôle glissé dans le formulaire', async () => {
        const { jeton } = await creerInvitation(essai.bd, 'joueur', null);
        const reponse = await inscription(jeton, 'Ruse', { role: 'admin' });
        expect(reponse.statusCode).toBe(201);
        expect(reponse.json()).toMatchObject({ role: 'joueur' });
    });

    it.each([
        ['un pseudo trop court', { pseudo: 'ab' }],
        ['un pseudo avec un arobas', { pseudo: 'a@b.c' }],
        ['un courriel invalide', { courriel: 'pas-un-courriel' }],
        ['un mot de passe trop court', { motDePasse: 'court' }],
    ])('refuse %s', async (_cas, surcharge) => {
        const { jeton } = await creerInvitation(essai.bd, 'joueur', null);
        const reponse = await inscription(jeton, 'Valide', surcharge);
        expect(reponse.statusCode).toBe(400);
        const verification = await poster('/api/invitations/verifier', {
            jeton,
        });
        expect(verification.statusCode).toBe(200);
    });
});

describe('connexion', () => {
    beforeAll(async () => {
        await essai.inscrire('Ines');
    });

    it.each(['Ines', 'ines', 'INES@exemple.test'])(
        'accepte %s comme identifiant',
        async (identifiant) => {
            const reponse = await connexion(identifiant);
            expect(reponse.statusCode).toBe(200);
            expect(reponse.json()).toMatchObject({ pseudo: 'Ines' });
            expect(reponse.cookies[0]?.name).toBe(TEMOIN);
        },
    );

    it('répond de la même façon pour un mauvais mot de passe et un compte inconnu', async () => {
        const mauvais = await connexion('Ines', 'mauvais-mot-de-passe');
        const inconnu = await connexion('Personne');
        expect(mauvais.statusCode).toBe(401);
        expect(inconnu.statusCode).toBe(401);
        expect(mauvais.json()).toEqual(inconnu.json());
        essai.avancer(FENETRE_TENTATIVES_MS + 1);
    });

    it('supprime les sessions expirées à la connexion', async () => {
        await essai.bd.query(
            "INSERT INTO sessions (jeton_hache, compte_id, expire_le) SELECT 'perimee', id, now() - interval '1 day' FROM comptes WHERE pseudo = 'Ines'",
        );
        await connexion('Ines');
        const { rowCount } = await essai.bd.query(
            "SELECT 1 FROM sessions WHERE jeton_hache = 'perimee'",
        );
        expect(rowCount).toBe(0);
    });

    it('bloque après trop de tentatives, puis débloque', async () => {
        for (let essaiNumero = 0; essaiNumero < TENTATIVES_MAX; essaiNumero++) {
            expect((await connexion('Ines', 'mauvais')).statusCode).toBe(401);
        }
        const bloquee = await connexion('Ines');
        expect(bloquee.statusCode).toBe(429);
        expect(bloquee.json()).toEqual({ erreur: 'trop_de_tentatives' });

        essai.avancer(FENETRE_TENTATIVES_MS + 1);
        expect((await connexion('Ines')).statusCode).toBe(200);
    });

    it('tient la limite face à une rafale de requêtes simultanées', async () => {
        const reponses = await Promise.all(
            Array.from({ length: TENTATIVES_MAX * 2 }, () =>
                connexion('Ines', 'mauvais'),
            ),
        );
        const codes = reponses.map((reponse) => reponse.statusCode);
        expect(codes.filter((code) => code === 401)).toHaveLength(
            TENTATIVES_MAX,
        );
        expect(codes.filter((code) => code === 429)).toHaveLength(
            TENTATIVES_MAX,
        );
        essai.avancer(FENETRE_TENTATIVES_MS + 1);
    });

    it('ne compte pas les réussites, mais ne les laisse pas effacer les échecs', async () => {
        for (let n = 0; n < TENTATIVES_MAX * 2; n++) {
            expect((await connexion('Ines')).statusCode).toBe(200);
        }
        for (let n = 0; n < TENTATIVES_MAX - 1; n++) {
            await connexion('Ines', 'mauvais');
        }
        expect((await connexion('Ines')).statusCode).toBe(200);
        expect((await connexion('Ines', 'mauvais')).statusCode).toBe(401);
        expect((await connexion('Ines')).statusCode).toBe(429);
        essai.avancer(FENETRE_TENTATIVES_MS + 1);
    });

    it('compte ensemble les adresses IPv6 d’un même préfixe /64', async () => {
        const essayer = (suffixe: number) =>
            essai.app.inject({
                method: 'POST',
                url: '/api/connexion',
                payload: { identifiant: 'Ines', motDePasse: 'mauvais' },
                remoteAddress: `2001:db8:1:2::${String(suffixe)}`,
            });
        for (let n = 1; n <= TENTATIVES_MAX; n++) {
            expect((await essayer(n)).statusCode).toBe(401);
        }
        expect((await essayer(99)).statusCode).toBe(429);
        expect((await connexion('Ines')).statusCode).toBe(200);
        essai.avancer(FENETRE_TENTATIVES_MS + 1);
    });

    it('refuse un corps incomplet', async () => {
        const reponse = await poster('/api/connexion', { identifiant: 'Ines' });
        expect(reponse.statusCode).toBe(400);
    });
});

describe('session', () => {
    it('donne le profil au compte connecté seulement', async () => {
        const cookies = await essai.inscrire('Leo');
        const connecte = await essai.app.inject({ url: '/api/moi', cookies });
        expect(connecte.json()).toEqual({
            pseudo: 'Leo',
            courriel: 'Leo@exemple.test',
            role: 'joueur',
            appareil: 'personnel',
        });

        const anonyme = await essai.app.inject({ url: '/api/moi' });
        expect(anonyme.statusCode).toBe(401);
        expect(anonyme.json()).toEqual({ erreur: 'non_connecte' });

        const faux = await essai.app.inject({
            url: '/api/moi',
            cookies: { [TEMOIN]: 'jeton-invente' },
        });
        expect(faux.statusCode).toBe(401);
    });

    it('refuse une session expirée', async () => {
        const cookies = await essai.inscrire('Perime');
        await essai.bd.query(
            "UPDATE sessions SET expire_le = now() - interval '1 minute' WHERE compte_id = (SELECT id FROM comptes WHERE pseudo = 'Perime')",
        );
        const reponse = await essai.app.inject({ url: '/api/moi', cookies });
        expect(reponse.statusCode).toBe(401);
    });

    it('ferme la session à la déconnexion', async () => {
        const cookies = await essai.inscrire('Sam');
        const reponse = await poster('/api/deconnexion', {}, { cookies });
        expect(reponse.statusCode).toBe(204);
        expect(reponse.cookies[0]).toMatchObject({ name: TEMOIN, value: '' });

        const apres = await essai.app.inject({ url: '/api/moi', cookies });
        expect(apres.statusCode).toBe(401);
    });
});

describe('invitations', () => {
    let admin: Record<string, string>;
    let joueur: Record<string, string>;

    beforeAll(async () => {
        admin = await essai.inscrire('Ariane', 'admin');
        joueur = await essai.inscrire('Maude');
    });

    it('réserve la gestion aux administratrices', async () => {
        const anonyme = await poster('/api/invitations', {});
        expect(anonyme.statusCode).toBe(401);

        const refuse = await poster(
            '/api/invitations',
            {},
            { cookies: joueur },
        );
        expect(refuse.statusCode).toBe(403);
        expect(refuse.json()).toEqual({ erreur: 'interdit' });

        const liste = await essai.app.inject({
            url: '/api/invitations',
            cookies: joueur,
        });
        expect(liste.statusCode).toBe(403);
    });

    it('crée un lien joueur par défaut, ou administrateur sur demande', async () => {
        const parDefaut = await poster(
            '/api/invitations',
            {},
            { cookies: admin },
        );
        expect(parDefaut.statusCode).toBe(201);
        expect(parDefaut.json()).toMatchObject({ role: 'joueur' });
        expect(parDefaut.json().jeton).toMatch(/^[\w-]{43}$/);

        const pourAdmin = await poster(
            '/api/invitations',
            { role: 'admin' },
            { cookies: admin },
        );
        expect(pourAdmin.json()).toMatchObject({ role: 'admin' });

        const invalide = await poster(
            '/api/invitations',
            { role: 'roi' },
            { cookies: admin },
        );
        expect(invalide.statusCode).toBe(400);
    });

    it('liste les liens avec le pseudo de qui les a utilisés', async () => {
        const cree = await poster('/api/invitations', {}, { cookies: admin });
        await inscription(cree.json().jeton, 'Invitee');

        const liste = await essai.app.inject({
            url: '/api/invitations',
            cookies: admin,
        });
        expect(liste.statusCode).toBe(200);
        const lignes = liste.json() as {
            id: string;
            utiliseePar: string | null;
            jeton?: string;
        }[];
        const utilisee = lignes.find((ligne) => ligne.id === cree.json().id);
        expect(utilisee?.utiliseePar).toBe('Invitee');
        expect(lignes.every((ligne) => ligne.jeton === undefined)).toBe(true);
    });

    it('révoque un lien inutilisé seulement', async () => {
        const supprimer = (id: string) =>
            essai.app.inject({
                method: 'DELETE',
                url: `/api/invitations/${id}`,
                cookies: admin,
            });

        const libre = await poster('/api/invitations', {}, { cookies: admin });
        expect((await supprimer(libre.json().id)).statusCode).toBe(204);
        expect((await supprimer(libre.json().id)).statusCode).toBe(404);
        const verification = await poster('/api/invitations/verifier', {
            jeton: libre.json().jeton,
        });
        expect(verification.statusCode).toBe(404);

        const prise = await poster('/api/invitations', {}, { cookies: admin });
        await inscription(prise.json().jeton, 'Prise');
        expect((await supprimer(prise.json().id)).statusCode).toBe(404);

        expect((await supprimer('pas-un-uuid')).statusCode).toBe(400);
    });
});

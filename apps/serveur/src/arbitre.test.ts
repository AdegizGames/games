import { describe, expect, it } from 'vitest';
import {
    CONSIGNES,
    CONSIGNES_SEVERES,
    MODELE_ARBITRE,
    type Question,
    SANS_ARBITRE,
    TAILLE_LOT,
    creerArbitre,
} from './arbitre.ts';

const QUESTIONS: Question[] = [
    { id: 'a', categorie: 'Fruits', lettre: 'P', reponse: 'Pomme' },
    { id: 'b', categorie: 'Fruits', lettre: 'P', reponse: 'Pneu' },
];

interface Appel {
    url: string;
    corps: Record<string, unknown>;
    cle: string | null;
}

function fausseApi(repondre: () => Response) {
    const appels: Appel[] = [];
    const faux: typeof fetch = async (entree, init) => {
        const requete = new Request(entree, init);
        appels.push({
            url: requete.url,
            corps: (await requete.json()) as Record<string, unknown>,
            cle: requete.headers.get('authorization'),
        });
        return repondre();
    };
    return { appels, faux };
}

function message(texte: string): Response {
    return Response.json({
        id: 'msg_essai',
        type: 'message',
        role: 'assistant',
        model: MODELE_ARBITRE,
        content: [{ type: 'text', text: texte }],
        stop_reason: 'end_turn',
        stop_sequence: null,
        usage: { input_tokens: 10, output_tokens: 10 },
    });
}

describe('arbitre', () => {
    it('ne juge rien sans clé', async () => {
        expect(creerArbitre({})).toBe(SANS_ARBITRE);
        expect(creerArbitre({ cleApi: '' })).toBe(SANS_ARBITRE);
        expect(await SANS_ARBITRE(QUESTIONS)).toBeNull();
        expect(creerArbitre({ cleApi: 'cle-d-essai' })).not.toBe(SANS_ARBITRE);
    });

    it('demande un verdict par réponse au modèle choisi', async () => {
        const { appels, faux } = fausseApi(() =>
            message(
                JSON.stringify({
                    verdicts: [
                        { id: 'b', valide: false },
                        { id: 'a', valide: true },
                        { id: 'inconnu', valide: true },
                    ],
                }),
            ),
        );
        const arbitre = creerArbitre({ cleApi: 'cle-d-essai', fetch: faux });
        expect(await arbitre(QUESTIONS)).toEqual({ a: true, b: false });
        expect(appels).toHaveLength(1);
        expect(appels[0]?.url).toMatch(/\/v1\/messages/);
        expect(appels[0]?.cle).toBe('Bearer cle-d-essai');
        expect(appels[0]?.corps).toMatchObject({
            model: 'claude-sonnet-5-5',
            output_config: { effort: 'low' },
            messages: [{ role: 'user', content: JSON.stringify(QUESTIONS) }],
        });
    });

    it('durcit ses consignes quand le jeu le demande', async () => {
        const { appels, faux } = fausseApi(() =>
            message(JSON.stringify({ verdicts: [{ id: 'a', valide: true }] })),
        );
        const arbitre = creerArbitre({ cleApi: 'cle-d-essai', fetch: faux });
        await arbitre(QUESTIONS.slice(0, 1));
        await arbitre(QUESTIONS.slice(0, 1), true);
        expect(appels[0]?.corps.system).toBe(CONSIGNES);
        expect(appels[1]?.corps.system).toBe(CONSIGNES_SEVERES);
        expect(CONSIGNES_SEVERES).toContain('dans le doute, refuse');
    });

    it('accepte un autre modèle', async () => {
        const { appels, faux } = fausseApi(() =>
            message(JSON.stringify({ verdicts: [{ id: 'a', valide: true }] })),
        );
        const arbitre = creerArbitre({
            cleApi: 'cle-d-essai',
            modele: 'claude-haiku-5-5',
            fetch: faux,
        });
        expect(await arbitre(QUESTIONS.slice(0, 1))).toEqual({ a: true });
        expect(appels[0]?.corps.model).toBe('claude-haiku-5-5');
        expect(await arbitre([])).toEqual({});
        expect(appels).toHaveLength(1);
    });

    it('juge les longues listes par lots, et renonce si un lot échoue', async () => {
        const questions = Array.from({ length: TAILLE_LOT + 3 }, (_, rang) => ({
            id: `q${String(rang)}`,
            categorie: 'Fruits',
            lettre: 'P',
            reponse: `Pomme ${String(rang)}`,
        }));
        const { appels, faux } = fausseApi(() =>
            message(
                JSON.stringify({
                    verdicts: questions.map(({ id }) => ({ id, valide: true })),
                }),
            ),
        );
        const verdicts = await creerArbitre({ cleApi: 'cle', fetch: faux })(
            questions,
        );
        expect(appels).toHaveLength(2);
        expect(Object.keys(verdicts ?? {})).toHaveLength(TAILLE_LOT + 3);

        let numero = 0;
        const boiteux = fausseApi(() => {
            numero += 1;
            return message(
                numero === 1
                    ? JSON.stringify({
                          verdicts: questions.map(({ id }) => ({
                              id,
                              valide: true,
                          })),
                      })
                    : 'illisible',
            );
        });
        expect(
            await creerArbitre({ cleApi: 'cle', fetch: boiteux.faux })(
                questions,
            ),
        ).toBeNull();
    });

    it('renonce si un verdict manque ou si la réponse est illisible', async () => {
        const incomplet = fausseApi(() =>
            message(JSON.stringify({ verdicts: [{ id: 'a', valide: true }] })),
        );
        expect(
            await creerArbitre({ cleApi: 'cle', fetch: incomplet.faux })(
                QUESTIONS,
            ),
        ).toBeNull();
        const illisible = fausseApi(() => message('pas du JSON'));
        expect(
            await creerArbitre({ cleApi: 'cle', fetch: illisible.faux })(
                QUESTIONS,
            ),
        ).toBeNull();
    });

    it("renonce si l'API refuse ou ne répond pas à temps", async () => {
        const refus = fausseApi(() =>
            Response.json(
                {
                    type: 'error',
                    error: { type: 'authentication_error', message: 'non' },
                },
                { status: 401 },
            ),
        );
        expect(
            await creerArbitre({ cleApi: 'cle', fetch: refus.faux })(QUESTIONS),
        ).toBeNull();
        expect(refus.appels).toHaveLength(1);

        const lente: typeof fetch = (_entree, init) =>
            new Promise((_resoudre, rejeter) => {
                init?.signal?.addEventListener('abort', () => {
                    rejeter(new Error('interrompu'));
                });
            });
        expect(
            await creerArbitre({ cleApi: 'cle', fetch: lente, delaiMs: 30 })(
                QUESTIONS,
            ),
        ).toBeNull();
    });
});

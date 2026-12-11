import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    type Issue,
    JOUEURS_MAX,
    type Salle,
    Salles,
    codeAleatoire,
    idAleatoire,
    planifierAvecMinuterie,
    vueSalle,
} from './salles.ts';

interface Minuterie {
    action: () => void;
    delaiMs: number;
    annulee: boolean;
}

function creerSalles(codes: string[] = ['BBBB', 'CCCC', 'DDDD']) {
    const minuteries: Minuterie[] = [];
    const fermees: Salle[] = [];
    let prochainId = 0;
    const salles = new Salles({
        genererCode: () => codes.shift() ?? 'ZZZZ',
        genererId: () => `j${String(++prochainId)}`,
        delaiFermetureMs: 5000,
        planifier: (action, delaiMs) => {
            const minuterie = { action, delaiMs, annulee: false };
            minuteries.push(minuterie);
            return () => {
                minuterie.annulee = true;
            };
        },
        surFermeture: (salle) => fermees.push(salle),
    });
    return { salles, minuteries, fermees };
}

function reussite(issue: Issue) {
    if ('erreur' in issue) {
        throw new Error(`Refus inattendu : ${issue.erreur}`);
    }
    return issue;
}

function erreurDe(issue: Issue) {
    return 'erreur' in issue ? issue.erreur : null;
}

afterEach(() => {
    vi.useRealTimers();
});

describe('aides', () => {
    it('génère des codes de quatre consonnes', () => {
        for (let essai = 0; essai < 50; essai++) {
            expect(codeAleatoire()).toMatch(/^[BCDFGHJKLMNPQRSTVWXZ]{4}$/);
        }
    });

    it('génère des identifiants de joueur distincts', () => {
        expect(idAleatoire()).toMatch(/^[\w-]{12}$/);
        expect(idAleatoire()).not.toBe(idAleatoire());
    });

    it('planifie une action annulable', () => {
        vi.useFakeTimers();
        const action = vi.fn();
        planifierAvecMinuterie(action, 100);
        const annuler = planifierAvecMinuterie(action, 100);
        annuler();
        vi.advanceTimersByTime(100);
        expect(action).toHaveBeenCalledTimes(1);
    });
});

describe('créer', () => {
    it('ouvre une salle au salon, sans joueur', () => {
        const { salles } = creerSalles();
        const { salle } = reussite(salles.creer('tele'));
        expect(vueSalle(salle)).toEqual({
            code: 'BBBB',
            phase: 'salon',
            ecranConnecte: true,
            joueurs: [],
        });
        expect(salles.position('tele')).toEqual({ salle, role: 'ecran' });
        expect(salles.position('inconnu')).toBeNull();
    });

    it('tire un autre code quand le premier est pris', () => {
        const { salles } = creerSalles(['BBBB', 'BBBB', 'CCCC']);
        salles.creer('tele1');
        expect(reussite(salles.creer('tele2')).salle.code).toBe('CCCC');
    });

    it('refuse un compte déjà dans une salle', () => {
        const { salles } = creerSalles();
        salles.creer('tele');
        salles.rejoindre('ines', 'BBBB', 'Ines');
        expect(erreurDe(salles.creer('tele'))).toBe('deja_en_salle');
        expect(erreurDe(salles.creer('ines'))).toBe('deja_en_salle');
    });
});

describe('rejoindre', () => {
    it('ajoute le joueur avec son pseudo de partie, le premier devient hôte', () => {
        const { salles } = creerSalles();
        salles.creer('tele');
        reussite(salles.rejoindre('ines', ' bbbb ', 'Inès-la-terrible'));
        const { salle } = reussite(salles.rejoindre('leo', 'BBBB', 'Leo'));
        expect(vueSalle(salle).joueurs).toEqual([
            {
                id: 'j1',
                pseudo: 'Inès-la-terrible',
                connecte: true,
                hote: true,
            },
            { id: 'j2', pseudo: 'Leo', connecte: true, hote: false },
        ]);
        expect(salles.position('leo')?.role).toBe('joueur');
    });

    it('refuse une salle inconnue, un pseudo invalide ou déjà pris', () => {
        const { salles } = creerSalles();
        salles.creer('tele');
        salles.rejoindre('ines', 'BBBB', 'Ines');
        expect(erreurDe(salles.rejoindre('leo', 'XXXX', 'Leo'))).toBe(
            'salle_introuvable',
        );
        expect(erreurDe(salles.rejoindre('leo', 'BBBB', 'ab'))).toBe(
            'pseudo_invalide',
        );
        expect(erreurDe(salles.rejoindre('leo', 'BBBB', 'a b c'))).toBe(
            'pseudo_invalide',
        );
        expect(erreurDe(salles.rejoindre('leo', 'BBBB', 'INES'))).toBe(
            'pseudo_pris',
        );
        expect(salles.position('leo')).toBeNull();
    });

    it('refuse un joueur de trop', () => {
        const { salles } = creerSalles();
        salles.creer('tele');
        for (let n = 0; n < JOUEURS_MAX; n++) {
            reussite(
                salles.rejoindre(`c${String(n)}`, 'BBBB', `Joueur${String(n)}`),
            );
        }
        expect(erreurDe(salles.rejoindre('trop', 'BBBB', 'Trop'))).toBe(
            'salle_pleine',
        );
    });

    it('reprend sa place et change de pseudo en rejoignant la même salle', () => {
        const { salles } = creerSalles();
        salles.creer('tele');
        salles.rejoindre('ines', 'BBBB', 'Ines');
        salles.deconnecter('ines');
        const { salle } = reussite(salles.rejoindre('ines', 'BBBB', 'Nini'));
        expect(vueSalle(salle).joueurs).toEqual([
            { id: 'j1', pseudo: 'Nini', connecte: true, hote: true },
        ]);
    });

    it('refuse un écran comme joueur, dans sa salle ou dans une autre', () => {
        const { salles } = creerSalles();
        salles.creer('tele1');
        salles.creer('tele2');
        expect(erreurDe(salles.rejoindre('tele1', 'BBBB', 'Tele'))).toBe(
            'deja_en_salle',
        );
        expect(erreurDe(salles.rejoindre('tele1', 'CCCC', 'Tele'))).toBe(
            'deja_en_salle',
        );
    });

    it("fait quitter l'ancienne salle en changeant de salle", () => {
        const { salles } = creerSalles();
        const premiere = reussite(salles.creer('tele1')).salle;
        salles.creer('tele2');
        salles.rejoindre('ines', 'BBBB', 'Ines');
        const issue = reussite(salles.rejoindre('ines', 'CCCC', 'Ines'));
        expect(issue.quittee).toBe(premiere);
        expect(premiere.joueurs).toEqual([]);
        expect(salles.position('ines')?.salle.code).toBe('CCCC');
        expect(
            reussite(salles.rejoindre('leo', 'CCCC', 'Leo')).quittee,
        ).toBeNull();
    });
});

describe('renommer', () => {
    it('change le pseudo de partie du joueur', () => {
        const { salles } = creerSalles();
        salles.creer('tele');
        salles.rejoindre('ines', 'BBBB', 'Ines');
        salles.rejoindre('leo', 'BBBB', 'Leo');
        expect(erreurDe(salles.renommer('leo', 'ines'))).toBe('pseudo_pris');
        expect(erreurDe(salles.renommer('leo', '!'))).toBe('pseudo_invalide');
        reussite(salles.renommer('leo', 'LEO'));
        const { salle } = reussite(salles.renommer('leo', 'Capitaine'));
        expect(salle.joueurs[1]?.pseudo).toBe('Capitaine');
    });

    it("refuse qui n'est pas joueur", () => {
        const { salles } = creerSalles();
        salles.creer('tele');
        expect(erreurDe(salles.renommer('inconnu', 'Pseudo'))).toBe(
            'pas_en_salle',
        );
        expect(erreurDe(salles.renommer('tele', 'Pseudo'))).toBe(
            'pas_en_salle',
        );
    });
});

describe('expulser', () => {
    it("retire un joueur à la demande de l'hôte seulement", () => {
        const { salles } = creerSalles();
        salles.creer('tele');
        salles.rejoindre('ines', 'BBBB', 'Ines');
        salles.rejoindre('leo', 'BBBB', 'Leo');
        salles.rejoindre('sam', 'BBBB', 'Sam');

        expect(erreurDe(salles.expulser('inconnu', 'j2'))).toBe('pas_en_salle');
        expect(erreurDe(salles.expulser('leo', 'j3'))).toBe('reserve_a_l_hote');
        expect(erreurDe(salles.expulser('tele', 'j3'))).toBe(
            'reserve_a_l_hote',
        );
        expect(erreurDe(salles.expulser('ines', 'j1'))).toBe(
            'joueur_introuvable',
        );
        expect(erreurDe(salles.expulser('ines', 'j99'))).toBe(
            'joueur_introuvable',
        );

        const issue = reussite(salles.expulser('ines', 'j2'));
        expect(issue.parti?.compteId).toBe('leo');
        expect(issue.salle.joueurs.map((joueur) => joueur.pseudo)).toEqual([
            'Ines',
            'Sam',
        ]);
        expect(salles.position('leo')).toBeNull();
    });
});

describe('quitter', () => {
    it("passe le rôle d'hôte au joueur suivant", () => {
        const { salles } = creerSalles();
        salles.creer('tele');
        salles.rejoindre('ines', 'BBBB', 'Ines');
        salles.rejoindre('leo', 'BBBB', 'Leo');
        const salle = salles.quitter('ines');
        expect(salle && vueSalle(salle).joueurs).toEqual([
            { id: 'j2', pseudo: 'Leo', connecte: true, hote: true },
        ]);
        expect(salles.position('ines')).toBeNull();
        expect(salles.quitter('ines')).toBeNull();
    });

    it("ferme la salle quand l'écran la quitte", () => {
        const { salles, fermees } = creerSalles();
        const { salle } = reussite(salles.creer('tele'));
        salles.rejoindre('ines', 'BBBB', 'Ines');
        expect(salles.quitter('tele')).toBeNull();
        expect(fermees).toEqual([salle]);
        expect(salles.position('tele')).toBeNull();
        expect(salles.position('ines')).toBeNull();
        expect(erreurDe(salles.rejoindre('leo', 'BBBB', 'Leo'))).toBe(
            'salle_introuvable',
        );
    });
});

describe('connexions', () => {
    it("note la présence d'un joueur sans toucher aux autres", () => {
        const { salles } = creerSalles();
        salles.creer('tele');
        salles.rejoindre('ines', 'BBBB', 'Ines');
        salles.rejoindre('leo', 'BBBB', 'Leo');
        const salle = salles.deconnecter('leo');
        expect(salle?.joueurs.map((joueur) => joueur.connecte)).toEqual([
            true,
            false,
        ]);
        salles.reconnecter('leo');
        expect(salle?.joueurs.map((joueur) => joueur.connecte)).toEqual([
            true,
            true,
        ]);
        expect(salles.deconnecter('inconnu')).toBeNull();
        expect(salles.reconnecter('inconnu')).toBeNull();
    });

    it("garde la salle si l'écran revient à temps", () => {
        const { salles, minuteries, fermees } = creerSalles();
        salles.creer('tele');
        expect(salles.deconnecter('tele')?.ecranConnecte).toBe(false);
        expect(minuteries).toHaveLength(1);
        expect(minuteries[0]?.delaiMs).toBe(5000);

        salles.deconnecter('tele');
        expect(minuteries[0]?.annulee).toBe(true);
        expect(minuteries).toHaveLength(2);

        expect(salles.reconnecter('tele')?.ecranConnecte).toBe(true);
        expect(minuteries[1]?.annulee).toBe(true);
        expect(fermees).toEqual([]);
    });

    it("ferme la salle si l'écran ne revient pas", () => {
        const { salles, minuteries, fermees } = creerSalles();
        const { salle } = reussite(salles.creer('tele'));
        salles.rejoindre('ines', 'BBBB', 'Ines');
        salles.deconnecter('tele');
        minuteries[0]?.action();
        expect(fermees).toEqual([salle]);
        expect(salles.position('ines')).toBeNull();
    });
});

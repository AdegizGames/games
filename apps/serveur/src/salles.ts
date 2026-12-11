import { randomBytes, randomInt } from 'node:crypto';

export const PSEUDO = /^[\p{L}\p{N}_-]{3,20}$/u;
export const JOUEURS_MAX = 16;
export const LONGUEUR_CODE_SALLE = 4;

const ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ';

export type ErreurSalle =
    | 'salle_introuvable'
    | 'salle_pleine'
    | 'pseudo_invalide'
    | 'pseudo_pris'
    | 'deja_en_salle'
    | 'pas_en_salle'
    | 'reserve_a_l_hote'
    | 'joueur_introuvable';

export interface Joueur {
    id: string;
    compteId: string;
    pseudo: string;
    connecte: boolean;
}

export interface Salle {
    code: string;
    ecran: string;
    ecranConnecte: boolean;
    joueurs: Joueur[];
    phase: 'salon';
}

export type Issue =
    | { salle: Salle; parti: Joueur | null; quittee: Salle | null }
    | { erreur: ErreurSalle };

export interface Position {
    salle: Salle;
    role: 'ecran' | 'joueur';
}

export interface OptionsSalles {
    genererCode: () => string;
    genererId: () => string;
    delaiFermetureMs: number;
    planifier: (action: () => void, delaiMs: number) => () => void;
    surFermeture: (salle: Salle) => void;
}

export function codeAleatoire(): string {
    return Array.from(
        { length: LONGUEUR_CODE_SALLE },
        () => ALPHABET[randomInt(ALPHABET.length)],
    ).join('');
}

export function idAleatoire(): string {
    return randomBytes(9).toString('base64url');
}

export function planifierAvecMinuterie(
    action: () => void,
    delaiMs: number,
): () => void {
    const minuterie = setTimeout(action, delaiMs);
    minuterie.unref();
    return () => {
        clearTimeout(minuterie);
    };
}

export function vueSalle(salle: Salle) {
    return {
        code: salle.code,
        phase: salle.phase,
        ecranConnecte: salle.ecranConnecte,
        joueurs: salle.joueurs.map((joueur, rang) => ({
            id: joueur.id,
            pseudo: joueur.pseudo,
            connecte: joueur.connecte,
            hote: rang === 0,
        })),
    };
}

export class Salles {
    private readonly salles = new Map<string, Salle>();
    private readonly positions = new Map<string, string>();
    private readonly fermetures = new Map<string, () => void>();
    private readonly options: OptionsSalles;

    constructor(options: OptionsSalles) {
        this.options = options;
    }

    position(compteId: string): Position | null {
        const salle = this.salles.get(this.positions.get(compteId) ?? '');
        if (!salle) {
            return null;
        }
        return { salle, role: salle.ecran === compteId ? 'ecran' : 'joueur' };
    }

    creer(compteId: string): Issue {
        if (this.position(compteId)) {
            return { erreur: 'deja_en_salle' };
        }
        let code = this.options.genererCode();
        while (this.salles.has(code)) {
            code = this.options.genererCode();
        }
        const salle: Salle = {
            code,
            ecran: compteId,
            ecranConnecte: true,
            joueurs: [],
            phase: 'salon',
        };
        this.salles.set(code, salle);
        this.positions.set(compteId, code);
        return { salle, parti: null, quittee: null };
    }

    rejoindre(compteId: string, code: string, pseudo: string): Issue {
        const salle = this.salles.get(code.trim().toUpperCase());
        if (!salle) {
            return { erreur: 'salle_introuvable' };
        }
        const actuelle = this.position(compteId);
        if (actuelle?.salle === salle) {
            return actuelle.role === 'ecran'
                ? { erreur: 'deja_en_salle' }
                : this.renommer(compteId, pseudo);
        }
        if (actuelle?.role === 'ecran') {
            return { erreur: 'deja_en_salle' };
        }
        const refus = this.refusPseudo(salle, compteId, pseudo);
        if (refus) {
            return { erreur: refus };
        }
        if (salle.joueurs.length >= JOUEURS_MAX) {
            return { erreur: 'salle_pleine' };
        }
        const quittee = this.quitter(compteId);
        salle.joueurs.push({
            id: this.options.genererId(),
            compteId,
            pseudo,
            connecte: true,
        });
        this.positions.set(compteId, salle.code);
        return { salle, parti: null, quittee };
    }

    renommer(compteId: string, pseudo: string): Issue {
        const actuelle = this.position(compteId);
        const joueur = actuelle?.salle.joueurs.find(
            (candidat) => candidat.compteId === compteId,
        );
        if (!actuelle || !joueur) {
            return { erreur: 'pas_en_salle' };
        }
        const refus = this.refusPseudo(actuelle.salle, compteId, pseudo);
        if (refus) {
            return { erreur: refus };
        }
        joueur.pseudo = pseudo;
        joueur.connecte = true;
        return { salle: actuelle.salle, parti: null, quittee: null };
    }

    expulser(compteId: string, joueurId: string): Issue {
        const actuelle = this.position(compteId);
        if (!actuelle) {
            return { erreur: 'pas_en_salle' };
        }
        const { salle } = actuelle;
        if (salle.joueurs[0]?.compteId !== compteId) {
            return { erreur: 'reserve_a_l_hote' };
        }
        const rang = salle.joueurs.findIndex(
            (joueur) => joueur.id === joueurId,
        );
        if (rang < 1) {
            return { erreur: 'joueur_introuvable' };
        }
        const [parti] = salle.joueurs.splice(rang, 1) as [Joueur];
        this.positions.delete(parti.compteId);
        return { salle, parti, quittee: null };
    }

    quitter(compteId: string): Salle | null {
        const actuelle = this.position(compteId);
        if (!actuelle) {
            return null;
        }
        const { salle, role } = actuelle;
        if (role === 'ecran') {
            this.fermer(salle);
            return null;
        }
        salle.joueurs = salle.joueurs.filter(
            (joueur) => joueur.compteId !== compteId,
        );
        this.positions.delete(compteId);
        return salle;
    }

    deconnecter(compteId: string): Salle | null {
        return this.marquer(compteId, false);
    }

    reconnecter(compteId: string): Salle | null {
        return this.marquer(compteId, true);
    }

    private marquer(compteId: string, connecte: boolean): Salle | null {
        const actuelle = this.position(compteId);
        if (!actuelle) {
            return null;
        }
        const { salle, role } = actuelle;
        if (role === 'joueur') {
            for (const joueur of salle.joueurs) {
                if (joueur.compteId === compteId) {
                    joueur.connecte = connecte;
                }
            }
            return salle;
        }
        salle.ecranConnecte = connecte;
        this.fermetures.get(salle.code)?.();
        this.fermetures.delete(salle.code);
        if (!connecte) {
            this.fermetures.set(
                salle.code,
                this.options.planifier(() => {
                    this.fermer(salle);
                }, this.options.delaiFermetureMs),
            );
        }
        return salle;
    }

    private refusPseudo(
        salle: Salle,
        compteId: string,
        pseudo: string,
    ): ErreurSalle | null {
        if (!PSEUDO.test(pseudo)) {
            return 'pseudo_invalide';
        }
        const pris = salle.joueurs.some(
            (joueur) =>
                joueur.compteId !== compteId &&
                joueur.pseudo.toLowerCase() === pseudo.toLowerCase(),
        );
        return pris ? 'pseudo_pris' : null;
    }

    private fermer(salle: Salle): void {
        this.fermetures.get(salle.code)?.();
        this.fermetures.delete(salle.code);
        this.salles.delete(salle.code);
        this.positions.delete(salle.ecran);
        for (const joueur of salle.joueurs) {
            this.positions.delete(joueur.compteId);
        }
        this.options.surFermeture(salle);
    }
}

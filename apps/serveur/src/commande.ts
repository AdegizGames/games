import { migrer, ouvrirBd } from './bd.ts';
import { creerInvitation } from './comptes.ts';
import type { Config } from './config.ts';

export const USAGE = 'Usage : cli inviter-admin';

export async function executer(
    args: string[],
    config: Config,
): Promise<string> {
    if (args.length !== 1 || args[0] !== 'inviter-admin') {
        throw new Error(USAGE);
    }
    const bd = ouvrirBd(config.urlBd);
    try {
        await migrer(bd);
        const invitation = await creerInvitation(bd, 'admin', null);
        return [
            "Lien d'inscription administratrice, à usage unique :",
            `${config.urlPublique}/inscription#${invitation.jeton}`,
            `Valide jusqu'au ${invitation.expireLe.toISOString()}.`,
        ].join('\n');
    } finally {
        await bd.end();
    }
}

import { afterAll, beforeAll, expect, it } from 'vitest';
import { USAGE, executer } from './commande.ts';
import { roleInvitation } from './comptes.ts';
import type { Config } from './config.ts';
import { type BdEssai, ouvrirBdEssai } from './essais/bd.ts';

let base: BdEssai;
let config: Config;

beforeAll(async () => {
    base = await ouvrirBdEssai({ migrer: false });
    config = {
        hote: '127.0.0.1',
        port: 8080,
        dossierWeb: '/web',
        urlBd: base.url,
        urlPublique: 'https://games.exemple.test',
        cleArbitre: undefined,
        cleCartes: undefined,
    };
});

afterAll(async () => {
    await base.fermer();
});

it("crée un lien d'inscription administratrice", async () => {
    const sortie = await executer(['inviter-admin'], config);
    const lien = /https:\/\/games\.exemple\.test\/inscription#([\w-]{43})/.exec(
        sortie,
    );
    expect(lien).not.toBeNull();
    expect(await roleInvitation(base.bd, lien?.[1] ?? '')).toBe('admin');
    expect(sortie).toContain("Valide jusqu'au");
});

it.each([[[]], [['autre']], [['inviter-admin', 'en-trop']]])(
    'refuse les arguments %j',
    async (args) => {
        await expect(executer(args, config)).rejects.toThrow(USAGE);
    },
);

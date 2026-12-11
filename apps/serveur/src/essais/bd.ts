import { randomBytes } from 'node:crypto';
import { type Bd, migrer, ouvrirBd } from '../bd.ts';

export const URL_ESSAIS =
    process.env.DATABASE_URL_ESSAIS ??
    'postgres://games:games@127.0.0.1:54329/games';

export interface BdEssai {
    url: string;
    bd: Bd;
    fermer: () => Promise<void>;
}

export async function ouvrirBdEssai(options?: {
    migrer: boolean;
}): Promise<BdEssai> {
    const schema = `essai_${randomBytes(6).toString('hex')}`;
    const admin = ouvrirBd(URL_ESSAIS);
    await admin.query(`CREATE SCHEMA ${schema}`);
    const url = new URL(URL_ESSAIS);
    url.searchParams.set('options', `-c search_path=${schema}`);
    const bd = ouvrirBd(url.toString());
    if (options?.migrer !== false) {
        await migrer(bd);
    }
    return {
        url: url.toString(),
        bd,
        fermer: async () => {
            if (!bd.ended) {
                await bd.end();
            }
            await admin.query(`DROP SCHEMA ${schema} CASCADE`);
            await admin.end();
        },
    };
}

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { argv, stderr, stdout } from 'node:process';
import { setTimeout as attendre } from 'node:timers/promises';
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';

const [dossier] = argv.slice(2);
if (!dossier) {
    throw new Error(
        'Usage : node outils/trier-dictionnaire.mjs apps/serveur/donnees',
    );
}

const LOT = 1200;
const PARALLELES = 6;
const CONSIGNE = `Tu tries un lexique pour des jeux de lettres en français (formes en majuscules, sans accents).
Renvoie seulement les formes À RETIRER de la liste fournie :
- les mots étrangers qui ne sont pas entrés dans les dictionnaires français usuels (HOUSE, WATER, BLACK, GREEN, SMART, YOU, THE) ;
- les noms propres, les marques, les sigles et les abréviations ;
- les insultes racistes, homophobes ou antisémites.
Garde tout le reste, y compris : les formes conjuguées et accordées, les mots rares, familiers ou vulgaires, les régionalismes (Québec, Belgique, Suisse) et les emprunts entrés dans les dictionnaires français (PIZZA, SUSHI, PARKING, WEEKEND, TACOS, VODKA, PHONE).
Dans le doute, garde le mot. Recopie les formes à retirer exactement comme elles sont écrites.`;

const client = new Anthropic();
const mots = readFileSync(join(dossier, 'mots.txt'), 'utf8')
    .split('\n')
    .filter(Boolean);
const lots = [];
for (let debut = 0; debut < mots.length; debut += LOT) {
    lots.push(mots.slice(debut, debut + LOT));
}

async function trier(lot, rang) {
    for (let essai = 0; essai < 4; essai++) {
        try {
            const reponse = await client.messages.parse({
                model: 'claude-opus-5-5',
                max_tokens: 8000,
                system: CONSIGNE,
                messages: [{ role: 'user', content: lot.join(' ') }],
                output_config: {
                    effort: 'low',
                    format: zodOutputFormat(
                        z.object({ retirer: z.array(z.string()) }),
                    ),
                },
            });
            const connus = new Set(lot);
            return (reponse.parsed_output?.retirer ?? []).filter((mot) =>
                connus.has(mot),
            );
        } catch (erreur) {
            stderr.write(`lot ${String(rang)} : ${erreur.message}\n`);
            await attendre(4000 * (essai + 1));
        }
    }
    throw new Error(`lot ${String(rang)} abandonné`);
}

const exclus = [];
let prochain = 0;
await Promise.all(
    Array.from({ length: PARALLELES }, async () => {
        while (prochain < lots.length) {
            const rang = prochain++;
            exclus.push(...(await trier(lots[rang], rang)));
            if (rang % 10 === 0) {
                stdout.write(
                    `${String(rang)} / ${String(lots.length)} lots, ${String(exclus.length)} retirés\n`,
                );
            }
        }
    }),
);

const retires = new Set(exclus);
writeFileSync(
    join(dossier, 'exclus.txt'),
    `${[...retires].sort().join('\n')}\n`,
);
for (const fichier of ['mots.txt', 'mots-courants.txt']) {
    const gardes = readFileSync(join(dossier, fichier), 'utf8')
        .split('\n')
        .filter((mot) => mot && !retires.has(mot));
    writeFileSync(join(dossier, fichier), `${gardes.join('\n')}\n`);
    stdout.write(`${fichier} ${String(gardes.length)}\n`);
}
stdout.write(`retirés ${String(retires.size)}\n`);

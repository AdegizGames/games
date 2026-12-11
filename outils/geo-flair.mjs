import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { argv, stdout } from 'node:process';
import { setTimeout as attendre } from 'node:timers/promises';
import { URLSearchParams } from 'node:url';

const AGENT = 'jeu-de-societe-prive/1.0 (script de preparation des photos)';
const API = 'https://commons.wikimedia.org/w/api.php';
const TERRES =
    'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_land.geojson';
const LARGEUR = 960;
const LICENCES = /^(CC0|Public domain|CC BY(-SA)? [234]\.\d)$/;

const LIEUX = [
    [
        'chateau-frontenac',
        'Château Frontenac, Québec',
        46.812,
        -71.205,
        'Château Frontenac',
    ],
    ['rocher-perce', 'Rocher Percé, Gaspésie', 48.524, -64.199, 'Rocher Percé'],
    [
        'chute-montmorency',
        'Chute Montmorency, Québec',
        46.891,
        -71.147,
        'Chute Montmorency',
    ],
    [
        'oratoire-saint-joseph',
        'Oratoire Saint-Joseph, Montréal',
        45.492,
        -73.618,
        'Oratoire Saint-Joseph du Mont-Royal',
    ],
    ['lac-moraine', 'Lac Moraine, Alberta', 51.322, -116.186, 'Moraine Lake'],
    [
        'tour-cn',
        'Tour CN, Toronto',
        43.643,
        -79.387,
        'CN Tower Toronto skyline',
    ],
    [
        'statue-de-la-liberte',
        'Statue de la Liberté, New York',
        40.689,
        -74.044,
        'Statue of Liberty',
    ],
    [
        'golden-gate',
        'Pont du Golden Gate, San Francisco',
        37.82,
        -122.478,
        'Golden Gate Bridge',
    ],
    [
        'grand-canyon',
        'Grand Canyon, Arizona',
        36.107,
        -112.113,
        'Grand Canyon view',
    ],
    [
        'chichen-itza',
        'Chichén Itzá, Mexique',
        20.683,
        -88.568,
        'Chichen Itza El Castillo',
    ],
    ['machu-picchu', 'Machu Picchu, Pérou', -13.163, -72.545, 'Machu Picchu'],
    [
        'rio-de-janeiro',
        'Baie de Rio de Janeiro, Brésil',
        -22.95,
        -43.18,
        'Cristo Redentor Rio de Janeiro',
    ],
    ['chutes-iguazu', "Chutes d'Iguazú", -25.695, -54.437, 'Iguazu Falls'],
    [
        'ile-de-paques',
        'Moaï, île de Pâques',
        -27.126,
        -109.277,
        'Moai Rapa Nui',
    ],
    ['tour-eiffel', 'Tour Eiffel, Paris', 48.858, 2.294, 'Tour Eiffel'],
    [
        'mont-saint-michel',
        'Mont-Saint-Michel, France',
        48.636,
        -1.511,
        'Mont Saint-Michel',
    ],
    ['colisee', 'Colisée, Rome', 41.89, 12.492, 'Colosseum Rome'],
    ['venise', 'Grand Canal, Venise', 45.438, 12.336, 'Grand Canal Venice'],
    [
        'sagrada-familia',
        'Sagrada Família, Barcelone',
        41.404,
        2.174,
        'Sagrada Familia',
    ],
    [
        'westminster',
        'Palais de Westminster, Londres',
        51.5,
        -0.124,
        'Palace of Westminster Big Ben',
    ],
    ['stonehenge', 'Stonehenge, Angleterre', 51.179, -1.826, 'Stonehenge'],
    [
        'neuschwanstein',
        'Château de Neuschwanstein, Bavière',
        47.558,
        10.75,
        'Schloss Neuschwanstein',
    ],
    [
        'acropole',
        'Acropole, Athènes',
        37.971,
        23.726,
        'Acropolis of Athens Parthenon',
    ],
    ['santorin', 'Santorin, Grèce', 36.461, 25.376, 'Oia Santorini'],
    ['sainte-sophie', 'Sainte-Sophie, Istanbul', 41.008, 28.98, 'Hagia Sophia'],
    [
        'pyramides-de-gizeh',
        'Pyramides de Gizeh, Égypte',
        29.979,
        31.134,
        'Giza pyramids',
    ],
    ['petra', 'Pétra, Jordanie', 30.329, 35.444, 'Petra Al-Khazneh'],
    ['taj-mahal', 'Taj Mahal, Inde', 27.175, 78.042, 'Taj Mahal'],
    [
        'grande-muraille',
        'Grande Muraille de Chine',
        40.432,
        116.57,
        'Great Wall of China Mutianyu',
    ],
    ['angkor-vat', 'Angkor Vat, Cambodge', 13.412, 103.867, 'Angkor Wat'],
    ['baie-d-along', "Baie d'Along, Viêt Nam", 20.91, 107.184, 'Ha Long Bay'],
    [
        'opera-de-sydney',
        'Opéra de Sydney, Australie',
        -33.857,
        151.215,
        'Sydney Opera House',
    ],
    ['chutes-victoria', 'Chutes Victoria', -17.924, 25.857, 'Victoria Falls'],
    ['skogafoss', 'Skógafoss, Islande', 63.532, -19.511, 'Skógafoss'],
    [
        'geirangerfjord',
        'Geirangerfjord, Norvège',
        62.101,
        7.094,
        'Geirangerfjord',
    ],
];

async function lire(url, essai = 1) {
    const reponse = await globalThis.fetch(url, {
        headers: { 'user-agent': AGENT },
    });
    if (reponse.status === 429 && essai < 6) {
        await attendre(essai * 15_000);
        return lire(url, essai + 1);
    }
    if (!reponse.ok) {
        throw new Error(`${String(reponse.status)} ${url}`);
    }
    return reponse;
}

function sansBalises(html) {
    return html
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim();
}

async function choisir(recherche) {
    const requete = new URLSearchParams({
        action: 'query',
        format: 'json',
        generator: 'search',
        gsrnamespace: '6',
        gsrsearch: `${recherche} filetype:bitmap`,
        gsrlimit: '15',
        prop: 'imageinfo',
        iiprop: 'url|extmetadata|size|mime',
        iiurlwidth: String(LARGEUR),
    });
    const { query } = await (await lire(`${API}?${requete.toString()}`)).json();
    const pages = Object.values(query?.pages ?? {}).sort(
        (a, b) => a.index - b.index,
    );
    for (const page of pages) {
        const info = page.imageinfo?.[0];
        const licence = info?.extmetadata?.LicenseShortName?.value ?? '';
        const auteur = sansBalises(info?.extmetadata?.Artist?.value ?? '');
        if (
            info?.mime === 'image/jpeg' &&
            info.width >= 1600 &&
            info.width > info.height * 1.2 &&
            LICENCES.test(licence) &&
            auteur !== '' &&
            auteur.length < 80 &&
            !/map|plan|logo|diagram/i.test(page.title)
        ) {
            return {
                url: info.thumburl,
                auteur,
                licence,
                source: info.descriptionurl,
            };
        }
    }
    return null;
}

async function photos(dossierImages, fichierLieux, fichierCredits) {
    mkdirSync(dossierImages, { recursive: true });
    const lieux = [];
    for (const [id, nom, lat, lon, recherche] of LIEUX) {
        const photo = await choisir(recherche);
        if (!photo) {
            stdout.write(`aucune photo : ${id}\n`);
            continue;
        }
        const octets = Buffer.from(await (await lire(photo.url)).arrayBuffer());
        writeFileSync(`${dossierImages}/${String(lieux.length)}.jpg`, octets);
        lieux.push({
            id,
            nom,
            lat,
            lon,
            auteur: photo.auteur,
            licence: photo.licence,
            source: photo.source,
        });
        stdout.write(`${id} : ${photo.licence}, ${photo.auteur}\n`);
        await attendre(2500);
    }
    writeFileSync(
        fichierCredits,
        `# Crédits des photos\n\nPhotos tirées de Wikimedia Commons, redimensionnées. Chacune garde sa licence d'origine.\n\n${lieux
            .map(
                (lieu, rang) =>
                    `- \`${String(rang)}.jpg\` : ${lieu.nom}. ${lieu.auteur}, ${lieu.licence}. ${lieu.source}`,
            )
            .join('\n')}\n`,
    );
    writeFileSync(
        fichierLieux,
        `export interface Lieu {\n    id: string;\n    nom: string;\n    lat: number;\n    lon: number;\n    auteur: string;\n    licence: string;\n    source: string;\n}\n\nexport const LIEUX: Lieu[] = ${JSON.stringify(lieux, null, 4)};\n`,
    );
}

async function monde(fichier) {
    const { features } = await (await lire(TERRES)).json();
    const arrondi = (valeur) => String(Math.round(valeur * 10) / 10);
    const anneaux = features.flatMap(({ geometry }) =>
        geometry.type === 'Polygon'
            ? geometry.coordinates
            : geometry.coordinates.flat(),
    );
    const trace = anneaux
        .map(
            (anneau) =>
                `M${anneau
                    .map(
                        ([lon, lat]) =>
                            `${arrondi(lon + 180)} ${arrondi(90 - lat)}`,
                    )
                    .join('L')}Z`,
        )
        .join('');
    writeFileSync(fichier, `export const TERRES = '${trace}';\n`);
    stdout.write(`${fichier} : ${String(trace.length)} caractères\n`);
}

const [, , commande, ...parametres] = argv;
if (commande === 'photos' && parametres.length === 3) {
    await photos(parametres[0], parametres[1], parametres[2]);
} else if (commande === 'monde' && parametres.length === 1) {
    await monde(parametres[0]);
} else {
    throw new Error(
        'Usage : node outils/geo-flair.mjs photos <dossier> <lieux.ts> <credits.md> | monde <monde.ts>',
    );
}

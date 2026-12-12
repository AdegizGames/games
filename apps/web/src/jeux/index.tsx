import type { ComponentType } from 'preact';
import type { PropsEcran, PropsManette } from '../temps-reel';
import { EcranAbece, ManetteAbece } from './abece-choc';
import { EcranCourtepointe, ManetteCourtepointe } from './courtepointe';
import {
    EcranEntreDeux,
    ManetteEntreDeux,
    resultatEnsemble,
} from './entre-deux';
import { EcranFil, ManetteFil } from './fil-rouge';
import { EcranGeo, ManetteGeo } from './geo-flair';
import { EcranGribouillis, ManetteGribouillis } from './gribouillis';
import { EcranMot, ManetteMot } from './mot-mystere';
import { EcranNuancier, ManetteNuancier } from './nuancier';
import { EcranVillage, ManetteVillage } from './nuit-au-village';
import { EcranHavre, ManetteHavre } from './havre';
import { EcranMagnats, ManetteMagnats } from './magnats-du-quartier';
import { EcranChalet, ManetteChalet } from './panique-au-chalet';
import { EcranPoker, ManettePoker } from './poker-de-cuisine';
import { EcranBac, ManetteBac } from './ptit-bac';
import { EcranRami, ManetteRami } from './rami-des-fous';
import { EcranSansPitie, ManetteSansPitie } from './sans-pitie';
import { EcranSecoue, ManetteSecoue } from './secoue-lettres';
import { EcranSonge, ManetteSonge } from './songe-creux';
import { EcranSerpents, ManetteSerpents } from './serpents-echelles';
import { EcranTrou, ManetteTrou } from './trou-de-cul';
import { EcranTuiles, ManetteTuiles } from './tuiles-et-lettres';

export const ECRANS_DE_JEU: Record<
    string,
    {
        Ecran: ComponentType<PropsEcran>;
        Manette: ComponentType<PropsManette>;
        ensemble?: (publique: unknown) => string | null;
    }
> = {
    'serpents-echelles': { Ecran: EcranSerpents, Manette: ManetteSerpents },
    'trou-de-cul': { Ecran: EcranTrou, Manette: ManetteTrou },
    'sans-pitie': { Ecran: EcranSansPitie, Manette: ManetteSansPitie },
    'rami-des-fous': { Ecran: EcranRami, Manette: ManetteRami },
    'poker-de-cuisine': { Ecran: EcranPoker, Manette: ManettePoker },
    'abece-choc': { Ecran: EcranAbece, Manette: ManetteAbece },
    'mot-mystere': { Ecran: EcranMot, Manette: ManetteMot },
    'secoue-lettres': { Ecran: EcranSecoue, Manette: ManetteSecoue },
    'ptit-bac': { Ecran: EcranBac, Manette: ManetteBac },
    gribouillis: { Ecran: EcranGribouillis, Manette: ManetteGribouillis },
    'fil-rouge': { Ecran: EcranFil, Manette: ManetteFil },
    'entre-deux': {
        Ecran: EcranEntreDeux,
        Manette: ManetteEntreDeux,
        ensemble: resultatEnsemble,
    },
    nuancier: { Ecran: EcranNuancier, Manette: ManetteNuancier },
    'nuit-au-village': { Ecran: EcranVillage, Manette: ManetteVillage },
    'songe-creux': { Ecran: EcranSonge, Manette: ManetteSonge },
    'geo-flair': { Ecran: EcranGeo, Manette: ManetteGeo },
    courtepointe: { Ecran: EcranCourtepointe, Manette: ManetteCourtepointe },
    'panique-au-chalet': { Ecran: EcranChalet, Manette: ManetteChalet },
    'magnats-du-quartier': { Ecran: EcranMagnats, Manette: ManetteMagnats },
    havre: { Ecran: EcranHavre, Manette: ManetteHavre },
    'tuiles-et-lettres': { Ecran: EcranTuiles, Manette: ManetteTuiles },
};

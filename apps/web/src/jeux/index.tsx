import type { ComponentType } from 'preact';
import type { PropsEcran, PropsManette } from '../temps-reel';
import { EcranSerpents, ManetteSerpents } from './serpents-echelles';

export const ECRANS_DE_JEU: Record<
    string,
    { Ecran: ComponentType<PropsEcran>; Manette: ComponentType<PropsManette> }
> = {
    'serpents-echelles': { Ecran: EcranSerpents, Manette: ManetteSerpents },
};

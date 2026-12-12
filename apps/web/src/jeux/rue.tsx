import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api';

interface PointDeVue {
    heading: number;
    pitch: number;
}

interface Panorama {
    getPov: () => PointDeVue;
    setPov: (pointDeVue: PointDeVue) => void;
}

interface Cartes {
    StreetViewService: new () => {
        getPanorama: (demande: object) => Promise<{
            data: { location?: { pano?: string } };
        }>;
    };
    StreetViewPanorama: new (element: HTMLElement, options: object) => Panorama;
}

declare global {
    interface Window {
        google?: { maps: { importLibrary: (nom: string) => Promise<unknown> } };
        adegizCartes?: () => void;
    }
}

const ID_SCRIPT = 'adegiz-cartes';
const RAYON_M = 3000;
const PAS_DE_ROTATION = 0.15;
const DELAI_ROTATION_MS = 50;

let chargement: Promise<Cartes | null> | null = null;

function charger(): Promise<Cartes | null> {
    chargement ??= api.cartes().then(
        ({ cle }) =>
            cle === null
                ? null
                : new Promise<Cartes | null>((resoudre) => {
                      window.adegizCartes = () => {
                          const cartes = window.google?.maps;
                          if (!cartes) {
                              resoudre(null);
                              return;
                          }
                          cartes.importLibrary('streetView').then(
                              (bibliotheque) => {
                                  resoudre(bibliotheque as Cartes);
                              },
                              () => {
                                  resoudre(null);
                              },
                          );
                      };
                      document.getElementById(ID_SCRIPT)?.remove();
                      const script = document.createElement('script');
                      script.id = ID_SCRIPT;
                      script.async = true;
                      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(cle)}&v=weekly&loading=async&callback=adegizCartes`;
                      script.addEventListener('error', () => {
                          resoudre(null);
                      });
                      document.head.append(script);
                  }),
        () => null,
    );
    const essai = chargement;
    void essai.then((cartes) => {
        if (cartes === null && chargement === essai) {
            chargement = null;
        }
    });
    return essai;
}

export function Rue({
    lat,
    lon,
    interactif,
    classe,
}: {
    lat: number;
    lon: number;
    interactif: boolean;
    classe: string;
}) {
    const cadre = useRef<HTMLDivElement>(null);
    const [etat, setEtat] = useState<'chargement' | 'pret' | 'absent'>(
        'chargement',
    );

    useEffect(() => {
        let actif = true;
        let rotation = 0;
        setEtat('chargement');
        const montrer = async () => {
            const cartes = await charger();
            const element = cadre.current;
            if (!actif || !element) {
                return;
            }
            if (!cartes) {
                setEtat('absent');
                return;
            }
            const { data } = await new cartes.StreetViewService().getPanorama({
                location: { lat, lng: lon },
                radius: RAYON_M,
                source: 'google',
                preference: 'nearest',
            });
            if (!actif) {
                return;
            }
            const panorama = new cartes.StreetViewPanorama(element, {
                pano: data.location?.pano,
                pov: { heading: 0, pitch: 0 },
                addressControl: false,
                showRoadLabels: false,
                fullscreenControl: false,
                enableCloseButton: false,
                motionTracking: false,
                motionTrackingControl: false,
                panControl: false,
                zoomControl: interactif,
                linksControl: interactif,
                clickToGo: interactif,
                disableDefaultUI: !interactif,
            });
            setEtat('pret');
            if (!interactif) {
                rotation = window.setInterval(() => {
                    const pointDeVue = panorama.getPov();
                    panorama.setPov({
                        ...pointDeVue,
                        heading: (pointDeVue.heading + PAS_DE_ROTATION) % 360,
                    });
                }, DELAI_ROTATION_MS);
            }
        };
        montrer().catch(() => {
            if (actif) {
                setEtat('absent');
            }
        });
        return () => {
            actif = false;
            window.clearInterval(rotation);
        };
    }, [lat, lon, interactif]);

    return (
        <div class={`relative overflow-hidden bg-[#1c2740] ${classe}`}>
            <div ref={cadre} class="absolute inset-0" />
            {etat !== 'pret' && (
                <p class="absolute inset-0 flex items-center justify-center p-4 text-center text-[#f4f1e8]">
                    {etat === 'chargement'
                        ? 'Chargement de la vue…'
                        : 'La vue de ce lieu est indisponible.'}
                </p>
            )}
        </div>
    );
}

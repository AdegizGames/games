import type { ComponentChildren } from 'preact';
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
    Map: new (element: HTMLElement, options: object) => CarteG;
    Marker: new (options: object) => Marqueur;
}

interface Clic {
    latLng: { lat: () => number; lng: () => number } | null;
}

interface CarteG {
    addListener: (evenement: string, rappel: (clic: Clic) => void) => void;
    fitBounds: (bornes: object, marge: number) => void;
}

interface Marqueur {
    setMap: (carte: CarteG | null) => void;
}

export interface Epingle {
    lat: number;
    lon: number;
    couleur: string;
    cible?: boolean;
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
                          Promise.all(
                              ['streetView', 'maps', 'marker'].map((nom) =>
                                  cartes.importLibrary(nom),
                              ),
                          ).then(
                              (bibliotheques) => {
                                  resoudre(
                                      Object.assign(
                                          {},
                                          ...bibliotheques,
                                      ) as Cartes,
                                  );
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
                      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(cle)}&v=weekly&language=fr&loading=async&callback=adegizCartes`;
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

export function CarteGoogle({
    epingles,
    surTouche,
    classe,
    repli,
}: {
    epingles: Epingle[];
    surTouche?: (position: { lat: number; lon: number }) => void;
    classe: string;
    repli: ComponentChildren;
}) {
    const cadre = useRef<HTMLDivElement>(null);
    const rappel = useRef(surTouche);
    const [outils, setOutils] = useState<{
        cartes: Cartes;
        carte: CarteG;
    } | null>(null);
    const [absente, setAbsente] = useState(false);
    rappel.current = surTouche;

    useEffect(() => {
        let actif = true;
        void charger().then((cartes) => {
            const element = cadre.current;
            if (!actif || !element) {
                return;
            }
            if (!cartes) {
                setAbsente(true);
                return;
            }
            const carte = new cartes.Map(element, {
                center: { lat: 25, lng: 0 },
                zoom: 1,
                minZoom: 1,
                disableDefaultUI: true,
                zoomControl: true,
                gestureHandling: 'greedy',
                ...(rappel.current ? {} : { maxZoom: 6 }),
                clickableIcons: false,
                draggableCursor: 'crosshair',
            });
            carte.addListener('click', (clic) => {
                if (clic.latLng) {
                    rappel.current?.({
                        lat: clic.latLng.lat(),
                        lon: clic.latLng.lng(),
                    });
                }
            });
            setOutils({ cartes, carte });
        });
        return () => {
            actif = false;
        };
    }, []);

    const empreinte = JSON.stringify(epingles);
    useEffect(() => {
        if (!outils) {
            return undefined;
        }
        const points = JSON.parse(empreinte) as Epingle[];
        const marqueurs = points.map(
            (epingle) =>
                new outils.cartes.Marker({
                    map: outils.carte,
                    position: { lat: epingle.lat, lng: epingle.lon },
                    clickable: false,
                    icon: {
                        path: 0,
                        scale: epingle.cible ? 11 : 8,
                        fillColor: epingle.couleur,
                        fillOpacity: 1,
                        strokeColor: '#0f2240',
                        strokeWeight: 2.5,
                    },
                }),
        );
        if (points.some((epingle) => epingle.cible) && points.length > 1) {
            outils.carte.fitBounds(
                {
                    north: Math.max(...points.map((epingle) => epingle.lat)),
                    south: Math.min(...points.map((epingle) => epingle.lat)),
                    east: Math.max(...points.map((epingle) => epingle.lon)),
                    west: Math.min(...points.map((epingle) => epingle.lon)),
                },
                48,
            );
        }
        return () => {
            for (const marqueur of marqueurs) {
                marqueur.setMap(null);
            }
        };
    }, [outils, empreinte]);

    if (absente) {
        return <>{repli}</>;
    }
    return (
        <div class={`relative overflow-hidden bg-[#9ed8ff] ${classe}`}>
            <div ref={cadre} class="absolute inset-0" />
        </div>
    );
}

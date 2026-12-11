import { isIPv6 } from 'node:net';

export class LimiteTentatives {
    private readonly echecs = new Map<string, number[]>();
    private readonly max: number;
    private readonly fenetreMs: number;
    private readonly maintenant: () => number;

    constructor(max: number, fenetreMs: number, maintenant: () => number) {
        this.max = max;
        this.fenetreMs = fenetreMs;
        this.maintenant = maintenant;
    }

    bloque(cle: string): boolean {
        this.purger();
        return (this.echecs.get(cle)?.length ?? 0) >= this.max;
    }

    echec(cle: string): void {
        this.purger();
        this.echecs.set(cle, [
            ...(this.echecs.get(cle) ?? []),
            this.maintenant(),
        ]);
    }

    annuler(cle: string): void {
        this.echecs.set(cle, (this.echecs.get(cle) ?? []).slice(0, -1));
    }

    private purger(): void {
        const seuil = this.maintenant() - this.fenetreMs;
        for (const [cle, instants] of this.echecs) {
            const recents = instants.filter((instant) => instant > seuil);
            if (recents.length === 0) {
                this.echecs.delete(cle);
            } else {
                this.echecs.set(cle, recents);
            }
        }
    }
}

export function cleLimite(ip: string): string {
    if (!isIPv6(ip) || ip.includes('.')) {
        return ip;
    }
    const [tete = '', queue = ''] = ip.split('::');
    const debut = tete.split(':').filter(Boolean);
    const fin = queue.split(':').filter(Boolean);
    const zeros = Array<string>(8 - debut.length - fin.length).fill('0');
    const prefixe = [...debut, ...zeros, ...fin]
        .slice(0, 4)
        .map((groupe) => parseInt(groupe, 16).toString(16));
    return `${prefixe.join(':')}::/64`;
}

import { createHash, randomBytes } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';

export function genererJeton(): string {
    return randomBytes(32).toString('base64url');
}

export function hacherJeton(jeton: string): string {
    return createHash('sha256').update(jeton).digest('hex');
}

export function hacherMotDePasse(motDePasse: string): Promise<string> {
    return hash(motDePasse);
}

export function verifierMotDePasse(
    hache: string,
    motDePasse: string,
): Promise<boolean> {
    return verify(hache, motDePasse);
}

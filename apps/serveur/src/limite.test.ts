import { expect, it } from 'vitest';
import { LimiteTentatives } from './limite.ts';

it('compte les échecs par clé dans une fenêtre glissante', () => {
    let instant = 0;
    const limite = new LimiteTentatives(2, 1000, () => instant);

    expect(limite.bloque('a')).toBe(false);
    limite.echec('a');
    instant = 600;
    limite.echec('a');
    limite.echec('b');
    expect(limite.bloque('a')).toBe(true);
    expect(limite.bloque('b')).toBe(false);

    instant = 1100;
    expect(limite.bloque('a')).toBe(false);
    limite.echec('a');
    expect(limite.bloque('a')).toBe(true);

    limite.annuler('a');
    expect(limite.bloque('a')).toBe(false);
    limite.annuler('inconnue');
    expect(limite.bloque('inconnue')).toBe(false);

    instant = 5000;
    expect(limite.bloque('b')).toBe(false);
});

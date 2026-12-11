import { expect, it } from 'vitest';
import { LimiteTentatives, cleLimite } from './limite.ts';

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

it.each([
    ['203.0.113.7', '203.0.113.7'],
    ['::ffff:203.0.113.7', '::ffff:203.0.113.7'],
    ['pas-une-adresse', 'pas-une-adresse'],
    ['2001:db8:1:2:aaaa:bbbb:cccc:dddd', '2001:db8:1:2::/64'],
    ['2001:0DB8:0001:0002::5', '2001:db8:1:2::/64'],
    ['2001:db8::1', '2001:db8:0:0::/64'],
    ['::1', '0:0:0:0::/64'],
    ['fe80::', 'fe80:0:0:0::/64'],
])('regroupe %s sous la clé %s', (ip, cle) => {
    expect(cleLimite(ip)).toBe(cle);
});

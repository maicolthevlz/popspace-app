import { describe, expect, it } from 'vitest';
import { classifyScan } from './qr-payload';

const ORIGIN = 'https://popspace.example';
const TOKEN = 'Abc123_def-456GHIjkl789mno';

describe('classifyScan', () => {
  it('reconoce una invitación de esta instalación', () => {
    expect(classifyScan(`${ORIGIN}/enlace?t=${TOKEN}`, ORIGIN)).toEqual({
      kind: 'invite',
      token: TOKEN,
    });
  });

  it('reconoce el enlace de entrada por código, con o sin token', () => {
    expect(classifyScan(`${ORIGIN}/entrar?code=abc-123`, ORIGIN)).toEqual({
      kind: 'code',
      code: 'ABC-123',
      invite: null,
    });
    expect(classifyScan(`${ORIGIN}/entrar?code=ABC-123&inv=${TOKEN}`, ORIGIN)).toEqual({
      kind: 'code',
      code: 'ABC-123',
      invite: TOKEN,
    });
  });

  it('acepta un código suelto', () => {
    expect(classifyScan(' gua482 ', ORIGIN)).toEqual({
      kind: 'code',
      code: 'GUA-482',
      invite: null,
    });
    expect(classifyScan('GUA-482', ORIGIN)).toEqual({
      kind: 'code',
      code: 'GUA-482',
      invite: null,
    });
  });

  it('una imitación en otro dominio nunca es una puerta', () => {
    const r = classifyScan(`https://popspace.example.evil.test/enlace?t=${TOKEN}`, ORIGIN);
    expect(r.kind).toBe('external');
    expect(classifyScan(`https://user:pw@popspace.example/enlace?t=${TOKEN}`, ORIGIN).kind).toBe(
      'external',
    );
    expect(classifyScan(`http://popspace.example/enlace?t=${TOKEN}`, ORIGIN).kind).toBe('external');
  });

  it('esquemas peligrosos quedan como texto y no se abren', () => {
    expect(classifyScan('javascript:alert(1)', ORIGIN).kind).toBe('text');
    expect(classifyScan('data:text/html,<b>hola</b>', ORIGIN).kind).toBe('text');
    expect(classifyScan('WIFI:S:casa;T:WPA;P:clave;;', ORIGIN).kind).toBe('text');
  });

  it('tokens o códigos mal formados no se aceptan', () => {
    expect(classifyScan(`${ORIGIN}/enlace?t=<script>`, ORIGIN).kind).toBe('text');
    expect(classifyScan(`${ORIGIN}/entrar?code=../../x`, ORIGIN).kind).toBe('text');
    expect(classifyScan(`${ORIGIN}/entrar?code=ABC-123&inv=<x>`, ORIGIN)).toEqual({
      kind: 'code',
      code: 'ABC-123',
      invite: null,
    });
  });

  it('otras páginas de la misma instalación se muestran, no se abren', () => {
    expect(classifyScan(`${ORIGIN}/galeria`, ORIGIN).kind).toBe('external');
  });

  it('vacío y texto largo', () => {
    expect(classifyScan('', ORIGIN).kind).toBe('empty');
    expect(classifyScan(null, ORIGIN).kind).toBe('empty');
    const long = classifyScan('x'.repeat(5000), ORIGIN);
    expect(long.kind).toBe('text');
    expect(long.kind === 'text' && long.text.length).toBe(2048);
  });
});

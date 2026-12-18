import {
  formatNumber,
  getLocalDateString,
  parseStrictDecimal,
  parseStrictInteger,
} from '@/utils/format';

describe('format utils', () => {
  it('valida decimales con punto y coma', () => {
    expect(parseStrictDecimal('72,5')).toEqual({ valid: true, value: 72.5 });
    expect(parseStrictDecimal('12.34')).toEqual({ valid: true, value: 12.34 });
    expect(parseStrictDecimal('abc').valid).toBe(false);
    expect(parseStrictDecimal('-4').valid).toBe(false);
  });

  it('valida enteros estrictos', () => {
    expect(parseStrictInteger('2500')).toEqual({ valid: true, value: 2500 });
    expect(parseStrictInteger('12.5').valid).toBe(false);
  });

  it('formatea fechas locales y números', () => {
    expect(getLocalDateString(new Date(2026, 11, 17))).toBe('2026-12-17');
    expect(formatNumber(1500)).toBeTruthy();
  });
});

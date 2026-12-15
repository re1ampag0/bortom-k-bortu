import { describe, expect, it } from 'vitest';
import { lookFromUrl } from '../src/ui/look/look';

describe('look switch (?look=v3)', () => {
  it('reads the address', () => {
    expect(lookFromUrl('?look=v3')).toBe('v3');
    expect(lookFromUrl('?speed=fast&look=v3')).toBe('v3');
    expect(lookFromUrl('?look=classic')).toBe('classic');
    expect(lookFromUrl('?look=old')).toBe('classic');
  });
  it('leaves the choice to the setting when the address is silent or unknown', () => {
    expect(lookFromUrl('')).toBeNull();
    expect(lookFromUrl('?look=chart')).toBeNull();
  });
});

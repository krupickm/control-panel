import { parseOptions, serializeOptions } from './DropdownOptionsEditor';

describe('parseOptions', () => {
  it('parses key,name lines', () => {
    expect(parseOptions('on,On\noff,Off')).toEqual([
      { value: 'on', label: 'On' },
      { value: 'off', label: 'Off' },
    ]);
  });

  it('uses key as label when no comma', () => {
    expect(parseOptions('ON')).toEqual([{ value: 'ON', label: 'ON' }]);
  });

  it('skips blank lines and trims whitespace', () => {
    expect(parseOptions('\n  a , A \n   \n,x\n')).toEqual([{ value: 'a', label: 'A' }]);
  });

  it('splits on the first comma only', () => {
    expect(parseOptions('k,a, b')).toEqual([{ value: 'k', label: 'a, b' }]);
  });
});

describe('serializeOptions', () => {
  it('round-trips, emitting one token when label equals value', () => {
    const x = [
      { value: 'on', label: 'On' },
      { value: 'auto', label: 'auto' },
      { value: 'k', label: 'a, b' },
    ];
    expect(serializeOptions(x)).toBe('on,On\nauto\nk,a, b');
    expect(parseOptions(serializeOptions(x))).toEqual(x);
  });
});

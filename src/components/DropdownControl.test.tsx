import React from 'react';
import { render } from '@testing-library/react';
import { DropdownControl, dropdownView } from './DropdownControl';
import { ControlOptions } from '../types';

const opts = [
  { label: 'A', value: 'a' },
  { label: 'B', value: 'b' },
];

describe('dropdownView', () => {
  it('known value: no synthetic option', () => {
    expect(dropdownView('a', opts)).toEqual({ value: 'a', options: opts, unknown: false });
  });
  it('unknown value: synthetic option appended', () => {
    const v = dropdownView('zzz', opts);
    expect(v.unknown).toBe(true);
    expect(v.options).toEqual([...opts, { label: 'zzz (unknown)', value: 'zzz' }]);
  });
});

describe('DropdownControl', () => {
  it('renders', () => {
    const options = { dropdown: { options: opts } } as ControlOptions;
    const { container } = render(<DropdownControl options={options} value="a" disabled={false} onSend={jest.fn()} />);
    expect(container.firstChild).not.toBeNull();
  });
});

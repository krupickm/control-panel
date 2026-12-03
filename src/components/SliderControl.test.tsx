import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { SliderControl, clampToRange, parseRange } from './SliderControl';
import { ControlOptions } from '../types';

describe('clampToRange', () => {
  it('clamps below, above and passes inside', () => {
    expect(clampToRange(-5, 0, 10)).toBe(0);
    expect(clampToRange(15, 0, 10)).toBe(10);
    expect(clampToRange(2.5, 0, 10)).toBe(2.5);
    expect(String(clampToRange(2.5, 0, 10))).toBe('2.5');
  });
});

describe('parseRange', () => {
  it('falls back on NaN', () => {
    expect(parseRange({ min: 'a', max: '5', step: '1', numericText: false })).toEqual({ min: 0, max: 100, step: 1 });
    expect(parseRange({ min: '1', max: '5', step: '0.5', numericText: false })).toEqual({ min: 1, max: 5, step: 0.5 });
  });
});

describe('SliderControl', () => {
  it('renders', () => {
    const options = { range: { min: '0', max: '10', step: '1', numericText: false } } as ControlOptions;
    const { container } = render(<SliderControl options={options} value={5} disabled={false} onSend={jest.fn()} />);
    expect(container.firstChild).not.toBeNull();
  });

  it('sends the typed value on Enter, not only on blur', () => {
    const options = { range: { min: '0', max: '10', step: '1', numericText: false } } as ControlOptions;
    const onSend = jest.fn();
    render(<SliderControl options={options} value={5} disabled={false} onSend={onSend} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    input.focus();
    fireEvent.change(input, { target: { value: '7' } });
    expect(onSend).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSend).toHaveBeenCalledWith('7');
  });
});

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { TextControl, textPayload } from './TextControl';
import { ControlOptions } from '../types';

const num = { numericText: true, min: 0, max: 10 };

describe('textPayload', () => {
  it('passes plain text', () => {
    expect(textPayload('hello', { numericText: false, min: 0, max: 1 })).toEqual({ ok: true, payload: 'hello' });
  });
  it('passes in-range numeric text', () => {
    expect(textPayload('5', num)).toEqual({ ok: true, payload: '5' });
  });
  it('blocks out-of-range and non-numeric', () => {
    expect(textPayload('11', num)).toEqual({ ok: false });
    expect(textPayload('abc', num)).toEqual({ ok: false });
    expect(textPayload('', num)).toEqual({ ok: false });
  });
});

describe('TextControl', () => {
  const options = { range: { min: '0', max: '10', step: '1', numericText: false } } as ControlOptions;

  it('sends the typed text', () => {
    const onSend = jest.fn();
    render(<TextControl options={options} value="old" disabled={false} onSend={onSend} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'new' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSend).toHaveBeenCalledWith('new');
  });

  it('uses the configured button label', () => {
    const o = { ...options, text: { buttonLabel: 'Set' } } as ControlOptions;
    render(<TextControl options={o} value="" disabled={false} onSend={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Set' })).toBeInTheDocument();
  });

  it('blocks invalid numeric text and shows a hint', () => {
    const onSend = jest.fn();
    const o = { range: { ...options.range, numericText: true } } as ControlOptions;
    render(<TextControl options={o} value="" disabled={false} onSend={onSend} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '99' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSend).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});

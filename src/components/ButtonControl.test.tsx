import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ButtonControl } from './ButtonControl';
import { ControlOptions } from '../types';

const options = { label: 'Go', button: { payload: 'PING' } } as ControlOptions;

describe('ButtonControl', () => {
  it('sends the configured payload on click', () => {
    const onSend = jest.fn();
    render(<ButtonControl options={options} value={undefined} disabled={false} onSend={onSend} />);
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onSend).toHaveBeenCalledWith('PING');
  });

  it('falls back to "Send" when label is empty', () => {
    render(<ButtonControl options={{ ...options, label: '' }} value={undefined} disabled={false} onSend={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument();
  });
});

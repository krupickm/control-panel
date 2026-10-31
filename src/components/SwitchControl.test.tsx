import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { SwitchControl } from './SwitchControl';
import { ControlOptions } from '../types';

const options = { switch: { onValue: 'ON', offValue: 'OFF' } } as ControlOptions;

function toggle(value: unknown) {
  const onSend = jest.fn();
  render(<SwitchControl options={options} value={value} disabled={false} onSend={onSend} />);
  fireEvent.click(screen.getByRole('switch'));
  return onSend;
}

describe('SwitchControl', () => {
  it('sends onValue when read state is off', () => {
    expect(toggle('OFF')).toHaveBeenCalledWith('ON');
  });
  it('sends offValue when read state is on', () => {
    expect(toggle('ON')).toHaveBeenCalledWith('OFF');
  });
  it('sends offValue when read state is unknown', () => {
    expect(toggle('mystery')).toHaveBeenCalledWith('OFF');
  });
});

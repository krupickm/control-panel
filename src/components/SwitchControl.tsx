import React from 'react';
import { Switch } from '@grafana/ui';
import { ModeControlProps } from '../types';

export const SwitchControl: React.FC<ModeControlProps> = ({ options, value, disabled, onSend }) => {
  const { onValue, offValue } = options.switch;
  const current = String(value);
  const isOn = current === onValue;
  // Send the target state, never "flip whatever is shown"; unknown -> off.
  const onToggle = () => onSend(isOn ? offValue : current === offValue ? onValue : offValue);
  return <Switch value={isOn} disabled={disabled} onChange={onToggle} />;
};

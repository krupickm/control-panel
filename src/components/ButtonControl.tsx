import React from 'react';
import { Button } from '@grafana/ui';
import { ModeControlProps } from '../types';

export const ButtonControl: React.FC<ModeControlProps> = ({ options, disabled, onSend }) => (
  <Button disabled={disabled} onClick={() => onSend(options.button.payload)}>
    {options.label || 'Send'}
  </Button>
);

import React from 'react';
import { Combobox } from '@grafana/ui';
import { ModeControlProps } from '../types';

type Opt = { label: string; value: string };

export function dropdownView(value: unknown, opts: Opt[]): { value: string; options: Opt[]; unknown: boolean } {
  const v = String(value);
  if (value === undefined || value === null || opts.some((o) => o.value === v)) {
    return { value: v, options: opts, unknown: false };
  }
  // Synthetic option only so Combobox can display the unmatched read value.
  return { value: v, options: [...opts, { label: `${v} (unknown)`, value: v }], unknown: true };
}

export const DropdownControl: React.FC<ModeControlProps> = ({ options, value, disabled, onSend }) => {
  const view = dropdownView(value, options.dropdown.options);
  const syntheticValue = view.unknown ? view.value : undefined;
  return (
    <Combobox
      options={view.options}
      value={value === undefined || value === null ? null : view.value}
      disabled={disabled}
      onChange={(o) => o.value !== syntheticValue && onSend(String(o.value))}
    />
  );
};

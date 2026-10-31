import React from 'react';
import { StandardEditorProps } from '@grafana/data';
import { TextArea } from '@grafana/ui';

type Option = { label: string; value: string };

export function parseOptions(text: string): Option[] {
  const out: Option[] = [];
  for (const line of text.split('\n')) {
    if (line.trim() === '') {
      continue;
    }
    const i = line.indexOf(',');
    const key = (i < 0 ? line : line.slice(0, i)).trim();
    if (key === '') {
      continue;
    }
    const name = i < 0 ? key : line.slice(i + 1).trim();
    out.push({ value: key, label: name });
  }
  return out;
}

export function serializeOptions(opts: Option[]): string {
  return opts.map((o) => (o.label === o.value ? o.value : `${o.value},${o.label}`)).join('\n');
}

export function DropdownOptionsEditor({ value, onChange }: StandardEditorProps<Option[]>) {
  return (
    <TextArea
      rows={5}
      defaultValue={serializeOptions(value ?? [])}
      placeholder={'One option per line: key,name\nkey = sent on the wire, name = shown'}
      onChange={(e) => onChange(parseOptions(e.currentTarget.value))}
    />
  );
}

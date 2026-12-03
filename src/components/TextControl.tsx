import React, { useState } from 'react';
import { Button, Input, useStyles2 } from '@grafana/ui';
import { getStyles } from '../styles';
import { ModeControlProps } from '../types';
import { parseRange } from './SliderControl';

export function textPayload(
  raw: string,
  cfg: { numericText: boolean; min: number; max: number }
): { ok: true; payload: string } | { ok: false } {
  if (cfg.numericText) {
    const n = Number(raw);
    if (raw.trim() === '' || !Number.isFinite(n) || n < cfg.min || n > cfg.max) {
      return { ok: false };
    }
  }
  return { ok: true, payload: raw };
}

export const TextControl: React.FC<ModeControlProps> = ({ options, value, disabled, onSend }) => {
  const styles = useStyles2(getStyles);
  const [text, setText] = useState(String(value ?? ''));
  const [invalid, setInvalid] = useState(false);
  const { min, max } = parseRange(options.range);
  const { numericText } = options.range;

  const send = () => {
    const r = textPayload(text, { numericText, min, max });
    setInvalid(!r.ok);
    if (r.ok) {
      onSend(r.payload);
    }
  };

  return (
    <div className={styles.textRow}>
      <Input
        value={text}
        disabled={disabled}
        invalid={invalid}
        onChange={(e) => setText(e.currentTarget.value)}
        onKeyDown={(e) => e.key === 'Enter' && send()}
      />
      <Button disabled={disabled} onClick={send}>
        {options.text?.buttonLabel || 'Send'}
      </Button>
      {invalid && (
        <span role="alert">
          Enter a number between {min} and {max}
        </span>
      )}
    </div>
  );
};

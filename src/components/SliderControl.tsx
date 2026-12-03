import React from 'react';
import { Slider } from '@grafana/ui';
import { ControlOptions, ModeControlProps } from '../types';

export function clampToRange(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function parseRange(range: ControlOptions['range']): { min: number; max: number; step: number } {
  const min = Number(range.min);
  const max = Number(range.max);
  const step = Number(range.step);
  if (Number.isNaN(min) || Number.isNaN(max) || Number.isNaN(step)) {
    return { min: 0, max: 100, step: 1 };
  }
  return { min, max, step };
}

export const SliderControl: React.FC<ModeControlProps> = ({ options, value, disabled, onSend }) => {
  const { min, max, step } = parseRange(options.range);
  const n = Number(value);
  const shown = value !== undefined && value !== null && Number.isFinite(n) ? clampToRange(n, min, max) : min;
  // Send only on release, not while dragging.
  const onRelease = (released?: number) => {
    if (released !== undefined) {
      onSend(String(clampToRange(released, min, max)));
    }
  };
  // Slider's number field commits only on blur; Enter blurs it so keyboard entry commits too.
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
      e.target.blur();
    }
  };
  return (
    <div onKeyDown={onKeyDown}>
      <Slider min={min} max={max} step={step} value={shown} included={false} onAfterChange={onRelease} />
    </div>
  );
};

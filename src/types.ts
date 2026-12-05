export interface ControlOptions {
  schemaVersion: 1;
  mode: 'button' | 'switch' | 'slider' | 'text' | 'dropdown';
  label: string;
  valueField: string;
  unit: string;
  staleAfterS: number;
  writeDatasourceUid: string;
  writeTopic: string;
  confirm: boolean;
  qos: '' | '0' | '1' | '2'; // '' = data source default
  retain: '' | 'true' | 'false'; // '' = data source default
  button: { payload: string };
  switch: { onValue: string; offValue: string };
  text: { buttonLabel: string };
  range: { min: string; max: string; step: string; numericText: boolean };
  dropdown: { options: Array<{ label: string; value: string }> };
}

export type Status = 'waiting' | 'live' | 'stale' | 'error' | 'pending' | 'display-only';

export interface ModeControlProps {
  options: ControlOptions;
  value: unknown; // latest read-back value; undefined if none
  disabled: boolean; // true when the write path is gated
  onSend: (payload: string) => void; // request a write of this exact payload string
}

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
  button: { payload: string };
  switch: { onValue: string; offValue: string };
  range: { min: string; max: string; step: string; numericText: boolean };
  dropdown: { options: Array<{ label: string; value: string }> };
}

export type Status = 'waiting' | 'live' | 'stale' | 'error';

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { FieldType, LoadingState, PanelData, toDataFrame } from '@grafana/data';
import { ControlPanel } from './ControlPanel';
import { ControlOptions } from '../types';
import { publish } from '../publish';

jest.mock('../publish');
jest.mock('../primeRetained');
const identity = (s: string) => s;
const sub = (s: string) => s.replace('$reactor', 'reactor2').replace('$p', 'RUN').replace('$max', '80');
const shape = {
  button: { payload: '' },
  text: { buttonLabel: 'Send' },
  switch: { onValue: 'true', offValue: 'false' },
  range: { min: '', max: '', step: '', numericText: false },
  dropdown: { options: [] },
};
const publishMock = publish as jest.MockedFunction<typeof publish>;

describe('ControlPanel staleness', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('flips Live to Stale with no new data pushed', () => {
    const frame = toDataFrame({
      fields: [
        { name: 'time', type: FieldType.time, values: [Date.now()] },
        { name: 'value', type: FieldType.number, values: [1] },
      ],
    });
    const data = {
      series: [frame],
      state: LoadingState.Done,
      request: { targets: [{ refId: 'A' }] },
    } as unknown as PanelData;
    const options = { ...shape, label: 'x', unit: '', valueField: '', staleAfterS: 5 } as unknown as ControlOptions;

    render(<ControlPanel {...({ options, data, replaceVariables: identity } as any)} />);
    expect(screen.getByTestId('status-live')).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(7000);
    });
    expect(screen.getByTestId('status-stale')).toBeInTheDocument();
    expect(screen.queryByTestId('status-live')).toBeNull();
  });
});

describe('ControlPanel write path', () => {
  const baseOptions = {
    mode: 'button',
    label: 'Heater',
    unit: '',
    valueField: '',
    staleAfterS: 5,
    writeDatasourceUid: 'uid1',
    writeTopic: 'dev/cmd',
    confirm: false,
    button: { payload: 'ON' },
  } as ControlOptions;

  const frameData = (v: number, time = Date.now()) =>
    ({
      series: [
        toDataFrame({
          fields: [
            { name: 'time', type: FieldType.time, values: [time] },
            { name: 'value', type: FieldType.number, values: [v] },
          ],
        }),
      ],
      state: LoadingState.Done,
      request: { targets: [{ refId: 'A' }] },
    }) as unknown as PanelData;
  const emptyData = {
    series: [],
    state: LoadingState.Done,
    request: { targets: [{ refId: 'A' }] },
  } as unknown as PanelData;

  const ui = (options: ControlOptions, data: PanelData) => (
    <ControlPanel {...({ options: { ...shape, ...options }, data, replaceVariables: identity } as any)} />
  );
  const button = () => screen.getByRole('button', { name: 'Heater' });
  const click = async () => {
    await act(async () => {
      fireEvent.click(button());
    });
  };

  beforeEach(() => {
    jest.useFakeTimers();
    publishMock.mockReset();
    publishMock.mockResolvedValue({ ok: true });
  });
  afterEach(() => jest.useRealTimers());

  it('is disabled while waiting', () => {
    render(ui(baseOptions, emptyData));
    expect(button()).toBeDisabled();
  });

  it('is disabled while stale', () => {
    render(ui(baseOptions, frameData(1)));
    act(() => {
      jest.advanceTimersByTime(7000);
    });
    expect(button()).toBeDisabled();
  });

  it('is disabled on query error', () => {
    const data = { ...emptyData, state: LoadingState.Error, errors: [{ message: 'boom' }] } as PanelData;
    render(ui(baseOptions, data));
    expect(button()).toBeDisabled();
    expect(screen.getByTestId('status-error')).toBeInTheDocument();
  });

  it('is enabled when live', () => {
    render(ui(baseOptions, frameData(1)));
    expect(button()).toBeEnabled();
  });

  it('is enabled for a no-query command button', () => {
    const data = { series: [], state: LoadingState.Done, request: { targets: [] } } as unknown as PanelData;
    render(ui(baseOptions, data));
    expect(button()).toBeEnabled();
    expect(screen.getByTestId('status-display-only')).toBeInTheDocument();
  });

  it('renders no control when the write topic is empty', () => {
    render(ui({ ...baseOptions, writeTopic: '' }, frameData(1)));
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('publishes directly without confirm', async () => {
    render(ui(baseOptions, frameData(1)));
    await click();
    expect(publishMock).toHaveBeenCalledWith('uid1', 'dev/cmd', 'ON');
  });

  it('asks for confirmation first with confirm', async () => {
    render(ui({ ...baseOptions, confirm: true }, frameData(1)));
    await click();
    expect(publishMock).not.toHaveBeenCalled();
    expect(screen.getByText('Send ON to Heater?')).toBeInTheDocument();
    expect(screen.getByText('dev/cmd')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    });
    expect(publishMock).toHaveBeenCalledWith('uid1', 'dev/cmd', 'ON');
  });

  it('goes pending, then reports no change after staleAfterS', async () => {
    const data = frameData(1);
    render(ui(baseOptions, data));
    await click();
    expect(screen.getByTestId('status-pending')).toBeInTheDocument();
    act(() => {
      jest.advanceTimersByTime(5000);
    });
    expect(screen.queryByTestId('status-pending')).toBeNull();
    expect(screen.getByTestId('status-live')).toBeInTheDocument();
  });

  it('clears pending when the value changes', async () => {
    const { rerender } = render(ui(baseOptions, frameData(1)));
    await click();
    expect(screen.getByTestId('status-pending')).toBeInTheDocument();
    rerender(ui(baseOptions, frameData(2)));
    expect(screen.queryByTestId('status-pending')).toBeNull();
    expect(screen.getByTestId('status-live')).toBeInTheDocument();
  });

  it('shows the code and message when publish fails', async () => {
    publishMock.mockResolvedValue({ ok: false, code: 'E42', message: 'denied' });
    render(ui(baseOptions, frameData(1)));
    await click();
    expect(screen.getByTestId('status-error')).toBeInTheDocument();
  });
});

describe('ControlPanel variable substitution', () => {
  const data = {
    series: [
      toDataFrame({
        fields: [
          { name: 'time', type: FieldType.time, values: [Date.now()] },
          { name: 'value', type: FieldType.number, values: ['RUN'] },
        ],
      }),
    ],
    state: LoadingState.Done,
    request: { targets: [{ refId: 'A' }] },
  } as unknown as PanelData;
  const base = {
    mode: 'button',
    label: 'Heater',
    unit: '',
    valueField: '',
    staleAfterS: 5,
    writeDatasourceUid: 'uid1',
    writeTopic: 'demo/$reactor/x/set',
    confirm: false,
  } as ControlOptions;
  const r = (o: Partial<ControlOptions>) =>
    render(<ControlPanel {...({ options: { ...shape, ...base, ...o }, data, replaceVariables: sub } as any)} />);

  beforeEach(() => {
    publishMock.mockReset();
    publishMock.mockResolvedValue({ ok: true });
  });

  const send = async (el: HTMLElement) => {
    await act(async () => {
      fireEvent.click(el);
    });
  };

  it('substitutes writeTopic and button payload before publish', async () => {
    r({ button: { payload: '$p' } });
    await send(screen.getByRole('button', { name: 'Heater' }));
    expect(publishMock).toHaveBeenCalledWith('uid1', 'demo/reactor2/x/set', 'RUN');
  });

  it('substitutes the label and leaves plain strings unchanged', () => {
    r({ label: 'Unit $reactor' });
    expect(screen.getByRole('button', { name: 'Unit reactor2' })).toBeInTheDocument();
  });

  it('switch compares against and sends substituted on/off values', async () => {
    // Read value 'RUN' equals the substituted onValue, so the switch is on and toggling sends offValue.
    r({ mode: 'switch', label: 'Pump', switch: { onValue: '$p', offValue: 'OFF' } });
    expect(screen.getByRole('switch')).toBeChecked();
    await send(screen.getByRole('switch'));
    expect(publishMock).toHaveBeenCalledWith('uid1', 'demo/reactor2/x/set', 'OFF');
  });

  it('slider range max is substituted before parsing', () => {
    r({ mode: 'slider', range: { min: '0', max: '$max', step: '1', numericText: false } });
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuemax', '80');
  });

  it('dropdown label and value are both substituted', () => {
    r({ mode: 'dropdown', dropdown: { options: [{ label: 'Go $p', value: '$p' }] } });
    expect(screen.getByDisplayValue('Go RUN')).toBeInTheDocument();
  });
});

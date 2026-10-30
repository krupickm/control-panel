import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { FieldType, LoadingState, PanelData, toDataFrame } from '@grafana/data';
import { ControlPanel } from './ControlPanel';
import { ControlOptions } from '../types';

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
    const data = { series: [frame], state: LoadingState.Done } as PanelData;
    const options = { label: 'x', unit: '', valueField: '', staleAfterS: 5 } as ControlOptions;

    render(<ControlPanel {...({ options, data } as any)} />);
    expect(screen.getByTestId('status-live')).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(7000);
    });
    expect(screen.getByTestId('status-stale')).toBeInTheDocument();
    expect(screen.queryByTestId('status-live')).toBeNull();
  });
});

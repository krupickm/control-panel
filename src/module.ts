import { PanelPlugin } from '@grafana/data';
import { ControlOptions } from './types';
import { ControlPanel } from './components/ControlPanel';

export const plugin = new PanelPlugin<ControlOptions>(ControlPanel).setPanelOptions((builder) => {
  return builder
    .addRadio({
      path: 'mode',
      name: 'Mode',
      defaultValue: 'text',
      settings: {
        options: [
          { value: 'button', label: 'Button' },
          { value: 'switch', label: 'Switch' },
          { value: 'slider', label: 'Slider' },
          { value: 'text', label: 'Text' },
          { value: 'dropdown', label: 'Dropdown' },
        ],
      },
    })
    .addTextInput({ path: 'label', name: 'Label', defaultValue: '' })
    .addTextInput({
      path: 'valueField',
      name: 'Value field',
      description: 'Field in the query result; empty = first non-time field',
      defaultValue: '',
    })
    .addTextInput({ path: 'unit', name: 'Unit', defaultValue: '' })
    .addNumberInput({ path: 'staleAfterS', name: 'Stale after (s)', defaultValue: 30 });
});

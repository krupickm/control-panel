import { PanelPlugin } from '@grafana/data';
import { ControlOptions } from './types';
import { ControlPanel } from './components/ControlPanel';
import { migrateControlPanelOptions } from './migrations';
import { DropdownOptionsEditor } from './components/DropdownOptionsEditor';

export const plugin = new PanelPlugin<ControlOptions>(ControlPanel)
  .setMigrationHandler(migrateControlPanelOptions)
  .setPanelOptions((builder) => {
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
      .addNumberInput({ path: 'staleAfterS', name: 'Stale after (s)', defaultValue: 30 })
      .addTextInput({
        path: 'writeTopic',
        name: 'Write topic',
        description: 'empty = display only',
        defaultValue: '',
        category: ['Write'],
      })
      .addTextInput({
        path: 'writeDatasourceUid',
        name: 'Write data source UID',
        defaultValue: 'mqtt-write',
        category: ['Write'],
      })
      .addBooleanSwitch({ path: 'confirm', name: 'Confirm before write', defaultValue: true, category: ['Write'] })
      .addRadio({
        path: 'qos',
        name: 'QoS',
        defaultValue: '',
        category: ['Write'],
        settings: {
          options: [
            { value: '', label: 'Default' },
            { value: '0', label: '0' },
            { value: '1', label: '1' },
            { value: '2', label: '2' },
          ],
        },
      })
      .addRadio({
        path: 'retain',
        name: 'Retain',
        description: 'Actions (one-shot commands) should not be retained',
        defaultValue: '',
        category: ['Write'],
        settings: {
          options: [
            { value: '', label: 'Default' },
            { value: 'true', label: 'Yes' },
            { value: 'false', label: 'No' },
          ],
        },
      })
      .addTextInput({
        path: 'button.payload',
        name: 'Payload',
        defaultValue: '',
        category: ['Button'],
        showIf: (o) => o.mode === 'button',
      })
      .addTextInput({
        path: 'switch.onValue',
        name: 'On value',
        defaultValue: 'true',
        category: ['Switch'],
        showIf: (o) => o.mode === 'switch',
      })
      .addTextInput({
        path: 'switch.offValue',
        name: 'Off value',
        defaultValue: 'false',
        category: ['Switch'],
        showIf: (o) => o.mode === 'switch',
      })
      .addTextInput({
        path: 'text.buttonLabel',
        name: 'Button label',
        defaultValue: 'Send',
        category: ['Text'],
        showIf: (o) => o.mode === 'text',
      })
      .addTextInput({
        path: 'range.min',
        name: 'Min',
        defaultValue: '',
        category: ['Range'],
        showIf: (o) => o.mode === 'slider' || o.mode === 'text',
      })
      .addTextInput({
        path: 'range.max',
        name: 'Max',
        defaultValue: '',
        category: ['Range'],
        showIf: (o) => o.mode === 'slider' || o.mode === 'text',
      })
      .addTextInput({
        path: 'range.step',
        name: 'Step',
        defaultValue: '',
        category: ['Range'],
        showIf: (o) => o.mode === 'slider' || o.mode === 'text',
      })
      .addBooleanSwitch({
        path: 'range.numericText',
        name: 'Numeric input',
        defaultValue: false,
        category: ['Range'],
        showIf: (o) => o.mode === 'text',
      })
      .addCustomEditor({
        id: 'dropdown.options',
        path: 'dropdown.options',
        name: 'Options',
        editor: DropdownOptionsEditor,
        defaultValue: [],
        category: ['Dropdown'],
        showIf: (o) => o.mode === 'dropdown',
      });
  });

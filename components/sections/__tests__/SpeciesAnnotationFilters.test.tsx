// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { render } from '@testing-library/react-native';
import React from 'react';
import { SpeciesAnnotationFilters } from '../SpeciesAnnotationFilters';

const mockSelects: Record<string, any> = {};
jest.mock('@/components/inputs/SelectField', () => ({
  SelectField: (props: any) => {
    mockSelects[props.label] = props;
    return null;
  },
}));

const counts = {
  sex: { male: 5, female: 1200 },
  evidence: { track: 3 },
  colour: { red: 1 },
};

const show = (selected: string | null, onChange = jest.fn()) => {
  Object.keys(mockSelects).forEach((label) => delete mockSelects[label]);
  render(
    <SpeciesAnnotationFilters
      selected={selected}
      onChange={onChange}
      counts={counts}
    />,
  );
  return onChange;
};

describe('SpeciesAnnotationFilters', () => {
  it('has a select per annotation that observations have', () => {
    show(null);
    expect(Object.keys(mockSelects)).toEqual(['Sex', 'Evidence']);
    expect(mockSelects.Sex.options.map((o: any) => o.value)).toEqual([
      '',
      'female',
      'male',
    ]);
    expect(mockSelects.Sex.options[1].label).toMatch(/^Female \(1.?200\)$/);
  });

  it('combines and clears choices', () => {
    const onChange = show('evidence:track');
    expect(mockSelects.Evidence.value).toBe('track');
    mockSelects.Sex.onValueChange('female');
    expect(onChange).toHaveBeenLastCalledWith('sex:female|evidence:track');
    mockSelects.Evidence.onValueChange('');
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('keeps a choice that nothing has any more', () => {
    show('vitality:dead');
    expect(mockSelects['Alive or dead'].options).toEqual([
      { label: 'All', value: '' },
      { label: 'Dead (0)', value: 'dead' },
    ]);
  });

  it('shows nothing without annotations', () => {
    const { toJSON } = render(
      <SpeciesAnnotationFilters
        selected={null}
        onChange={jest.fn()}
        counts={{}}
      />,
    );
    expect(toJSON()).toBeNull();
  });
});

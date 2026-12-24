// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { SelectField } from '@/components/inputs/SelectField';
import { ThemedText } from '@/components/text/ThemedText';
import { Size } from '@/constants/theme';
import {
  ANNOTATIONS,
  parseAnnotationFilter,
  withAnnotation,
} from '@/data/annotations';
import type { AnnotationCounts } from '@/data/types';
import React from 'react';
import { StyleSheet, View } from 'react-native';

type SpeciesAnnotationFiltersProps = {
  /** See data/annotations.ts for the format. */
  selected: string | null;
  onChange: (value: string | null) => void;
  counts: AnnotationCounts | null;
  disabled?: boolean;
};

const capitalize = (text: string) =>
  `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** An animal's counterpart of SpeciesObservationFilters. */
export function SpeciesAnnotationFilters({
  selected,
  onChange,
  counts,
  disabled = false,
}: SpeciesAnnotationFiltersProps) {
  const chosen = parseAnnotationFilter(selected);
  const shown = ANNOTATIONS.filter(
    ({ name }) => chosen[name] || Object.keys(counts?.[name] ?? {}).length > 0,
  );
  if (shown.length === 0) return null;

  return (
    <View style={styles.container}>
      <ThemedText variant='subheading'>Annotations</ThemedText>
      {shown.map(({ name, label }) => {
        const found = Object.entries(counts?.[name] ?? {});
        // The other choices can leave none of the chosen value.
        if (chosen[name] && !found.some(([value]) => value === chosen[name])) {
          found.push([chosen[name], 0]);
        }
        return (
          <SelectField
            key={name}
            label={label}
            placeholder='Select'
            options={[
              { label: 'All', value: '' },
              ...found
                .sort((a, b) => b[1] - a[1])
                .map(([value, count]) => ({
                  label: `${capitalize(value)} (${count.toLocaleString()})`,
                  value,
                })),
            ]}
            value={chosen[name] ?? ''}
            onValueChange={(value) =>
              onChange(withAnnotation(selected, name, value))
            }
            disabled={disabled}
          />
        );
      })}
    </View>
  );
}

export default SpeciesAnnotationFilters;

const styles = StyleSheet.create({
  container: {
    gap: Size.space.text.paragraph,
  },
});

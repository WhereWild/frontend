// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// Temporary debug page: every trial of one task in the study's fixed list, in
// any of the four conditions. One trial at a time (browsers cap the number of
// live WebGL maps). `?task=single|compare|impression` picks the starting task.

import { Button, PageScrollContainer } from '@/components';
import { PageSurface } from '@/components/PageSurface';
import { ThemedText } from '@/components/text/ThemedText';
import { StudyMap } from '@/components/sections/StudyMap';
import {
  schemeFor,
  STUDY_CONDITIONS,
  type StudyCondition,
} from '@/components/sections/studyDesign';
import { fixedTaskTrials } from '@/components/sections/studySession';
import type { StudyTask, StudyTrial } from '@/components/sections/studyTrials';
import { getStudyVariable } from '@/components/sections/studyVariables';
import { fetchEnvironmentVariables } from '@/data/api';
import type { EnvironmentVariableDefinition } from '@/data/types';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import React from 'react';

const TRIALS_PER_BLOCK = 16;
const MAP_HEIGHT = 480;
const TASKS: { value: StudyTask; label: string }[] = [
  { value: 'compare', label: 'Comparison' },
  { value: 'single', label: 'Single species (highest/lowest)' },
  { value: 'impression', label: 'Impression (prefers low or high)' },
];
const label = (c: StudyCondition) => `${c.colormap} + ${c.bounds}`;
const fmt = (n: unknown) => (typeof n === 'number' ? n.toFixed(2) : '?');

const describe = (trial: Pick<StudyTrial, 'question' | 'design'>) => {
  const q = trial.question;
  const d = trial.design as Record<string, unknown>;
  if (q.kind === 'compare') {
    const rel = d.relativeMean as unknown[] | undefined;
    return `Higher: Map ${q.higherIndex === 0 ? 'A' : 'B'}. Means A ${fmt(q.means[0])}, B ${fmt(q.means[1])}. Relative mean A ${fmt(rel?.[0])}, B ${fmt(rel?.[1])}. Adversarial score ${fmt(d.adversarialScore)} (${String(d.adversarialLevel)}, threshold ${fmt(d.adversarialThreshold)}).`;
  }
  if (q.kind === 'extreme') {
    return `Find the ${q.target}. Spread ${fmt(d.spread)}, entropy quartile ${String(d.entropyQuartile)}.`;
  }
  return `Prefers: ${q.prefers}. Mean percentile ${fmt(q.meanPercentile)}, species mean ${fmt(d.speciesMean)}, relative mean ${fmt(d.relativeMean)}. Adversarial score ${fmt(d.adversarialScore)} (${String(d.adversarialLevel)}).`;
};

// Positive adversarial score = the observed-bounds colors point to the wrong
// answer; negative = they point to the right one.
const agreement = (design: Record<string, unknown>) => {
  const score = design.adversarialScore;
  if (typeof score !== 'number') return null;
  return score > 0
    ? 'Adversarial bias DISAGREES with the ground truth.'
    : score < 0
      ? 'Adversarial bias agrees with the ground truth.'
      : 'Adversarial bias is neutral.';
};

export default function StudyPairsPage() {
  const params = useLocalSearchParams<{ task?: string }>();
  const [task, setTask] = React.useState<StudyTask>(
    TASKS.find((t) => t.value === params.task)?.value ?? 'compare',
  );
  const trials = React.useMemo(
    () => fixedTaskTrials(TRIALS_PER_BLOCK, task),
    [task],
  );
  const [index, setIndex] = React.useState(0);
  // Both maps of a pair stay covered until both are ready.
  const [readyIds, setReadyIds] = React.useState<ReadonlySet<string>>(
    () => new Set(),
  );
  // null = the trial's own (fixed-list) condition.
  const [forced, setForced] = React.useState<StudyCondition | null>(null);
  React.useEffect(() => setReadyIds(new Set()), [index, task, forced]);
  const [variables, setVariables] = React.useState<
    EnvironmentVariableDefinition[] | null
  >(null);

  React.useEffect(() => {
    fetchEnvironmentVariables({ units: 'imperial' })
      .then(setVariables)
      .catch(() => {});
  }, []);

  const trial = trials[Math.min(index, trials.length - 1)];
  const variable =
    trial && variables
      ? (variables.find((v) => v.id === trial.variableId) ?? null)
      : null;
  const condition = trial?.design.condition as StudyCondition | undefined;

  return (
    <PageSurface>
      <PageScrollContainer>
        <View style={styles.page}>
          <View style={styles.list}>
            {TASKS.map((t) => (
              <Button
                key={t.value}
                variant={t.value === task ? 'primary' : 'neutral'}
                label={t.label}
                onPress={() => {
                  setTask(t.value);
                  setIndex(0);
                }}
              />
            ))}
          </View>
          <View style={styles.list}>
            <Button
              variant={forced ? 'neutral' : 'primary'}
              label='Study condition'
              onPress={() => setForced(null)}
            />
            {STUDY_CONDITIONS.map((c) => (
              <Button
                key={label(c)}
                variant={
                  forced && label(forced) === label(c) ? 'primary' : 'neutral'
                }
                label={label(c)}
                onPress={() => setForced(c)}
              />
            ))}
          </View>
          <View style={styles.list}>
            {trials.map((t, i) => (
              <Button
                key={i}
                variant={i === index ? 'primary' : 'neutral'}
                label={`${t.variableId} ${i + 1}`}
                onPress={() => setIndex(i)}
              />
            ))}
          </View>
          {trial ? (
            <>
              <ThemedText>
                {`${getStudyVariable(trial.variableId).title}, trial ${index + 1} of ${trials.length}. ${describe(trial)} Study condition: ${condition ? label(condition) : '?'}. Showing: ${label(forced ?? condition ?? STUDY_CONDITIONS[0])}.`}
              </ThemedText>
              {agreement(trial.design) ? (
                <ThemedText>{agreement(trial.design)}</ThemedText>
              ) : null}
              <View style={styles.list}>
                <Button
                  variant='neutral'
                  label='Previous'
                  onPress={() => setIndex((i) => Math.max(0, i - 1))}
                />
                <Button
                  variant='neutral'
                  label='Next'
                  onPress={() =>
                    setIndex((i) => Math.min(trials.length - 1, i + 1))
                  }
                />
              </View>
              {variable ? (
                <View style={styles.maps}>
                  {trial.species.map((s, slot) => (
                    <View key={slot} style={styles.slot}>
                      <ThemedText>
                        {trial.species.length > 1
                          ? `Map ${slot === 0 ? 'A' : 'B'}: ${s.label}`
                          : s.label}
                      </ThemedText>
                      <StudyMap
                        taxonId={s.taxonId}
                        variable={variable}
                        units='imperial'
                        scheme={forced ? schemeFor(forced) : trial.scheme}
                        legendRange='observed'
                        viewBox={s.viewBox}
                        height={MAP_HEIGHT}
                        basemap={getStudyVariable(trial.variableId).basemap}
                        onReady={() =>
                          setReadyIds((current) =>
                            current.has(s.taxonId)
                              ? current
                              : new Set(current).add(s.taxonId),
                          )
                        }
                        hold={
                          !trial.species.every((t) => readyIds.has(t.taxonId))
                        }
                      />
                    </View>
                  ))}
                </View>
              ) : (
                <ThemedText>Loading…</ThemedText>
              )}
            </>
          ) : null}
        </View>
      </PageScrollContainer>
    </PageSurface>
  );
}

const styles = StyleSheet.create({
  page: { gap: 16, padding: 16 },
  list: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  maps: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  slot: { flex: 1, minWidth: 360, gap: 8 },
});

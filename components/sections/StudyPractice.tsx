// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Button } from '@/components';
import { StudyMap } from '@/components/sections/StudyMap';
import { schemeFor } from '@/components/sections/studyDesign';
import { STAGE_SPECIES } from '@/components/sections/studyStageData';
import {
  preferenceLabels,
  questionText,
} from '@/components/sections/studyText';
import type {
  StudyQuestion,
  StudyTask,
} from '@/components/sections/studyTrials';
import {
  getStudyVariable,
  type StudyVariableId,
} from '@/components/sections/studyVariables';
import { ThemedText } from '@/components/text/ThemedText';
import type { EnvironmentVariableDefinition } from '@/data/types';
import React from 'react';
import { StyleSheet, View } from 'react-native';

// One practice trial per task, shown on the block's explanation slide. The
// species are not in the fixed trial list (so a participant never sees them
// again), the colors are neutral with observed bounds, nothing is logged and no
// correctness is shown.
const PRACTICE_SPECIES: Record<StudyTask, string[]> = {
  single: ['7G3RQ'],
  compare: ['KLQ5', '8VBQD'],
  impression: ['VK42R'],
};
const PRACTICE_SCHEME = schemeFor({ colormap: 'neutral', bounds: 'observed' });
const PRACTICE_QUESTION: Record<StudyTask, StudyQuestion> = {
  single: { kind: 'extreme', target: 'highest' },
  compare: {
    kind: 'compare',
    higherIndex: 0,
    means: [0, 0],
    cellMeans: [0, 0],
  },
  impression: { kind: 'impression', prefers: 'high', meanPercentile: 0 },
};
const MAP_LABELS = ['Map A', 'Map B'];

type StudyPracticeProps = {
  task: StudyTask;
  /** The block's own question (its direction), so the practice trial asks the
   * same kind of thing; the comparison practice has a fixed question. */
  question?: StudyQuestion;
  variableId: StudyVariableId;
  variable: EnvironmentVariableDefinition;
  units: string;
  height: number;
};

/** A practice trial of `task` (keyed by block, so its state resets per block). */
export function StudyPractice({
  task,
  question: blockQuestion,
  variableId,
  variable,
  units,
  height,
}: StudyPracticeProps) {
  const species = PRACTICE_SPECIES[task].flatMap((id) => {
    const found = STAGE_SPECIES.find((s) => s.id === id);
    return found ? [found] : [];
  });
  const question =
    blockQuestion && task !== 'compare'
      ? blockQuestion
      : PRACTICE_QUESTION[task];
  const [selected, setSelected] = React.useState(false);
  const [answer, setAnswer] = React.useState<string | null>(null);
  const [lowLabel, highLabel] = preferenceLabels(getStudyVariable(variableId));
  // Both comparison maps stay covered until both are ready.
  const [readyIds, setReadyIds] = React.useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const markReady = React.useCallback(
    (id: string) =>
      setReadyIds((current) =>
        current.has(id) ? current : new Set(current).add(id),
      ),
    [],
  );
  const allReady = species.every((s) => readyIds.has(s.id));

  const answerWithKey = React.useCallback(
    (key: string) => {
      const lower = key.toLowerCase();
      if (lower !== 'f' && lower !== 'j') return;
      if (task === 'compare') setAnswer(lower === 'f' ? 'Map A' : 'Map B');
      else if (task === 'impression') {
        setAnswer(lower === 'f' ? lowLabel : highLabel);
      }
    },
    [task, lowLabel, highLabel],
  );
  React.useEffect(() => {
    if (task === 'single' || typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.repeat) answerWithKey(event.key);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [task, answerWithKey]);

  return (
    <View style={styles.wrap}>
      <ThemedText>Practice</ThemedText>
      <ThemedText>{questionText({ variableId, question })}</ThemedText>
      <View style={styles.maps}>
        {species.map((s, slot) => (
          <View key={s.id} style={styles.slot}>
            {task === 'compare' ? (
              <ThemedText>{MAP_LABELS[slot]}</ThemedText>
            ) : null}
            <StudyMap
              taxonId={s.id}
              variable={variable}
              units={units}
              scheme={PRACTICE_SCHEME}
              legendRange='observed'
              viewBox={s.viewBox}
              height={height}
              basemap={getStudyVariable(variableId).basemap}
              target={question.kind === 'extreme' ? question.target : undefined}
              onSelect={(selection) => setSelected(selection != null)}
              onKey={answerWithKey}
              noPopups={task === 'impression'}
              onReady={() => markReady(s.id)}
              hold={!allReady}
            />
          </View>
        ))}
      </View>
      {task === 'impression' ? (
        <View style={styles.buttons}>
          <Button
            variant='primary'
            label={`${lowLabel} (F)`}
            onPress={() => setAnswer(lowLabel)}
          />
          <Button
            variant='primary'
            label={`${highLabel} (J)`}
            onPress={() => setAnswer(highLabel)}
          />
        </View>
      ) : task === 'compare' ? (
        <ThemedText>F = Map A is higher, J = Map B is higher</ThemedText>
      ) : (
        <Button
          variant='primary'
          label='Next'
          disabled={!selected}
          onPress={() => setAnswer('your selection')}
        />
      )}
      {answer ? (
        <ThemedText>
          {`Practice answer: ${answer}. In the real task your answer is recorded and the next one appears right away.`}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', maxWidth: 960, gap: 12 },
  maps: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  slot: { flex: 1, minWidth: 280, gap: 8 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

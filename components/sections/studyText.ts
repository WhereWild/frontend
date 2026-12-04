// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// Participant-facing wording for the study: per-trial questions and the intro
// shown before each block.

import type { StudyTrial } from '@/components/sections/studyTrials';
import {
  getStudyVariable,
  type StudyVariable,
} from '@/components/sections/studyVariables';

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/** The two answer labels of the impression task, F first. */
export const preferenceLabels = (variable: StudyVariable): [string, string] => [
  capitalize(variable.preference.low),
  capitalize(variable.preference.high),
];

export const questionText = (
  trial: Pick<StudyTrial, 'variableId' | 'question'>,
): string => {
  const variable = getStudyVariable(trial.variableId);
  if (trial.question.kind === 'compare') {
    return `Which species' observations have the higher average ${variable.average}? Press F for Map A or J for Map B.`;
  }
  if (trial.question.kind === 'impression') {
    const { low, high } = variable.preference;
    return `Does this species prefer ${low} or ${high} conditions? Press F for ${capitalize(low)} or J for ${capitalize(high)}.`;
  }
  return `${variable.extremePrompt[trial.question.target]} Click that dot on the map.`;
};

export const introText = (
  trial: StudyTrial,
  variable: StudyVariable = getStudyVariable(trial.variableId),
): { heading: string; lines: string[] } => ({
  heading:
    trial.stageCount > 1
      ? `Stage ${trial.stage + 1} of ${trial.stageCount}: ${variable.title}`
      : `Part ${trial.blockIndex + 1} of ${trial.blockCount}: ${variable.title}`,
  lines:
    trial.task === 'impression' && trial.question.kind === 'impression'
      ? [
          `The map shows where one species was observed, colored by ${variable.average}.`,
          `Judging from where it was observed, decide whether the species prefers ${variable.preference.low} or ${variable.preference.high} conditions.`,
          `Press F for ${capitalize(variable.preference.low)}, J for ${capitalize(variable.preference.high)}. Answer as quickly as you can while staying accurate.`,
          `${trial.blockLength} species.`,
        ]
      : trial.task === 'compare'
        ? [
            'In this task, you will be comparing the maps of two different species at once. Each question will involve separate species.',
            `For each pair, decide which species' observations have the higher average ${variable.average}.`,
            'Press F if Map A is higher, J if Map B is higher. Answer as quickly as you can while staying accurate.',
            `You will be asked about ${trial.blockLength} pairs.`,
          ]
        : [
            trial.partIndex > 0
              ? 'This part switches the question.'
              : `The map shows where one species was observed, colored by ${variable.average}.`,
            `Each time, you will ${trial.partIndex > 0 ? 'now ' : ''}be asked to find the observation where the value is ${trial.question.kind === 'extreme' ? trial.question.target : 'highest or lowest'}. Click that dot, then press Next.`,
            `${trial.blockLength} species.`,
          ],
});

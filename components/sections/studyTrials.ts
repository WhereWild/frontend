// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { StudyScheme } from '@/components/sections/studyColors';
import type { StudyViewBox } from '@/components/sections/studyStageData';
import type { ExtremeTarget } from '@/components/sections/studyScoring';
import type { StudyVariableId } from '@/components/sections/studyVariables';

export type StudySpecies = {
  taxonId: string;
  label: string;
  viewBox: StudyViewBox;
};

export type StudyTask = 'single' | 'compare' | 'impression';

export type StudyQuestion =
  | { kind: 'extreme'; target: ExtremeTarget }
  | {
      /** "Does this species prefer <low> or <high> conditions?" Correct answer:
       * the end its mean is ranked at among the study species. */
      kind: 'impression';
      prefers: 'high' | 'low';
      /** The species' mean percentile among the study species (0-1). */
      meanPercentile: number;
    }
  | {
      kind: 'compare';
      /** Index into the trial's species of the one with the higher mean. */
      higherIndex: 0 | 1;
      /** Mean of the variable over each species' displayed observations. */
      means: [number, number];
      /** Same, averaged over occupied map cells. */
      cellMeans: [number, number];
    };

/** One trial of a session. A session is stages (one variable each, in random
 * order); each stage has three blocks (single-species, comparison and impression,
 * in random order) of equal length. */
export type StudyTrial = {
  variableId: StudyVariableId;
  /** 0-based stage (variable) and block (stage x task) positions. */
  stage: number;
  stageCount: number;
  blockIndex: number;
  blockCount: number;
  /** Position within the block (0-based) and the block's length. */
  indexInBlock: number;
  blockLength: number;
  /** A task can be split into parts asked one after the other (e.g. all the
   * 'highest' questions, then all the 'lowest'): this block is part partIndex
   * (0-based) of partCount. */
  partIndex: number;
  partCount: number;
  task: StudyTask;
  species: StudySpecies[];
  question: StudyQuestion;
  scheme: StudyScheme;
  /** Logged with the response (what the design assigned this trial). */
  design: Record<string, unknown>;
};

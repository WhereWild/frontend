// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// Builds a participant's whole study session. Stages, one per variable, run in
// random order (never interleaved). Each stage has three tasks as separate
// blocks, in random order: the single-species task (find the highest/lowest
// observation), the comparison task (which of two species has the higher
// average) and the impression task (can this species tolerate the variable's
// high or low end: yes/no, scored against the species' own extreme). Every block has TRIALS_PER_BLOCK trials, the four conditions
// (neutral/thematic colormap x observed/global bounds) used equally often, and
// no species appears twice in a session. Seeded by the participant id, so the
// whole session can be reproduced from the logged id.

import {
  schemeFor,
  seededRandom,
  shuffled,
  STUDY_CONDITIONS,
  type StudyCondition,
} from '@/components/sections/studyDesign';
import { STAGE_EXTREMES } from '@/components/sections/studyStageExtremes';
import {
  STAGE_SPECIES,
  VARIABLE_POPULATION,
  type StageSpecies,
} from '@/components/sections/studyStageData';
import type { ExtremeTarget } from '@/components/sections/studyScoring';
import type {
  StudySpecies,
  StudyTask,
  StudyTrial,
} from '@/components/sections/studyTrials';
import {
  STUDY_VARIABLES,
  type StudyVariableId,
} from '@/components/sections/studyVariables';

/** Trials per block (a multiple of 4: two per condition cell for 8). */
export const TRIALS_PER_BLOCK = 8;

/** Minimum displayed observations with a value for a species to be used. */
const MIN_VALUES = 1500;

// Comparison pairs: the means differ by DIFF_SD_MIN..DIFF_SD_MAX standard
// deviations of the species means (the "largest difference" level); the
// spreads differ by at most SPREAD_TOLERANCE x the median spread, entropy by at
// most MAX_ENTROPY_GAP and observation counts by at most MAX_N_RATIO, so only
// the mean differs; never the same genus; and the observation mean and the
// occupied-cell mean must agree on which species is higher.
const DIFF_SD_MIN = 2;
const DIFF_SD_MAX = 3;
const SPREAD_TOLERANCE = 0.25;
const MAX_ENTROPY_GAP = 0.12;
const MAX_N_RATIO = 2;
// Adversarial pairs (preferred, not required): with each species colored on its own observed range, the
// species with the LOWER mean has its observations crowded higher in its own
// range than the other has in its own, so it looks hotter/wetter/... on the
// map. relativeMean (mean's position within the species' min-max, 0..1) of the
// lower-mean species must exceed the higher-mean species' by at least this.
const ADVERSARIAL_MARGIN = 0.05;

export type SessionOptions = {
  /** Restrict to these variables (default: all, in random stage order). */
  variables?: StudyVariableId[];
  /** Restrict to these tasks (default: both, in random order per stage). */
  tasks?: StudyTask[];
  trialsPerBlock?: number;
};

const toStudySpecies = (s: StageSpecies): StudySpecies => ({
  taxonId: s.id,
  label: s.name,
  viewBox: s.viewBox,
});

type BlockTrial = Omit<
  StudyTrial,
  | 'stage'
  | 'stageCount'
  | 'blockIndex'
  | 'blockCount'
  | 'indexInBlock'
  | 'blockLength'
>;

const singleBlock = (
  variableId: StudyVariableId,
  count: number,
  random: () => number,
  used: Set<string>,
): BlockTrial[] => {
  const population = VARIABLE_POPULATION[variableId];
  // "Very wide" species for this variable: spread in the top quartile.
  const pool = STAGE_SPECIES.filter((s) => {
    const stats = s.stats[variableId];
    return (
      stats &&
      stats.nv >= MIN_VALUES &&
      stats.spread >= population.spreadP75 &&
      !used.has(s.id)
    );
  }).sort((a, b) => a.entropy - b.entropy);
  // Entropy quartiles of the pool, so spatial dispersion is evenly sampled.
  const quartiles = [0, 1, 2, 3].map((q) =>
    shuffled(
      pool.filter((_, i) => Math.floor((4 * i) / pool.length) === q),
      random,
    ),
  );
  const rounds = Math.ceil(count / 4);
  const trials: BlockTrial[] = [];
  for (let round = 0; round < rounds; round += 1) {
    const conditions = shuffled(STUDY_CONDITIONS, random);
    const targets = shuffled<ExtremeTarget>(
      ['highest', 'highest', 'lowest', 'lowest'],
      random,
    );
    quartiles.forEach((stratum, q) => {
      const species = stratum[round];
      if (!species || trials.length >= count) return;
      used.add(species.id);
      const stats = species.stats[variableId];
      trials.push({
        variableId,
        task: 'single',
        species: [toStudySpecies(species)],
        question: { kind: 'extreme', target: targets[q] },
        scheme: schemeFor(conditions[q]),
        design: {
          condition: conditions[q],
          entropy: species.entropy,
          entropyQuartile: q + 1,
          spread: stats?.spread,
          valueCount: stats?.nv,
          poolObservationCount: species.n,
          viewBox: species.viewBox,
        },
      });
    });
  }
  return shuffled(trials, random);
};

/** How adversarial a candidate pair is: the lower-mean species' relativeMean
 * minus the higher-mean species' (higher = more misleading with observed
 * bounds); null when the pair fails any of the other matching rules. */
const adversarialScore = (
  variableId: StudyVariableId,
  a: StageSpecies,
  b: StageSpecies,
): number | null => {
  const sa = a.stats[variableId];
  const sb = b.stats[variableId];
  if (!sa || !sb) return null;
  const population = VARIABLE_POPULATION[variableId];
  const diff = Math.abs(sa.mean - sb.mean);
  if (
    diff < DIFF_SD_MIN * population.sdMeans ||
    diff >= DIFF_SD_MAX * population.sdMeans
  ) {
    return null;
  }
  if (
    Math.abs(sa.spread - sb.spread) >
    SPREAD_TOLERANCE * population.spreadMedian
  ) {
    return null;
  }
  if (Math.abs(a.entropy - b.entropy) > MAX_ENTROPY_GAP) return null;
  if (Math.max(a.n, b.n) / Math.min(a.n, b.n) > MAX_N_RATIO) return null;
  if (a.name.split(' ')[0] === b.name.split(' ')[0]) return null;
  if (sa.relativeMean == null || sb.relativeMean == null) return null;
  const meanGap = sa.mean - sb.mean;
  const cellGap = sa.cellMean - sb.cellMean;
  if (
    !(meanGap * cellGap > 0 && Math.abs(cellGap) >= 0.5 * Math.abs(meanGap))
  ) {
    return null;
  }
  const [lowerStats, higherStats] = sa.mean < sb.mean ? [sa, sb] : [sb, sa];
  return (lowerStats.relativeMean ?? 0) - (higherStats.relativeMean ?? 0);
};

const compareBlock = (
  variableId: StudyVariableId,
  count: number,
  random: () => number,
  used: Set<string>,
): BlockTrial[] => {
  const order = shuffled(
    STAGE_SPECIES.filter((s) => {
      const stats = s.stats[variableId];
      return stats && stats.nv >= MIN_VALUES && !used.has(s.id);
    }),
    random,
  );
  const pairs: { high: StageSpecies; low: StageSpecies; score: number }[] = [];
  const taken = new Set<string>();
  const addPair = (a: StageSpecies, b: StageSpecies, score: number) => {
    taken.add(a.id);
    taken.add(b.id);
    const meanA = a.stats[variableId]?.mean ?? 0;
    const meanB = b.stats[variableId]?.mean ?? 0;
    pairs.push(
      meanA > meanB ? { high: a, low: b, score } : { high: b, low: a, score },
    );
  };
  // First choice: pairs at or above the adversarial margin, picked at random.
  for (const a of order) {
    if (pairs.length >= count) break;
    if (taken.has(a.id)) continue;
    const partners = order.flatMap((b) => {
      if (taken.has(b.id) || b.id === a.id) return [];
      const score = adversarialScore(variableId, a, b);
      return score != null && score >= ADVERSARIAL_MARGIN ? [{ b, score }] : [];
    });
    if (partners.length === 0) continue;
    const pick = partners[Math.floor(random() * partners.length)];
    addPair(a, pick.b, pick.score);
  }
  // Not enough: fill the rest with the most adversarial pairs left, even below
  // the margin (every other matching rule still applies).
  if (pairs.length < count) {
    const candidates: { a: StageSpecies; b: StageSpecies; score: number }[] =
      [];
    for (let i = 0; i < order.length; i += 1) {
      if (taken.has(order[i].id)) continue;
      for (let j = i + 1; j < order.length; j += 1) {
        if (taken.has(order[j].id)) continue;
        const score = adversarialScore(variableId, order[i], order[j]);
        if (score != null) candidates.push({ a: order[i], b: order[j], score });
      }
    }
    candidates.sort((x, y) => y.score - x.score);
    for (const c of candidates) {
      if (pairs.length >= count) break;
      if (taken.has(c.a.id) || taken.has(c.b.id)) continue;
      addPair(c.a, c.b, c.score);
    }
  }
  taken.forEach((id) => used.add(id));

  const trials: BlockTrial[] = [];
  for (let start = 0; start < pairs.length; start += 4) {
    const block = pairs.slice(start, start + 4);
    const conditions: StudyCondition[] = shuffled(STUDY_CONDITIONS, random);
    const higherIndexes = shuffled<0 | 1>([0, 0, 1, 1], random);
    block.forEach((pair, i) => {
      const higherIndex = higherIndexes[i];
      const [left, right] =
        higherIndex === 0 ? [pair.high, pair.low] : [pair.low, pair.high];
      const ls = left.stats[variableId];
      const rs = right.stats[variableId];
      trials.push({
        variableId,
        task: 'compare',
        species: [toStudySpecies(left), toStudySpecies(right)],
        question: {
          kind: 'compare',
          higherIndex,
          means: [ls?.mean ?? 0, rs?.mean ?? 0],
          cellMeans: [ls?.cellMean ?? 0, rs?.cellMean ?? 0],
        },
        scheme: schemeFor(conditions[i]),
        design: {
          condition: conditions[i],
          entropy: [left.entropy, right.entropy],
          spread: [ls?.spread, rs?.spread],
          relativeMean: [ls?.relativeMean, rs?.relativeMean],
          adversarialScore: pair.score,
          meetsAdversarialMargin: pair.score >= ADVERSARIAL_MARGIN,
          valueCount: [ls?.nv, rs?.nv],
          poolObservationCount: [left.n, right.n],
          viewBoxes: [left.viewBox, right.viewBox],
        },
      });
    });
  }
  return shuffled(trials, random);
};

// Impression task ground truth: a species' tolerance percentile (0-1, higher =
// more tolerant) of the variable's low or high end, ranked against every plant
// species (studyStageExtremes.ts). A species is "yes" at >= TOLERANT_FROM and
// "no" at <= INTOLERANT_UNTIL; the middle is never used, so every answer has a
// clear ground truth without needing extreme tails.
const TOLERANT_FROM = 0.6;
const INTOLERANT_UNTIL = 0.4;

// Variables whose low-end question is not asked (nearly every species tolerates
// the low end: snow-free winters, fine soil), so all four questions of a round
// are about the high end.
const HIGH_END_ONLY = new Set<StudyVariableId>(['scdur', 'cfvo']);

type Tolerance = {
  low: number;
  high: number;
  lowValue: number;
  highValue: number;
};

const tolerancesFor = (variableId: StudyVariableId): Map<string, Tolerance> => {
  const result = new Map<string, Tolerance>();
  STAGE_SPECIES.forEach((s) => {
    const stats = s.stats[variableId];
    const extremes = STAGE_EXTREMES[s.id]?.[variableId];
    if (stats && stats.nv >= MIN_VALUES && extremes) {
      result.set(s.id, {
        low: extremes.lowTolerance,
        high: extremes.highTolerance,
        lowValue: extremes.low,
        highValue: extremes.high,
      });
    }
  });
  return result;
};

const impressionBlock = (
  variableId: StudyVariableId,
  count: number,
  random: () => number,
  used: Set<string>,
): BlockTrial[] => {
  const tolerances = tolerancesFor(variableId);
  const pool = STAGE_SPECIES.filter(
    (s) => tolerances.has(s.id) && !used.has(s.id),
  ).sort((a, b) => a.entropy - b.entropy);
  const quartileOf = new Map(
    pool.map((s, i) => [s.id, Math.floor((4 * i) / pool.length)]),
  );
  const rounds = Math.ceil(count / 4);
  const trials: BlockTrial[] = [];
  for (let round = 0; round < rounds; round += 1) {
    const conditions = shuffled(STUDY_CONDITIONS, random);
    const poles = shuffled<'low' | 'high'>(
      HIGH_END_ONLY.has(variableId)
        ? ['high', 'high', 'high', 'high']
        : ['low', 'low', 'high', 'high'],
      random,
    );
    const truths = shuffled([true, true, false, false], random);
    for (let q = 0; q < 4 && trials.length < count; q += 1) {
      const pole = poles[q];
      const fits = pool.filter((s) => {
        if (used.has(s.id)) return false;
        const t = tolerances.get(s.id)![pole];
        return truths[q] ? t >= TOLERANT_FROM : t <= INTOLERANT_UNTIL;
      });
      const inQuartile = fits.filter((s) => quartileOf.get(s.id) === q);
      const choices = inQuartile.length ? inQuartile : fits;
      if (!choices.length) continue;
      const species = choices[Math.floor(random() * choices.length)];
      used.add(species.id);
      const tolerance = tolerances.get(species.id)!;
      const stats = species.stats[variableId];
      trials.push({
        variableId,
        task: 'impression',
        species: [toStudySpecies(species)],
        question: {
          kind: 'impression',
          pole,
          canTolerate: truths[q],
          tolerancePercentile: tolerance[pole],
          extremeValue:
            pole === 'low' ? tolerance.lowValue : tolerance.highValue,
        },
        scheme: schemeFor(conditions[q]),
        design: {
          condition: conditions[q],
          entropy: species.entropy,
          entropyQuartile: (quartileOf.get(species.id) ?? 0) + 1,
          speciesMean: stats?.mean,
          valueCount: stats?.nv,
          poolObservationCount: species.n,
          viewBox: species.viewBox,
        },
      });
    }
  }
  return shuffled(trials, random);
};

/** Seed of the fixed species list: every participant gets these species, pairs,
 * questions and answers. Changing it (or the selection code or data above)
 * changes the list. */
export const FIXED_LIST_SEED = 'study-list-v1';

const ALL_TASKS: StudyTask[] = ['single', 'compare', 'impression'];

type Block = {
  variableId: StudyVariableId;
  task: StudyTask;
  trials: BlockTrial[];
};

/** The fixed list: one block per (variable, task), built once from the fixed
 * seed over every variable and task (so restricting a session never changes
 * which species a block holds). Each trial carries a base condition; across the
 * four conditions it is balanced, two per cell. */
const buildFixedBlocks = (count: number): Block[] => {
  const random = seededRandom(`${FIXED_LIST_SEED}:${count}`);
  const used = new Set<string>();
  const blocks: Block[] = [];
  STUDY_VARIABLES.forEach(({ id: variableId }) => {
    ALL_TASKS.forEach((task) => {
      blocks.push({
        variableId,
        task,
        trials:
          task === 'single'
            ? singleBlock(variableId, count, random, used)
            : task === 'compare'
              ? compareBlock(variableId, count, random, used)
              : impressionBlock(variableId, count, random, used),
      });
    });
  });
  return blocks;
};

const fixedBlocksCache = new Map<number, Block[]>();
const fixedBlocks = (count: number): Block[] => {
  let blocks = fixedBlocksCache.get(count);
  if (!blocks) {
    blocks = buildFixedBlocks(count);
    fixedBlocksCache.set(count, blocks);
  }
  return blocks;
};

const conditionIndex = (condition: StudyCondition) =>
  STUDY_CONDITIONS.findIndex(
    (c) => c.colormap === condition.colormap && c.bounds === condition.bounds,
  );

/** A participant's session: the fixed list, personalized only by order and by
 * which condition each species is shown in. Seeded by the participant id, so it
 * can be rebuilt from the logged id. Per participant (and block) the four
 * conditions are rotated by a random offset, so a species is shown in every
 * condition across participants; stage order, task order within a stage and
 * trial order within a block are shuffled. */
export const buildSession = (
  participantId: string,
  options: SessionOptions = {},
): StudyTrial[] => {
  const random = seededRandom(`session:${participantId}`);
  const count = options.trialsPerBlock ?? TRIALS_PER_BLOCK;
  const taskChoices = options.tasks ?? ALL_TASKS;
  const variableIds = shuffled(
    options.variables ?? STUDY_VARIABLES.map((v) => v.id),
    random,
  );
  const fixed = fixedBlocks(count);
  const blocks: { variableId: StudyVariableId; trials: BlockTrial[] }[] = [];
  variableIds.forEach((variableId) => {
    shuffled(taskChoices, random).forEach((task) => {
      const block = fixed.find(
        (b) => b.variableId === variableId && b.task === task,
      );
      if (!block) return;
      const rotation = Math.floor(random() * STUDY_CONDITIONS.length);
      const trials = block.trials.map((trial) => {
        const base = trial.design.condition as StudyCondition;
        const condition =
          STUDY_CONDITIONS[
            (conditionIndex(base) + rotation) % STUDY_CONDITIONS.length
          ];
        return {
          ...trial,
          scheme: schemeFor(condition),
          design: {
            ...trial.design,
            condition,
            fixedListCondition: base,
            conditionRotation: rotation,
          },
        };
      });
      blocks.push({ variableId, trials: shuffled(trials, random) });
    });
  });

  const session: StudyTrial[] = [];
  blocks.forEach((block, blockIndex) => {
    block.trials.forEach((trial, indexInBlock) => {
      session.push({
        ...trial,
        stage: variableIds.indexOf(block.variableId),
        stageCount: variableIds.length,
        blockIndex,
        blockCount: blocks.length,
        indexInBlock,
        blockLength: block.trials.length,
        design: {
          seed: participantId,
          listSeed: FIXED_LIST_SEED,
          ...trial.design,
        },
      });
    });
  });
  return session;
};

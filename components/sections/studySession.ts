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
const DIFF_SD_MIN = 1.5;
const DIFF_SD_MAX = 3.5;
const SPREAD_TOLERANCE = 0.5;
const MAX_ENTROPY_GAP = 0.12;
const MAX_N_RATIO = 2;
// Adversarial pairs (preferred, no threshold): with each species colored on its
// own observed range, the species with the LOWER mean should have its
// observations crowded higher in its own range than the other has in its own
// (adversarialScore below), so it looks hotter/wetter/... on the map. Region
// diversity comes first, then the higher score.
// Regions: the map window's center on a REGION_LON x REGION_LAT degree grid.
const REGION_LON = 30;
const REGION_LAT = 20;

const regionOf = (s: StageSpecies): string => {
  const lon = (s.viewBox.lonMin + s.viewBox.lonMax) / 2;
  const lat = (s.viewBox.latMin + s.viewBox.latMax) / 2;
  return `${Math.floor(lon / REGION_LON)},${Math.floor(lat / REGION_LAT)}`;
};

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
  | 'partIndex'
  | 'partCount'
>;

const singleBlock = (
  variableId: StudyVariableId,
  count: number,
  random: () => number,
  used: Set<string>,
  target: ExtremeTarget,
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
    quartiles.forEach((stratum, q) => {
      const species = stratum[round];
      if (!species || trials.length >= count) return;
      used.add(species.id);
      const stats = species.stats[variableId];
      trials.push({
        variableId,
        task: 'single',
        species: [toStudySpecies(species)],
        question: { kind: 'extreme', target },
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
  // Every pair that passes the matching rules, then greedily the pair whose two
  // regions have been used least so far (so the 16 pairs spread over the world),
  // and among those the most adversarial one.
  const candidates: { a: StageSpecies; b: StageSpecies; score: number }[] = [];
  for (let i = 0; i < order.length; i += 1) {
    for (let j = i + 1; j < order.length; j += 1) {
      const score = adversarialScore(variableId, order[i], order[j]);
      if (score != null) candidates.push({ a: order[i], b: order[j], score });
    }
  }
  const regionUse = new Map<string, number>();
  const load = (c: { a: StageSpecies; b: StageSpecies }) =>
    (regionUse.get(regionOf(c.a)) ?? 0) + (regionUse.get(regionOf(c.b)) ?? 0);
  while (pairs.length < count) {
    let best: (typeof candidates)[number] | null = null;
    let bestLoad = Infinity;
    for (const c of candidates) {
      if (taken.has(c.a.id) || taken.has(c.b.id)) continue;
      const l = load(c);
      if (l < bestLoad || (l === bestLoad && best && c.score > best.score)) {
        best = c;
        bestLoad = l;
      }
    }
    if (!best) break;
    addPair(best.a, best.b, best.score);
    [best.a, best.b].forEach((sp) =>
      regionUse.set(regionOf(sp), (regionUse.get(regionOf(sp)) ?? 0) + 1),
    );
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
          regions: [regionOf(left), regionOf(right)],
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
const TOLERANT_FROM = 0.9;
const INTOLERANT_UNTIL = 0.1;

// Exception: the snow-duration low end ("snow-free winters"). Most species'
// 1st percentile is exactly 0 days, a huge tie, so a percentile rule would call
// a species with 0.3 days "no" and one with 0 "yes". There the answer is defined
// on the days themselves: yes at <= SNOW_FREE_YES_AT_MOST (literally snow-free),
// no at >= SNOW_FREE_NO_AT_LEAST (snow cover everywhere it occurs for at least a
// month), nothing in between. See docs/study-ground-truth.md.
const SNOW_FREE_YES_AT_MOST = 0;
const SNOW_FREE_NO_AT_LEAST = 30;

// Variables whose low-end question is not asked (nearly every species tolerates
// the low end: snow-free winters, fine soil), so all four questions of a round
// are about the high end.
const HIGH_END_ONLY = new Set<StudyVariableId>(['cfvo']);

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
  pole: 'low' | 'high',
): BlockTrial[] => {
  const tolerances = tolerancesFor(variableId);
  const pool = STAGE_SPECIES.filter(
    (s) => tolerances.has(s.id) && !used.has(s.id),
  ).sort((a, b) => a.entropy - b.entropy);
  const quartileOf = new Map(
    pool.map((s, i) => [s.id, Math.floor((4 * i) / pool.length)]),
  );
  // Every (condition x correct answer) cell gets the same number of trials
  // (2 each at 16), so no condition has more yes than no answers.
  const cells = STUDY_CONDITIONS.flatMap((condition) =>
    [true, false].map((truth) => ({ condition, truth })),
  );
  const plan = shuffled(
    Array.from({ length: Math.ceil(count / cells.length) }, () => cells).flat(),
    random,
  ).slice(0, count);
  const trials: BlockTrial[] = [];
  plan.forEach((slot, i) => {
    const q = i % 4;
    const fits = pool.filter((s) => {
      if (used.has(s.id)) return false;
      const tolerance = tolerances.get(s.id)!;
      if (variableId === 'scdur' && pole === 'low') {
        return slot.truth
          ? tolerance.lowValue <= SNOW_FREE_YES_AT_MOST
          : tolerance.lowValue >= SNOW_FREE_NO_AT_LEAST;
      }
      const t = tolerance[pole];
      return slot.truth ? t >= TOLERANT_FROM : t <= INTOLERANT_UNTIL;
    });
    const inQuartile = fits.filter((s) => quartileOf.get(s.id) === q);
    const choices = inQuartile.length ? inQuartile : fits;
    if (!choices.length) return;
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
        canTolerate: slot.truth,
        tolerancePercentile: tolerance[pole],
        extremeValue: pole === 'low' ? tolerance.lowValue : tolerance.highValue,
      },
      scheme: schemeFor(slot.condition),
      design: {
        condition: slot.condition,
        entropy: species.entropy,
        entropyQuartile: (quartileOf.get(species.id) ?? 0) + 1,
        speciesMean: stats?.mean,
        groundTruthRule:
          variableId === 'scdur' && pole === 'low'
            ? 'absolute-days'
            : 'percentile',
        valueCount: stats?.nv,
        poolObservationCount: species.n,
        viewBox: species.viewBox,
      },
    });
  });
  return shuffled(trials, random);
};

/** Seed of the fixed species list: every participant gets these species, pairs,
 * questions and answers. Changing it (or the selection code or data above)
 * changes the list. */
export const FIXED_LIST_SEED = 'study-list-v2';

/** Logged on every response (screening and trials) so rows from different
 * versions of the study design can be told apart. v1: the first pilot (three
 * tasks interleaving highest/lowest, 0.6/0.4 tolerance cutoffs). v2: two-part
 * single-species and impression tasks, 0.9/0.1 cutoffs, region-diverse pairs. */
export const STUDY_DESIGN_VERSION = 'v2';

/** Randomize which part of a two-part task comes first, per participant. */
const COUNTERBALANCE_PARTS = true;

const FIXED_LIST_BUILD_ORDER: StudyTask[] = ['impression', 'single', 'compare'];

const ALL_TASKS: StudyTask[] = ['single', 'compare', 'impression'];

type Block = {
  variableId: StudyVariableId;
  task: StudyTask;
  /** Which direction this block asks about, for tasks split into two parts. */
  part: 'highest' | 'lowest' | 'high' | 'low' | null;
  trials: BlockTrial[];
};

/** The fixed list: one block per (variable, task, part), built once from the
 * fixed seed over every variable and task (so restricting a session never
 * changes which species a block holds). The single-species and impression tasks
 * are split into two parts, one direction each (all "highest" then all "lowest",
 * all high-end then all low-end questions); the variables in HIGH_END_ONLY have
 * only the high-end impression part. Each trial carries a base condition; across
 * the four conditions a block is balanced. */
const buildFixedBlocks = (count: number): Block[] => {
  const random = seededRandom(`${FIXED_LIST_SEED}:${count}`);
  const blocks: Block[] = [];
  STUDY_VARIABLES.forEach(({ id: variableId }) => {
    // A participant sees one variable, so a species only has to be unique within
    // that variable's blocks (and the scarce yes/no pools stay available).
    const used = new Set<string>();
    // Impression first: its yes/no pools are the scarcest, so the other tasks must
    // not use up their species before it picks.
    FIXED_LIST_BUILD_ORDER.forEach((task) => {
      if (task === 'single') {
        (['highest', 'lowest'] as const).forEach((part) =>
          blocks.push({
            variableId,
            task,
            part,
            trials: singleBlock(variableId, count, random, used, part),
          }),
        );
      } else if (task === 'compare') {
        blocks.push({
          variableId,
          task,
          part: null,
          trials: compareBlock(variableId, count, random, used),
        });
      } else {
        const parts: ('high' | 'low')[] = HIGH_END_ONLY.has(variableId)
          ? ['high']
          : ['high', 'low'];
        parts.forEach((part) =>
          blocks.push({
            variableId,
            task,
            part,
            trials: impressionBlock(variableId, count, random, used, part),
          }),
        );
      }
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
  const blocks: {
    variableId: StudyVariableId;
    trials: BlockTrial[];
    partIndex: number;
    partCount: number;
  }[] = [];
  variableIds.forEach((variableId) => {
    shuffled(taskChoices, random).forEach((task) => {
      const parts = fixed.filter(
        (b) => b.variableId === variableId && b.task === task,
      );
      // The two parts of a task run one right after the other; their order is
      // randomized per participant.
      const ordered = COUNTERBALANCE_PARTS ? shuffled(parts, random) : parts;
      ordered.forEach((block, partIndex) => {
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
        blocks.push({
          variableId,
          trials: shuffled(trials, random),
          partIndex,
          partCount: ordered.length,
        });
      });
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
        partIndex: block.partIndex,
        partCount: block.partCount,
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

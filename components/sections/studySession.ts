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
  ACTIVE_STUDY_VARIABLES,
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
// Adversarial pairs (at least MIN_ADVERSARIAL_SCORE): with each species colored on its
// own observed range, the species with the LOWER mean should have its
// observations crowded higher in its own range than the other has in its own
// (adversarialScore below), so it looks hotter/wetter/... on the map. Region
// diversity comes first, then the higher score.
// Regions: the map window's center on a REGION_LON x REGION_LAT degree grid.
// Half of each comparison block is pairs at least this adversarial, half at
// most LOW_ADVERSARIAL_UNTIL (each eased per variable only when it cannot fill
// its half, see compareBlock).
const HIGH_ADVERSARIAL_FROM = 0.3;
const LOW_ADVERSARIAL_UNTIL = -0.3;
const REGION_LON = 30;
const REGION_LAT = 20;

const regionOf = (s: StageSpecies): string => {
  const lon = (s.viewBox.lonMin + s.viewBox.lonMax) / 2;
  const lat = (s.viewBox.latMin + s.viewBox.latMax) / 2;
  return `${Math.floor(lon / REGION_LON)},${Math.floor(lat / REGION_LAT)}`;
};

/** Pick at random among the choices whose region is least used so far in the
 * block, and count that region as used. */
const pickLeastUsedRegion = (
  choices: StageSpecies[],
  regionUse: Map<string, number>,
  random: () => number,
): StageSpecies => {
  const load = (sp: StageSpecies) => regionUse.get(regionOf(sp)) ?? 0;
  const min = Math.min(...choices.map(load));
  const least = choices.filter((sp) => load(sp) === min);
  const species = least[Math.floor(random() * least.length)];
  regionUse.set(regionOf(species), min + 1);
  return species;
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
  // Species with a smaller range for this variable: spread in the second
  // quartile (25th percentile to median) of the species with enough values.
  const spreads = STAGE_SPECIES.flatMap((s) => {
    const stats = s.stats[variableId];
    return stats && stats.nv >= MIN_VALUES ? [stats.spread] : [];
  }).sort((a, b) => a - b);
  const quantile = (f: number) => spreads[Math.floor(f * (spreads.length - 1))];
  const [spreadFrom, spreadTo] = [quantile(0.25), quantile(0.5)];
  const pool = STAGE_SPECIES.filter((s) => {
    const stats = s.stats[variableId];
    return (
      stats &&
      stats.nv >= MIN_VALUES &&
      stats.spread >= spreadFrom &&
      stats.spread <= spreadTo &&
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
  const regionUse = new Map<string, number>();
  for (let round = 0; round < rounds; round += 1) {
    const conditions = shuffled(STUDY_CONDITIONS, random);
    quartiles.forEach((stratum, q) => {
      const choices = stratum.filter((sp) => !used.has(sp.id));
      if (!choices.length || trials.length >= count) return;
      const species = pickLeastUsedRegion(choices, regionUse, random);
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
  // Every pair that passes the matching rules. Half the block is high-
  // adversarial pairs (score >= HIGH_ADVERSARIAL_FROM) and half very low ones
  // (score <= LOW_ADVERSARIAL_UNTIL); each half is picked greedily: the pair
  // whose two regions have been used least so far in the block (so the pairs
  // spread over the world), and among those the most extreme score.
  const candidates: { a: StageSpecies; b: StageSpecies; score: number }[] = [];
  for (let i = 0; i < order.length; i += 1) {
    for (let j = i + 1; j < order.length; j += 1) {
      const score = adversarialScore(variableId, order[i], order[j]);
      if (score != null) candidates.push({ a: order[i], b: order[j], score });
    }
  }
  type Picked = {
    picked: typeof candidates;
    taken: Set<string>;
    regionUse: Map<string, number>;
  };
  const select = (
    level: 'high' | 'low',
    threshold: number,
    n: number,
    start: Picked,
  ): Picked => {
    const picked: typeof candidates = [];
    const taken = new Set(start.taken);
    const regionUse = new Map(start.regionUse);
    const load = (c: { a: StageSpecies; b: StageSpecies }) =>
      (regionUse.get(regionOf(c.a)) ?? 0) + (regionUse.get(regionOf(c.b)) ?? 0);
    const extremity = (score: number) => (level === 'high' ? score : -score);
    while (picked.length < n) {
      let best: (typeof candidates)[number] | null = null;
      let bestLoad = Infinity;
      for (const c of candidates) {
        if (
          extremity(c.score) < extremity(threshold) ||
          taken.has(c.a.id) ||
          taken.has(c.b.id)
        ) {
          continue;
        }
        const l = load(c);
        if (
          l < bestLoad ||
          (l === bestLoad && best && extremity(c.score) > extremity(best.score))
        ) {
          best = c;
          bestLoad = l;
        }
      }
      if (!best) break;
      picked.push(best);
      [best.a, best.b].forEach((sp) => {
        taken.add(sp.id);
        regionUse.set(regionOf(sp), (regionUse.get(regionOf(sp)) ?? 0) + 1);
      });
    }
    return { picked, taken, regionUse };
  };
  // A half that cannot be filled at its threshold has the threshold eased, in
  // 0.01 steps toward the middle, until it can.
  const fill = (
    level: 'high' | 'low',
    start: Picked,
  ): Picked & { threshold: number } => {
    const n = count / 2;
    let threshold =
      level === 'high' ? HIGH_ADVERSARIAL_FROM : LOW_ADVERSARIAL_UNTIL;
    let result = select(level, threshold, n, start);
    while (result.picked.length < n && Math.abs(threshold) < 1) {
      threshold =
        Math.round((threshold + (level === 'high' ? -0.01 : 0.01)) * 100) /
        100;
      result = select(level, threshold, n, start);
    }
    return { ...result, threshold };
  };
  const high = fill('high', {
    picked: [],
    taken: new Set(),
    regionUse: new Map(),
  });
  const low = fill('low', high);
  [...high.picked, ...low.picked].forEach(({ a, b }) => {
    used.add(a.id);
    used.add(b.id);
  });

  // Each condition gets the same number of high and of low pairs, and within
  // each condition x level the higher species is on the left as often as on
  // the right.
  const trials: BlockTrial[] = [];
  (
    [
      ['high', high],
      ['low', low],
    ] as const
  ).forEach(([level, group]) => {
    const conditions = shuffled(
      group.picked.map((_, i) => STUDY_CONDITIONS[i % STUDY_CONDITIONS.length]),
      random,
    );
    const flips = STUDY_CONDITIONS.map(() => (random() < 0.5 ? 0 : 1));
    const seen = new Map<StudyCondition, number>();
    group.picked.forEach(({ a, b, score }, i) => {
      const condition = conditions[i];
      const k = seen.get(condition) ?? 0;
      seen.set(condition, k + 1);
      const higherIndex = ((k + flips[STUDY_CONDITIONS.indexOf(condition)]) %
        2) as 0 | 1;
      const [hi, lo] =
        (a.stats[variableId]?.mean ?? 0) > (b.stats[variableId]?.mean ?? 0)
          ? [a, b]
          : [b, a];
      const [left, right] = higherIndex === 0 ? [hi, lo] : [lo, hi];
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
        scheme: schemeFor(condition),
        design: {
          condition,
          entropy: [left.entropy, right.entropy],
          spread: [ls?.spread, rs?.spread],
          relativeMean: [ls?.relativeMean, rs?.relativeMean],
          adversarialScore: score,
          adversarialLevel: level,
          adversarialThreshold: group.threshold,
          regions: [regionOf(left), regionOf(right)],
          valueCount: [ls?.nv, rs?.nv],
          poolObservationCount: [left.n, right.n],
          viewBoxes: [left.viewBox, right.viewBox],
        },
      });
    });
  });
  return shuffled(trials, random);
};

// Impression task ("Does this species prefer <low> or <high> conditions?")
// ground truth: the species' mean, ranked among the study species with enough
// values. 'high' when the rank is at least PREFERS_HIGH_FROM, 'low' at most
// PREFERS_LOW_UNTIL; the middle is never used.
const PREFERS_HIGH_FROM = 0.8;
const PREFERS_LOW_UNTIL = 0.2;

/** Each species' mean percentile (0..1, mid-rank for ties) for the variable. */
const meanPercentiles = (variableId: StudyVariableId): Map<string, number> => {
  const rows = STAGE_SPECIES.flatMap((s) => {
    const stats = s.stats[variableId];
    return stats && stats.nv >= MIN_VALUES && stats.relativeMean != null
      ? [{ id: s.id, mean: stats.mean }]
      : [];
  }).sort((a, b) => a.mean - b.mean);
  const result = new Map<string, number>();
  let i = 0;
  while (i < rows.length) {
    let j = i;
    while (j + 1 < rows.length && rows[j + 1].mean === rows[i].mean) j += 1;
    const rank = (i + j) / 2 / Math.max(1, rows.length - 1);
    for (let k = i; k <= j; k += 1) result.set(rows[k].id, rank);
    i = j + 1;
  }
  return result;
};

const impressionBlock = (
  variableId: StudyVariableId,
  count: number,
  random: () => number,
  used: Set<string>,
): BlockTrial[] => {
  const percentiles = meanPercentiles(variableId);
  const truthOf = (s: StageSpecies): 'high' | 'low' | null => {
    const p = percentiles.get(s.id);
    if (p == null) return null;
    return p >= PREFERS_HIGH_FROM ? 'high' : p <= PREFERS_LOW_UNTIL ? 'low' : null;
  };
  const pool = STAGE_SPECIES.filter(
    (s) => truthOf(s) != null && !used.has(s.id),
  ).sort((a, b) => a.entropy - b.entropy);
  const quartileOf = new Map(
    pool.map((s, i) => [s.id, Math.floor((4 * i) / pool.length)]),
  );
  // Every condition x correct answer x adversarial level cell gets the same
  // number of trials (one each at 16).
  const cells = STUDY_CONDITIONS.flatMap((condition) =>
    (['high', 'low'] as const).flatMap((truth) =>
      (['high', 'low'] as const).map((level) => ({ condition, truth, level })),
    ),
  );
  const plan = shuffled(
    Array.from({ length: Math.ceil(count / cells.length) }, () => cells).flat(),
    random,
  ).slice(0, count);
  // Adversarial score: how much the species' observed-bounds colors point to
  // the wrong answer. "Looks high" is where its mean sits in its own range
  // (relativeMean) past the middle; the score is that for a 'low' species and
  // its negative for a 'high' one (-0.5..0.5).
  const adversarial = (species: StageSpecies, truth: 'high' | 'low') => {
    const looksHigh = (species.stats[variableId]?.relativeMean ?? 0.5) - 0.5;
    return truth === 'high' ? -looksHigh : looksHigh;
  };
  const trials: BlockTrial[] = [];
  const regionUse = new Map<string, number>();
  plan.forEach((slot, i) => {
    const q = i % 4;
    // Relative levels: only the most (high) or least (low) adversarial of the
    // matching species, as many as this cell still has slots for.
    const remaining = plan
      .slice(i)
      .filter((p) => p.truth === slot.truth && p.level === slot.level).length;
    const sign = slot.level === 'high' ? 1 : -1;
    const fits = pool
      .filter((s) => !used.has(s.id) && truthOf(s) === slot.truth)
      .sort(
        (a, b) =>
          sign * (adversarial(b, slot.truth) - adversarial(a, slot.truth)),
      )
      .slice(0, remaining);
    const inQuartile = fits.filter((s) => quartileOf.get(s.id) === q);
    const choices = inQuartile.length ? inQuartile : fits;
    if (!choices.length) return;
    const species = pickLeastUsedRegion(choices, regionUse, random);
    used.add(species.id);
    const stats = species.stats[variableId];
    trials.push({
      variableId,
      task: 'impression',
      species: [toStudySpecies(species)],
      question: {
        kind: 'impression',
        prefers: slot.truth,
        meanPercentile: percentiles.get(species.id) ?? 0,
      },
      scheme: schemeFor(slot.condition),
      design: {
        condition: slot.condition,
        entropy: species.entropy,
        entropyQuartile: (quartileOf.get(species.id) ?? 0) + 1,
        speciesMean: stats?.mean,
        relativeMean: stats?.relativeMean,
        adversarialScore: adversarial(species, slot.truth),
        adversarialLevel: slot.level,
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
export const FIXED_LIST_SEED = 'study-list-v3';

/** Logged on every response (screening and trials) so rows from different
 * versions of the study design can be told apart. v1: the first pilot (three
 * tasks interleaving highest/lowest, 0.6/0.4 tolerance cutoffs). v2: two-part
 * single-species and impression tasks, 0.9/0.1 cutoffs, region-diverse pairs.
 * v3: only temperature and solar radiation, fixed list rebuilt on the Dec 1 data. */
export const STUDY_DESIGN_VERSION = 'v3';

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
  // A two-part task gets half the trials per part, so every task has `count`.
  const partCount = count / 2;
  const blocks: Block[] = [];
  ACTIVE_STUDY_VARIABLES.forEach(({ id: variableId }) => {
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
            trials: singleBlock(variableId, partCount, random, used, part),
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
        blocks.push({
          variableId,
          task,
          part: null,
          trials: impressionBlock(variableId, count, random, used),
        });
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

/** Debug only (app/study-pairs.tsx): every fixed-list trial of one task. */
export const fixedTaskTrials = (count: number, task: StudyTask) =>
  fixedBlocks(count)
    .filter((b) => b.task === task)
    .flatMap((b) => b.trials);

/** A participant's session: the fixed list, personalized only by order.
 * Seeded by the participant id, so it can be rebuilt from the logged id. Every
 * trial keeps its fixed-list condition; stage order, task order within a stage and trial order within a
 * block are shuffled. */
export const buildSession = (
  participantId: string,
  options: SessionOptions = {},
): StudyTrial[] => {
  const random = seededRandom(`session:${participantId}`);
  const count = options.trialsPerBlock ?? TRIALS_PER_BLOCK;
  const taskChoices = options.tasks ?? ALL_TASKS;
  const variableIds = shuffled(
    options.variables ?? ACTIVE_STUDY_VARIABLES.map((v) => v.id),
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
        blocks.push({
          variableId,
          trials: shuffled(block.trials, random),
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

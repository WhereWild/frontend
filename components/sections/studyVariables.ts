// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// The variables the visualization study runs through, one stage each, and the
// wording of the three tasks for each. `cfvo` (coarse fragments in the soil) is
// the control: a variable with no everyday color metaphor.

export type StudyVariableId = 'bio1' | 'bio12' | 'rsdsmean' | 'scdur' | 'cfvo';

export type StudyVariable = {
  id: StudyVariableId;
  /** Shown as the stage heading. */
  title: string;
  /** True for the control variable (no thematic color association). */
  isControl: boolean;
  /** Single-species task prompts for the highest / lowest value. */
  extremePrompt: { highest: string; lowest: string };
  /** Basemap theme for this variable's maps (the page itself is always light). */
  basemap: 'light' | 'dark';
  /** Shown in the welcome text: "The variable you will be shown is <this>." */
  welcome: string;
  /** Noun phrase for the comparison task: "...the higher average <this>". */
  average: string;
  /** Impression task: "Does this species prefer <low> or <high> conditions?" */
  preference: { low: string; high: string };
};

export const STUDY_VARIABLES: StudyVariable[] = [
  {
    id: 'bio1',
    basemap: 'dark',
    title: 'Annual mean temperature',
    isControl: false,
    extremePrompt: {
      highest: "Where is this species' habitat the hottest?",
      lowest: "Where is this species' habitat the coldest?",
    },
    average: 'annual mean temperature',
    welcome:
      'annual mean temperature, the average temperature at that spot over the year',
    preference: { low: 'cold', high: 'warm' },
  },
  {
    id: 'bio12',
    basemap: 'light',
    title: 'Annual precipitation',
    isControl: false,
    extremePrompt: {
      highest: "Where is this species' habitat the wettest?",
      lowest: "Where is this species' habitat the driest?",
    },
    average: 'annual precipitation',
    welcome:
      'annual precipitation, the total rain and snow that falls at that spot in a year',
    preference: { low: 'dry', high: 'wet' },
  },
  {
    id: 'rsdsmean',
    basemap: 'light',
    title: 'Solar radiation',
    isControl: false,
    extremePrompt: {
      highest: "Where is this species' habitat the sunniest?",
      lowest: "Where is this species' habitat the least sunny?",
    },
    average: 'solar radiation',
    welcome:
      'solar radiation, the average amount of sunlight reaching the ground at that spot, including the effect of clouds',
    preference: { low: 'dark', high: 'sunny' },
  },
  {
    id: 'scdur',
    basemap: 'dark',
    title: 'Snow cover duration',
    isControl: false,
    extremePrompt: {
      highest: "Where is this species' habitat the snowiest?",
      lowest: "Where is this species' habitat the least snowy?",
    },
    average: 'snow cover duration',
    welcome:
      'snow cover duration, the number of days per year the ground at that spot is covered by snow',
    preference: { low: 'snow-free', high: 'snowy' },
  },
  {
    id: 'cfvo',
    basemap: 'light',
    title: 'Coarse fragments in the soil',
    isControl: true,
    extremePrompt: {
      highest:
        "Where is this species' soil the rockiest (most coarse fragments)?",
      lowest:
        "Where is this species' soil the least rocky (fewest coarse fragments)?",
    },
    average: 'coarse-fragment content of the soil',
    welcome:
      'coarse fragments in the soil, the share of the soil at that spot, by volume, made up of rocks and gravel',
    preference: { low: 'fine, non-rocky', high: 'rocky' },
  },
];

/** The variables the live study assigns and builds sessions for. The others stay
 * defined for the debug page. */
export const ACTIVE_STUDY_VARIABLE_IDS: StudyVariableId[] = [
  'bio1',
  'rsdsmean',
];

export const ACTIVE_STUDY_VARIABLES: StudyVariable[] = STUDY_VARIABLES.filter(
  (v) => ACTIVE_STUDY_VARIABLE_IDS.includes(v.id),
);

export const getStudyVariable = (id: StudyVariableId): StudyVariable => {
  const found = STUDY_VARIABLES.find((v) => v.id === id);
  if (!found) throw new Error(`Unknown study variable ${id}`);
  return found;
};

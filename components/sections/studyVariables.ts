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
  /** Impression task: what the species is asked about tolerating, at the
   * variable's high and low ends ("can this species tolerate <this>?"). */
  tolerance: { high: string; low: string };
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
    tolerance: { high: 'hot conditions', low: 'cold conditions' },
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
    tolerance: { high: 'wet conditions', low: 'dry conditions' },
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
    tolerance: {
      high: 'very bright, sunny conditions',
      low: 'dim, cloudy conditions',
    },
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
    tolerance: { high: 'long, snowy winters', low: 'snow-free winters' },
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
    tolerance: { high: 'rocky soil', low: 'fine, non-rocky soil' },
  },
];

export const getStudyVariable = (id: StudyVariableId): StudyVariable => {
  const found = STUDY_VARIABLES.find((v) => v.id === id);
  if (!found) throw new Error(`Unknown study variable ${id}`);
  return found;
};

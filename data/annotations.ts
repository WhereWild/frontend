// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

/** What observers note about an animal, in the order the page lists it. The
 * names are the API's. */
export const ANNOTATIONS = [
  { name: 'life_stage', label: 'Life stage' },
  { name: 'sex', label: 'Sex' },
  { name: 'evidence', label: 'Evidence' },
  { name: 'vitality', label: 'Alive or dead' },
];

/** The API takes annotations as its phenology parameter, like
 * "sex:female|evidence:track"; a plant's phenology is a plain value. */
export const isAnnotationFilter = (phenology?: string | null): boolean =>
  !!phenology?.includes(':');

export const parseAnnotationFilter = (
  filter: string | null,
): Record<string, string> =>
  Object.fromEntries(
    (isAnnotationFilter(filter) ? filter! : '')
      .split('|')
      .filter(Boolean)
      .map((term) => {
        const at = term.indexOf(':');
        return [term.slice(0, at), term.slice(at + 1)];
      }),
  );

/** The filter with one annotation set to a value, or cleared (''). */
export const withAnnotation = (
  filter: string | null,
  name: string,
  value: string,
): string | null => {
  const chosen = { ...parseAnnotationFilter(filter), [name]: value };
  return (
    ANNOTATIONS.filter((annotation) => chosen[annotation.name])
      .map((annotation) => `${annotation.name}:${chosen[annotation.name]}`)
      .join('|') || null
  );
};

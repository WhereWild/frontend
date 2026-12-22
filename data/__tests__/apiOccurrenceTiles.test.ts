// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { parseOccurrenceTile } from '../apiOccurrenceTiles';

describe('parseOccurrenceTile', () => {
  it('resolves the taxon and license indexes and leaves out missing values', () => {
    const tile = parseOccurrenceTile({
      catalog_numbers: ['1', '2'],
      latitudes: [10, 11],
      longitudes: [20, 21],
      taxa: [
        { taxon_id: 'A', scientific_name: 'Opuntia a', common_name: null },
        { taxon_id: 'B', scientific_name: 'Opuntia b', common_name: 'Bee' },
      ],
      taxon_index: [1, 0],
      media_urls: ['https://img.example/1.jpg', null],
      media_attributions: ['Someone', null],
      licenses: [{ url: 'https://license.example', label: 'CC BY' }],
      license_index: [0, null],
      values: [0, null],
      detail_counts: [1, 2, 2, 2, 2, 2, 2],
    });

    expect(tile.occurrences[0]).toMatchObject({
      catalogNumber: '1',
      latitude: 10,
      longitude: 20,
      taxonId: 'B',
      commonName: 'Bee',
      mediaLicense: 'CC BY',
      mediaLicenseUrl: 'https://license.example',
    });
    expect(tile.occurrences[1].mediaLicense).toBeNull();
    expect([...tile.values]).toEqual([['1', 0]]);
    expect(tile.valueRange).toBeNull();
  });
});

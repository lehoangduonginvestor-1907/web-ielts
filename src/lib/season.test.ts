import { describe, expect, it } from 'vitest';
import { previewSeason, seasonOn } from './season';

describe('seasonOn', () => {
  it('changes the theme on 24–25 December and keeps the gift open until 31 December', () => {
    expect(seasonOn('2026-12-23')).toBeNull();
    expect(seasonOn('2026-12-24')).toEqual({ id: 'noel-2026', year: 2026, themed: true, preview: false });
    expect(seasonOn('2026-12-25')?.themed).toBe(true);
    expect(seasonOn('2026-12-26')?.themed).toBe(false);
    expect(seasonOn('2026-12-31')?.id).toBe('noel-2026');
    expect(seasonOn('2027-01-01')).toBeNull();
  });

  it('comes back every year as a separate gift', () => {
    expect(seasonOn('2027-12-24')?.id).toBe('noel-2027');
  });

  it('marks the preview so nothing is saved', () => {
    expect(previewSeason('2026-12-03')).toMatchObject({ year: 2026, themed: true, preview: true });
  });
});

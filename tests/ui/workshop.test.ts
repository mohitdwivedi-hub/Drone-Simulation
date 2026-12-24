import { describe, expect, it } from 'vitest';
import { DEFAULT_BUILD } from '../../src/sim/parts';
import { sanitizeBuild } from '../../src/ui/state/sanitizeBuild';
import { twrBand } from '../../src/ui/workshop/twrBand';

describe('twrBand', () => {
  it('uses the guide colour bands', () => {
    expect(twrBand(0.8).className).toBe('band-red');
    expect(twrBand(1).className).toBe('band-orange');
    expect(twrBand(1.59).className).toBe('band-orange');
    expect(twrBand(1.6).className).toBe('band-yellow');
    expect(twrBand(2).className).toBe('band-green');
    expect(twrBand(10).className).toBe('band-green');
  });
});

describe('sanitizeBuild (localStorage restore)', () => {
  it('keeps valid stored ids', () => {
    const b = { ...DEFAULT_BUILD, frameId: 'frame-7in', payloadId: 'payload-parcel' };
    expect(sanitizeBuild(b)).toEqual(b);
  });

  it('replaces unknown or missing ids with the default part', () => {
    expect(sanitizeBuild({ frameId: 'frame-99in', motorId: 42 })).toEqual(DEFAULT_BUILD);
    expect(sanitizeBuild(null)).toEqual(DEFAULT_BUILD);
    expect(sanitizeBuild('garbage')).toEqual(DEFAULT_BUILD);
  });
});

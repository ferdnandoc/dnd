import { describe, expect, it } from 'vitest';
import { isVideoPath, MAP_VIDEO_MAX_BYTES, validateMapVideo } from './mapMedia';

describe('map media', () => {
  it('tells videos from images by extension', () => {
    expect(isVideoPath('c/abc-cave.MP4')).toBe(true);
    expect(isVideoPath('c/abc-cave.webm')).toBe(true);
    expect(isVideoPath('c/abc-cave.png')).toBe(false);
  });
  it('accepts a small mp4 and rejects other kinds, empty and huge files', () => {
    expect(validateMapVideo({ name: 'a.mp4', type: 'video/mp4', size: 5 })).toBeNull();
    expect(validateMapVideo({ name: 'a.gif', type: 'image/gif', size: 5 })).toMatch(/MP4 or WebM/);
    expect(validateMapVideo({ name: 'a.mp4', type: 'video/mp4', size: 0 })).toMatch(/empty/);
    expect(validateMapVideo({ name: 'a.webm', type: 'video/webm', size: MAP_VIDEO_MAX_BYTES + 1 })).toMatch(/limit/);
  });
});

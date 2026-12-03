// Map art can be a still image or a short looping video (animated battle maps).
// The kind is read from the file name, so no column or migration is needed.

export const MAP_VIDEO_MAX_BYTES = 100 * 1024 * 1024;

export function isVideoPath(path: string): boolean {
  return /\.(mp4|webm)$/i.test(path);
}

/** Null when the file can be used as an animated map, otherwise a message with the fix. */
export function validateMapVideo(file: { name: string; type: string; size: number }): string | null {
  const ok = file.type === 'video/mp4' || file.type === 'video/webm' || isVideoPath(file.name);
  if (!ok) return 'That file is not an MP4 or WebM video.';
  if (file.size === 0) return 'That file is empty. Choose another video.';
  if (file.size > MAP_VIDEO_MAX_BYTES) {
    return `That video is ${Math.round(file.size / 1048576)} MB. The limit is ${MAP_VIDEO_MAX_BYTES / 1048576} MB. Compress it and choose it again.`;
  }
  return null;
}

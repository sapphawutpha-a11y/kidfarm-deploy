/* Crisp 12x12 pixel UI micro-icons (Phase 5.4.0 — replaces Unicode emojis across HUD/modals). */
export type PixelIconName = 'heart' | 'sparkle' | 'star' | 'trophy';

export const PIXEL_ICON_URI: Record<PixelIconName, string> = {
  heart: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAYAAABWdVznAAAAhUlEQVR4nGNgIBdYKYn8t1IS+U+UuJWSyP//u878f+FTgCJppSTy/4VPAYo4o5WSyP+jM3YwvJy0BG5A0DUIe51WDIrBQdeWMLAwMDCgKMamEBkwEetHuIZj994wwpyADwRdW8Jw7N4bRiYGBgYGQppgilGchEsTsmKsAFtQEgS4IpEsAABD5EnlDsZBVwAAAABJRU5ErkJggg==',
  sparkle: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAYAAABWdVznAAAAeklEQVR4nGNgwAISzGX/J5jL/scmx4RNkIGBgWHaVCcGbJowNCSYy/6fNtUJlzmYir+dif///8+T////PPn/7Uw8dqfB3IysGF0TTCMjshM4DVqx2vz9QjUDAwMDQ1b2PtJtIM8P2DThUowRrAtOPmaEu5VYgC+mSQYApzR+GYAqeRQAAAAASUVORK5CYII=',
  star: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAYAAABWdVznAAAAjElEQVR4nGNgwAKslET+WymJ/Mcmh1XxlyMu/78cccGqiYkoU5AAI8xUmMCuRQYM3AYVDAwMDAxfL3QwuMVdgCs+du8NI4uVksj/XYsMcJqILOcWd+E/3AZ8mqCKGY7de8PIBLMK2WpcihkYyPA0EzYnucVdQPHsrkUGKAEDD3ts4Y5TDl/MEh3r2AAAmJFDM256rf8AAAAASUVORK5CYII=',
  trophy: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAwAAAAMCAYAAABWdVznAAAAmElEQVR4nIWRIQ6FMBBEZ2uxVcieoEFWExRn4DSchDN8hSbVPUHlV5X4RUCT8n9ZRlXMvJ1JCZec0QxBPiYCAMrmdbGSH8MU4GMiVZKbbkbTzY8hZzSTM5p9TCRdyXRnNKv8EPtcdB8TqXLQMIUqvfRUSfvW8771XLus3qqIgd/h62L//odK82jbKvUTvgDOHbeAVOVx9JsO9UFFs1j2y3IAAAAASUVORK5CYII=',
};

export function pxIcon(name: PixelIconName, cls = '', alt = ''): string {
  const c = cls ? `px-ic ${cls}` : 'px-ic';
  return `<img class="${c}" src="${PIXEL_ICON_URI[name]}" alt="${alt}">`;
}

import { fromByteArray } from 'base64-js';

export function svgDataUri(asciiSvg: string) {
  return 'data:image/svg+xml;base64,' + fromByteArray(Uint8Array.from(asciiSvg, char => char.charCodeAt(0)));
}

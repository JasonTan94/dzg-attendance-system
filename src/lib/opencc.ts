/**
 * 簡體 → 繁體 conversion (client-side for live UX).
 * The database trigger re-applies conversion server-side as the guarantee;
 * this is only for immediate feedback while typing.
 *
 * Names caveat: variant characters (万/萬, 于/於…) can be legitimate name
 * differences — for name fields, show the converted value and let the user confirm.
 */
import * as OpenCC from 'opencc-js';

const converter: (s: string) => string = OpenCC.Converter({ from: 'cn', to: 'tw' });

export function toTraditional(input: string): string {
  return converter(input);
}

/** Returns true when conversion changed the string (useful to prompt confirmation on names). */
export function wasConverted(input: string): boolean {
  return toTraditional(input) !== input;
}

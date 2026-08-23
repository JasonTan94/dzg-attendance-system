/**
 * Permission bitmask — atomic roles only.
 * 學生（家長） is the implicit baseline every user has; rights = 0 means "no extra privileges".
 * Combinations come from addition: 老師 + 護法組長 = 4 | 2 = 6.
 */
export const RIGHTS = {
  /** 護法 */
  HUFA: 1,
  /** 護法組長 — scoped by profiles.group_id */
  GROUP_LEADER: 2,
  /** 老師 */
  TEACHER: 4,
  /** 管理員／秘書 */
  ADMIN: 8,
} as const;

export type RightBit = (typeof RIGHTS)[keyof typeof RIGHTS];

export const ALL_RIGHTS = RIGHTS.HUFA | RIGHTS.GROUP_LEADER | RIGHTS.TEACHER | RIGHTS.ADMIN; // 15

export function hasRight(rights: number, bit: RightBit): boolean {
  return (rights & bit) !== 0;
}

export function hasAnyRight(rights: number, bits: RightBit[]): boolean {
  return bits.some((b) => hasRight(rights, b));
}

/** Human-readable role labels for a rights value (學生 always included). */
export function describeRights(rights: number): string[] {
  const labels: string[] = ['學生（家長）'];
  if (hasRight(rights, RIGHTS.HUFA)) labels.push('護法');
  if (hasRight(rights, RIGHTS.GROUP_LEADER)) labels.push('護法組長');
  if (hasRight(rights, RIGHTS.TEACHER)) labels.push('老師');
  if (hasRight(rights, RIGHTS.ADMIN)) labels.push('管理員');
  return labels;
}

/**
 * Users log in with IC number; Supabase Auth requires an email identity,
 * so ICs map to a synthetic internal address. Phone+OTP can be added later
 * as an additional identity on the same auth user.
 */
export function icToEmail(ic: string): string {
  const normalized = ic.replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  return `${normalized}@dzg.internal`;
}

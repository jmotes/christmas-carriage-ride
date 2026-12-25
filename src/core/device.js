const usesTouchOnly =
  matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches;

/**
 * True on phones and tablets, and when the address has `?lite`: fewer boughs and flakes, cheaper shading.
 */
export const IS_LITE = /[?&]lite/.test(location.search) || usesTouchOnly;

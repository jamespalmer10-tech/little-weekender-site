/**
 * Listing order for a week. A featured event leads, then the usual date order.
 * Events with no featured flag stay in the order they already had.
 */

export function featuredFirst(a: { featured?: boolean }, b: { featured?: boolean }): number {
  return Number(b.featured === true) - Number(a.featured === true);
}

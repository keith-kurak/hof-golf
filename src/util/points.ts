/** Points with a sign: "+3", "+0", "-20". */
export function formatPoints(points: number): string {
  return points < 0 ? String(points) : `+${points}`;
}

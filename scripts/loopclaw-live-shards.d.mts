export const LOOPCLAW: string
export const DEFAULT_SECONDS: number
export function liveTestFiles(dir?: string): string[]
export function measuredSeconds(): Record<string, number>
export function secondsOf(file: string, durations: Record<string, number>): number
export function planLiveShards(
  files: Iterable<string>,
  durations: Record<string, number>,
  count: number,
): { seconds: number; files: string[] }[]

import type { Stats } from "node:fs";

export function isAppleDoubleSidecar(path: string, info?: Stats): boolean;
export function reviewedTar(root: string, members: ReadonlyArray<{ file: string; mode: string }>, prefix: string): Buffer;

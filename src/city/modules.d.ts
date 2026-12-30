declare module 'three/src/extras/lib/earcut.js' { export default function earcut(data: ArrayLike<number>, holes?: number[], dim?: number): number[] }
declare module 'node:fs' { // for city.test.ts, which runs in Node
  export function existsSync(f: string): boolean;
  export function readFileSync(f: string): Uint8Array; export function writeFileSync(p: string, d: string): void;
  export function readFileSync(f: string, encoding: 'utf8'): string; export function writeFileSync(p: string, d: string): void;
  export function readdirSync(f: string): string[];
  export function statSync(f: string): { size: number };
}

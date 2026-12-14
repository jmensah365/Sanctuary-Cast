// VIOLATION pure-module-no-platform: a pure module touching the file system
import { existsSync } from 'node:fs';
export const has = (p: string): boolean => existsSync(p);

// VIOLATION kernel-only-contracts
import { load } from '../../store/src/index.ts';
export const log = (s: string): void => void load(s);

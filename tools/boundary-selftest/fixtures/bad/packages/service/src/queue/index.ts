// VIOLATION no-cross-feature-module: queue imports the service module in the same package
import { state } from '../service/index.ts';
export const q = state;

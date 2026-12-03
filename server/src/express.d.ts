import type { AppContext } from './models/app-context.model.js';

declare global {
  namespace Express {
    interface Locals {
      context: AppContext;
    }
  }
}

import { AsyncLocalStorage } from "node:async_hooks";

type BackgroundContext = { waitUntil?: (promise: Promise<unknown>) => void };
export const requestContext = new AsyncLocalStorage<BackgroundContext>();
export function backgroundContext(ctx: unknown): BackgroundContext {
  if (ctx && typeof ctx === "object" && "waitUntil" in ctx && typeof ctx.waitUntil === "function") {
    const wait = ctx.waitUntil.bind(ctx);
    return { waitUntil: promise => wait(promise) };
  }
  return {};
}
export function deferWork(work: Promise<unknown>): boolean {
  const context = requestContext.getStore();
  if (!context?.waitUntil) return false;
  context.waitUntil(work); return true;
}
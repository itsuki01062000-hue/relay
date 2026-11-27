// Demo build: no proxy server, so no proxy engines. Same exports as the full version.
import { bus } from '../core/bus.js';

export const ENGINE_NAMES = { scramjet: 'Scramjet', uv: 'Ultraviolet', lite: 'Lite' };
export const engine = { status: 'ready', active: 'lite', available: { scramjet: false, uv: false, lite: false }, errors: {}, controller: null, swSupported: false };
export const whenReady = () => Promise.resolve();
export const ensureEngine = async () => false;
export async function initEngine() { bus.emit('engine', engine); }
export async function useEngine() { return engine.active; }
export const decodeProxyURL = () => null;
export const serverFetch = (url, init) => fetch(url, init); // APIs like Open-Meteo allow direct calls
export const iconURL = () => '';

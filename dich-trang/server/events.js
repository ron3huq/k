import { EventEmitter } from 'node:events';

/** In-process event bus → Server-Sent Events to the UI (real-time progress). */
export const bus = new EventEmitter();
bus.setMaxListeners(0);
export function emit(type, data) { bus.emit('event', { type, data, at: Date.now() }); }

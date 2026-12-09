/** Engine → UI event channel (the engine runs in a Web Worker; events are posted to the page). */
let post = () => {};
export function setEventSink(fn) { post = fn; }
export function emit(type, data) { try { post({ type, data, at: Date.now() }); } catch { /* never throw from events */ } }

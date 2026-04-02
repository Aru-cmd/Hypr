// ─── core/reactivity.ts ───────────────────────────────────────────────────────

type Subscriber = () => void;

let currentEffect: Subscriber | null = null;
const effectCleanups = new WeakMap<Subscriber, Set<Set<Subscriber>>>();

export function signal<T>(initialValue: T) {
  let _val = initialValue;
  const subs = new Set<Subscriber>();

  return {
    get value() {
      if (currentEffect) {
        subs.add(currentEffect);
        // track which sub-sets this effect is in (for cleanup)
        if (!effectCleanups.has(currentEffect))
          effectCleanups.set(currentEffect, new Set());
        effectCleanups.get(currentEffect)!.add(subs);
      }
      return _val;
    },
    set value(v: T) {
      if (v === _val) return;
      _val = v;
      [...subs].forEach(fn => fn());
    },
    peek: () => _val,
  };
}

export type Signal<T> = ReturnType<typeof signal<T>>;

export function effect(fn: Subscriber): () => void {
  const wrapped = () => {
    // cleanup previous subscriptions before re-running
    effectCleanups.get(wrapped)?.forEach(subs => subs.delete(wrapped));
    currentEffect = wrapped;
    try { fn(); }
    finally { currentEffect = null; }
  };
  wrapped();
  return () => {
    effectCleanups.get(wrapped)?.forEach(subs => subs.delete(wrapped));
  };
}

export function computed<T>(fn: () => T): Signal<T> {
  const s = signal<T>(undefined as T);
  effect(() => { s.value = fn(); });
  return s;
}

// $watch — run callback when a signal's value changes (skips initial run)
export function watch<T>(sig: Signal<T>, cb: (newVal: T, oldVal: T) => void): () => void {
  let old = sig.peek();
  return effect(() => {
    const next = sig.value;
    if (next !== old) { cb(next, old); old = next; }
  });
}

// $nextTick — run after current microtask queue (post-DOM-update)
export function nextTick(fn: () => void): Promise<void> {
  return Promise.resolve().then(fn);
}

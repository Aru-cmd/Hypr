// ─── core/component.ts ────────────────────────────────────────────────────────

import { walkEl, type Context } from "./directives";
import { nextTick, watch, signal } from "./reactivity";

type SetupFn = (props: Record<string, any>, el: Element) => Record<string, any>;

interface ComponentOptions {
  setup: SetupFn;
  onMount?: (ctx: Context, el: Element) => void;
  onUnmount?: (ctx: Context, el: Element) => void;
}

const registry = new Map<string, ComponentOptions>();

export function defineComponent(name: string, options: ComponentOptions): void {
  registry.set(name, options);
}

function mountEl(el: Element, parentCtx: Context | null = null): void {
  const name = el.getAttribute("x-data");
  if (!name) return;

  const options = registry.get(name);
  if (!options) {
    console.warn(`[hypr] Component not found: "${name}"`);
    return;
  }

  // ─── Extract Props from parent attributes
  // Attributes starting with ":" or "x-bind:" are treated as reactive props
  const props: Record<string, any> = {};
  if (parentCtx) {
    Array.from(el.attributes).forEach(attr => {
      if (attr.name.startsWith(":") || attr.name.startsWith("x-bind:")) {
        const propName = attr.name.startsWith(":") ? attr.name.slice(1) : attr.name.slice(7);
        // Create a signal for the prop that tracks the parent's value
        const s = signal(undefined);
        watch(signal(() => {
          // Wrap evaluation in a signal-like getter
          try {
            return new Function(...Object.keys(parentCtx), `return (${attr.value})`)(...Object.values(parentCtx));
          } catch { return undefined; }
        }), (v) => { s.value = v; });
        
        // Initial value
        try {
          s.value = new Function(...Object.keys(parentCtx), `return (${attr.value})`)(...Object.values(parentCtx));
        } catch {}
        
        props[propName] = s;
      } else if (!attr.name.startsWith("x-")) {
        // Static props
        props[attr.name] = attr.value;
      }
    });
  }

  const userCtx = options.setup(props, el);
// ── Magic properties
  const magic: Context = {
    $el: el,
    $refs: {},
    $props: props,

    // Improved $animate with Pro Engine features
    $animate(target: HTMLElement | string | NodeList, keyframes: any, options?: any) {
      const elements = typeof target === "string" ? el.querySelectorAll(target) : target;
      // Import the internal animate from directives (we'll expose it)
      return (window as any).Hypr.animate(elements, keyframes, options);
    },

    // Timeline for sequencing: this.$timeline().add(...).add(...)
    $timeline() {
      let chain = Promise.resolve();
      const tl = {
        add(target: any, keyframes: any, options: any) {
          chain = chain.then(() => (window as any).Hypr.animate(target, keyframes, options).finished);
          return tl;
        },
        finished: () => chain
      };
      return tl;
    },

    $dispatch(eventName: string, detail?: any) {
...
      el.dispatchEvent(new CustomEvent(eventName, { detail, bubbles: true, composed: true }));
    },

    $nextTick(fn?: () => void) {
      return fn ? nextTick(fn) : nextTick(() => {});
    },

    $watch(sig: any, cb: (n: any, o: any) => void) {
      return watch(sig, cb);
    },
  };

  const ctx: Context = { ...userCtx, ...magic };

  // When walking, if we hit another [x-data], it's a child component
  // We pass current ctx as parentCtx
  walkEl(el, ctx, (childEl) => {
    if (childEl.hasAttribute("x-data")) {
      mountEl(childEl, ctx);
      return true; // consumed
    }
    return false;
  });

  options.onMount?.(ctx, el);

  if (options.onUnmount) {
    const obs = new MutationObserver(() => {
      if (!document.contains(el)) {
        options.onUnmount!(ctx, el);
        obs.disconnect();
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }
}

export function mount(root: Element | Document = document): void {
  // Only mount top-level components; children are handled recursively
  const elements = root.querySelectorAll("[x-data]");
  elements.forEach(el => {
    // Only mount if it's not already inside another [x-data] that hasn't been mounted
    let parent = el.parentElement;
    let isNested = false;
    while (parent) {
      if (parent.hasAttribute("x-data")) { isNested = true; break; }
      parent = parent.parentElement;
    }
    if (!isNested) mountEl(el);
  });
}

export function autoMount(): void {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => mount());
  } else {
    mount();
  }
}

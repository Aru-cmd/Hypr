// ─── core/directives.ts ───────────────────────────────────────────────────────

import { effect, nextTick, watch, signal } from "./reactivity";

export type Context = Record<string, any>;

const fnCache = new Map<string, Function>();

function getFn(ctx: Context, expr: string, isStatement = false): Function {
  const keys = Object.keys(ctx);
  const cacheKey = `${keys.join(",")}${isStatement ? "!" : "?"}${expr}`;
  if (!fnCache.has(cacheKey)) {
    try {
      fnCache.set(cacheKey, new Function(...keys, isStatement ? expr : `return (${expr})`));
    } catch (e) {
      console.error(`[hypr] Failed to parse: ${expr}`, e);
      return () => {};
    }
  }
  return fnCache.get(cacheKey)!;
}

function resolve(ctx: Context, path: string): any {
  return path.split(".").reduce((o, k) => o?.[k], ctx);
}

function evaluate(ctx: Context, expr: string): any {
  return getFn(ctx, expr)(...Object.values(ctx));
}

function invoke(ctx: Context, expr: string): void {
  getFn(ctx, expr, true)(...Object.values(ctx));
}

// ─── Intersection Observer for x-intersect
const intersectObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      const el = entry.target as HTMLElement;
      const config = el.getAttribute("x-intersect") || "{}";
      const options = {
        duration: parseInt(el.getAttribute("x-intersect.duration") || "600"),
        easing: el.getAttribute("x-intersect.easing") || "out",
        delay: parseInt(el.getAttribute("x-intersect.delay") || "0")
      };
      (window as any).Hypr.animate(el, evaluate((el as any)._hyprCtx, config), options);
      if (el.hasAttribute("x-intersect.once")) intersectObserver.unobserve(el);
    }
  });
}, { threshold: 0.1 });

// ─── FLIP Engine for Layout Transitions
function flip(elements: Element[], action: () => void) {
  const rects = new Map<Element, DOMRect>();
  elements.forEach(el => rects.set(el, el.getBoundingClientRect()));
  
  action();
  
  elements.forEach(el => {
    const first = rects.get(el);
    const last = el.getBoundingClientRect();
    if (!first) return;
    
    const dx = first.left - last.left;
    const dy = first.top - last.top;
    if (dx === 0 && dy === 0) return;
    
    el.animate([
      { transform: `translate(${dx}px, ${dy}px)` },
      { transform: "translate(0, 0)" }
    ], { duration: 400, easing: "cubic-bezier(0.2, 0, 0, 1)" });
  });
}

// ─── Animation Engine Pro
const EASINGS: Record<string, string> = {
  elastic: "cubic-bezier(0.5, -0.5, 0.5, 1.5)",
  bounce: "cubic-bezier(0.175, 0.885, 0.32, 1.275)",
  back: "cubic-bezier(0.6, -0.28, 0.735, 0.045)",
  in: "ease-in",
  out: "ease-out",
  inOut: "ease-in-out",
  linear: "linear"
};

export function animate(targets: Element | Element[] | NodeList, keyframes: any, options: any = {}) {
  const elements = targets instanceof NodeList ? Array.from(targets) : (Array.isArray(targets) ? targets : [targets]);
  const stagger = options.stagger || 0;
  const duration = options.duration || 400;
  const easing = EASINGS[options.easing] || options.easing || "ease-out";

  const animations: Animation[] = [];

  elements.forEach((el, i) => {
    const node = el as HTMLElement;
    const processed: any = {};
    const transforms: string[] = [];

    for (const [k, v] of Object.entries(keyframes)) {
      if (k === "x") transforms.push(`translateX(${typeof v === "number" ? v + "px" : v})`);
      else if (k === "y") transforms.push(`translateY(${typeof v === "number" ? v + "px" : v})`);
      else if (k === "r") transforms.push(`rotate(${typeof v === "number" ? v + "deg" : v})`);
      else if (k === "s") transforms.push(`scale(${v})`);
      else if (k === "skewX") transforms.push(`skewX(${v}deg)`);
      else if (k === "skewY") transforms.push(`skewY(${v}deg)`);
      else processed[k] = v;
    }

    if (transforms.length) processed.transform = transforms.join(" ");

    const finalKeyframes: any[] = [];
    const keys = Object.keys(processed);
    const isKeyframes = Object.values(processed).some(Array.isArray);

    if (isKeyframes) {
      const length = (Object.values(processed).find(Array.isArray) as any[]).length;
      for (let j = 0; j < length; j++) {
        const frame: any = {};
        keys.forEach(k => {
          const val = processed[k];
          frame[k] = Array.isArray(val) ? val[j] : val;
        });
        finalKeyframes.push(frame);
      }
    } else {
      finalKeyframes.push(processed);
    }

    const anim = node.animate(finalKeyframes, {
      duration,
      easing,
      delay: (options.delay || 0) + (i * stagger),
      fill: options.fill || "forwards",
      iterations: options.loop ? Infinity : (options.iterations || 1),
      direction: options.alternate ? "alternate" : "normal"
    });

    animations.push(anim);
  });

  return {
    animations,
    finished: Promise.all(animations.map(a => a.finished)),
    pause: () => animations.forEach(a => a.pause()),
    play: () => animations.forEach(a => a.play()),
    reverse: () => animations.forEach(a => a.reverse()),
    cancel: () => animations.forEach(a => a.cancel())
  };
}

import { currentPath, navigate, getComponentForPath } from "./router";

// Expose to window for components and directives
(window as any).Hypr = { animate, currentPath, navigate, getComponentForPath };

// ── Built-in directives
const DIRECTIVES: Record<string, (el: Element, expr: string, ctx: Context, arg?: string) => void> = {
"x-link"(el, _expr, _ctx) {
  el.addEventListener("click", (e) => {
    e.preventDefault();
    const href = (el as HTMLAnchorElement).getAttribute("href");
    if (href) (window as any).Hypr.navigate(href);
  });
},

"x-router"(el, _expr, ctx) {
  const marker = document.createComment("x-router");
  el.replaceWith(marker);

  let currentEl: Element | null = null;
  let currentName: string | null = null;

  effect(() => {
    const path = (window as any).Hypr.currentPath.value;
    const componentName = (window as any).Hypr.getComponentForPath(path);

    if (componentName === currentName) return;

    const swap = () => {
      // Outgoing transition
      if (currentEl) {
        (window as any).Hypr.animate(currentEl, { opacity: 0, x: -20 }, { duration: 300 }).finished.then(() => {
          currentEl?.remove();

          // Incoming transition
          if (componentName) {
            const fresh = document.createElement("div");
            fresh.setAttribute("x-data", componentName);
            walkEl(fresh, ctx);
            marker.after(fresh);
            currentEl = fresh;
            currentName = componentName;
            (window as any).Hypr.animate(fresh, { opacity: [0, 1], x: [20, 0] }, { duration: 400 });
          }
        });
      } else if (componentName) {
        // First load
        const fresh = document.createElement("div");
        fresh.setAttribute("x-data", componentName);
        walkEl(fresh, ctx);
        marker.after(fresh);
        currentEl = fresh;
        currentName = componentName;
        (window as any).Hypr.animate(fresh, { opacity: [0, 1] }, { duration: 400 });
      }
    };

    swap();
  });
},

"x-intersect"(el, expr, ctx) {
...

    (el as any)._hyprCtx = ctx; 
    intersectObserver.observe(el);
  },

  "x-draw"(el, _expr, _ctx) {
    const path = el as SVGPathElement;
    const length = path.getTotalLength();
    path.style.strokeDasharray = `${length}`;
    path.style.strokeDashoffset = `${length}`;
    nextTick(() => {
      path.animate([{ strokeDashoffset: 0 }], { duration: 1000, easing: "ease-in-out", fill: "forwards" });
    });
  },

  "x-animate"(el, expr, ctx, arg) {
    const getOptions = () => {
      const staggerAttr = el.getAttribute("x-animate.stagger");
      const durationAttr = el.getAttribute("x-animate.duration");
      return {
        stagger: staggerAttr ? parseInt(staggerAttr) : 0,
        duration: durationAttr ? parseInt(durationAttr) : 400,
        easing: el.getAttribute("x-animate.easing") || "ease-out"
      };
    };

    if (arg === "trigger") {
      const config = el.getAttribute("x-animate") || "{}";
      watch(signal(() => evaluate(ctx, expr)), () => {
        animate(el, evaluate(ctx, config), getOptions());
      });
    } else {
      nextTick(() => {
        const keyframes = evaluate(ctx, expr);
        const stagger = getOptions().stagger;
        const targets = stagger ? el.children : el;
        animate(targets, keyframes, getOptions());
      });
    }
  },

  "x-text"(el, expr, ctx) {
    effect(() => { el.textContent = String(evaluate(ctx, expr) ?? ""); });
  },

  "x-html"(el, expr, ctx) {
    effect(() => { (el as HTMLElement).innerHTML = String(evaluate(ctx, expr) ?? ""); });
  },

  "x-show"(el, expr, ctx) {
    effect(() => {
      const visible = !!evaluate(ctx, expr);
      if (el.hasAttribute("x-transition")) {
        applyTransition(el as HTMLElement, visible);
      } else {
        (el as HTMLElement).style.display = visible ? "" : "none";
      }
    });
  },

  "x-if"(el, expr, ctx) {
    const marker = document.createComment(`x-if`);
    const clone = el.cloneNode(true) as Element;
    clone.removeAttribute("x-if");
    let mounted = true;

    el.replaceWith(marker);
    marker.after(el);

    effect(() => {
      const show = !!evaluate(ctx, expr);
      if (show && !mounted) {
        const fresh = clone.cloneNode(true) as Element;
        walkEl(fresh, ctx);
        marker.after(fresh);
        mounted = true;
      } else if (!show && mounted) {
        marker.nextSibling?.remove();
        mounted = false;
      }
    });
  },

  "x-init"(el, expr, ctx) {
    invoke(ctx, expr);
  },

  "x-ref"() {},

  "x-bind"(el, expr, ctx, attr) {
    if (!attr) {
      effect(() => {
        const map = evaluate(ctx, expr);
        if (typeof map === "object") {
          for (const [k, v] of Object.entries(map)) {
            if (v == null || v === false) el.removeAttribute(k);
            else el.setAttribute(k, v === true ? "" : String(v));
          }
        }
      });
      return;
    }
    effect(() => {
      const v = evaluate(ctx, expr);
      if (v == null || v === false) el.removeAttribute(attr);
      else el.setAttribute(attr, v === true ? "" : String(v));
    });
  },

  "x-model"(el, expr, ctx) {
    const sig = resolve(ctx, expr);
    if (!sig) return;
    const input = el as HTMLInputElement;
    const isCheckbox = input.type === "checkbox";
    const isRadio = input.type === "radio";

    effect(() => {
      if (isCheckbox) input.checked = Boolean(sig.value);
      else if (isRadio) input.checked = (sig.value === input.value);
      else input.value = String(sig.value ?? "");
    });

    el.addEventListener("input", () => {
      if (isCheckbox) sig.value = input.checked;
      else if (isRadio) { if (input.checked) sig.value = input.value; }
      else sig.value = input.value;
    });
  },

  "x-class"(el, expr, ctx) {
    effect(() => {
      const map = evaluate(ctx, expr);
      if (!map || typeof map !== "object") return;
      for (const [cls, active] of Object.entries(map))
        el.classList.toggle(cls, Boolean(active));
    });
  },

  "x-for"(el, expr, ctx) {
    const match = expr.match(/^(\w+)(?:,\s*(\w+))?\s+in\s+(.+)$/);
    if (!match) return;
    const [, itemKey, indexKey, listExpr] = match;
    const keyExpr = el.getAttribute(":key") || el.getAttribute("x-key") || null;
    const template = el.cloneNode(true) as Element;
    template.removeAttribute("x-for");
    template.removeAttribute(":key");
    template.removeAttribute("x-key");

    const marker = document.createComment(`x-for: ${expr}`);
    el.replaceWith(marker);

    let keyedMap = new Map<any, Element>();

    effect(() => {
      const list: any[] = evaluate(ctx, listExpr) ?? [];
      const newMap = new Map<any, Element>();
      const fragment = document.createDocumentFragment();

      flip(Array.from(keyedMap.values()), () => {
        list.forEach((item, i) => {
          const childCtx = { ...ctx, [itemKey]: item, ...(indexKey ? { [indexKey]: i } : {}), $index: i };
          const key = keyExpr ? getFn(childCtx, keyExpr)(...Object.values(childCtx)) : i;

          let node = keyedMap.get(key);
          if (!node) {
            node = template.cloneNode(true) as Element;
            walkEl(node, childCtx);
          }
          newMap.set(key, node);
          fragment.appendChild(node);
        });

        keyedMap.forEach((node, key) => { if (!newMap.has(key)) node.remove(); });
        keyedMap = newMap;
        marker.after(fragment);
      });
    });
  },

  "x-transition"() {},
  "x-cloak"() {},
};

function applyTransition(el: HTMLElement, visible: boolean) {
  const transition = el.getAttribute("x-transition");
  
  if (!transition) {
    if (visible) {
      el.style.display = "";
      el.style.opacity = "0";
      el.style.transform = "translateY(-4px)";
      el.style.transition = "opacity 0.2s, transform 0.2s";
      requestAnimationFrame(() => { el.style.opacity = "1"; el.style.transform = "translateY(0)"; });
    } else {
      el.style.opacity = "0";
      el.style.transform = "translateY(-4px)";
      el.addEventListener("transitionend", () => { el.style.display = "none"; }, { once: true });
    }
    return;
  }

  const config: Record<string, string> = {};
  transition.split(" ").forEach(p => { const [k, v] = p.split(":"); if (k && v) config[k] = v; });

  if (visible) {
    el.style.display = "";
    if (config.enter) {
      el.classList.add(...config.enter.split(","));
      nextTick(() => el.classList.remove(...config.enter.split(",")));
    }
  } else {
    if (config.leave) {
      el.classList.add(...config.leave.split(","));
      el.addEventListener("transitionend", () => {
        el.style.display = "none";
        el.classList.remove(...config.leave.split(","));
      }, { once: true });
    } else el.style.display = "none";
  }
}

export function walkEl(el: Element, ctx: Context, onChild?: (el: Element) => boolean) {
  if (!ctx.$refs) ctx.$refs = {};
  const refAttr = el.getAttribute("x-ref");
  if (refAttr) ctx.$refs[refAttr] = el;

  const attrs = Array.from(el.attributes);

  for (const { name, value } of attrs) {
    if (name.startsWith("x-on:") || name.startsWith("@")) {
      const event = name.startsWith("@") ? name.slice(1) : name.slice(5);
      const [evName, ...mods] = event.split(".");
      
      const handler = (e: Event) => {
        if (mods.includes("prevent")) e.preventDefault();
        if (mods.includes("stop")) e.stopPropagation();
        if (mods.includes("self") && e.target !== el) return;
        
        ctx.$event = e;
        invoke(ctx, value);
        delete ctx.$event;
      };

      const target = mods.includes("window") ? window : (mods.includes("document") ? document : el);
      
      let finalHandler = handler;
      if (mods.includes("debounce")) {
        const delay = parseInt(mods.find(m => m.endsWith("ms")) || "250");
        let timer: any;
        finalHandler = (e: Event) => {
          clearTimeout(timer);
          timer = setTimeout(() => handler(e), delay);
        };
      }

      target.addEventListener(evName, finalHandler);
      continue;
    }

    if (name.startsWith("x-bind:") || (name.startsWith(":") && !name.startsWith(":key"))) {
      const attr = name.startsWith(":") ? name.slice(1) : name.slice(7);
      (DIRECTIVES["x-bind"] as any)(el, value, ctx, attr);
      continue;
    }

    if (name in DIRECTIVES) (DIRECTIVES[name] as any)(el, value, ctx);
  }

  el.removeAttribute("x-cloak");

  if (!attrs.some(a => a.name === "x-for" || a.name === "x-if")) {
    Array.from(el.children).forEach(child => {
      if (onChild && onChild(child)) return;
      walkEl(child, ctx, onChild);
    });
  }
}

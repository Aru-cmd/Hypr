# Hypr Framework

Hypr is a lightweight, reactive frontend framework (v0.2.0) that combines a signal-based reactivity system with declarative HTML directives. It is heavily inspired by Alpine.js and Preact.

## Project Overview

- **Core Philosophy:** Minimalist, DOM-centric, and reactive.
- **Main Technologies:** TypeScript, Native DOM API.
- **Architecture:**
    - `core/reactivity.ts`: A custom signal-based reactivity engine (`signal`, `effect`, `computed`).
    - `core/component.ts`: Component lifecycle management (`defineComponent`, `mount`) and "magic" property injection.
    - `core/directives.ts`: Directive implementation (`x-text`, `x-model`, `x-for`, `x-if`, etc.) and DOM traversal logic (`walkEl`).
    - `index.ts`: Public API exposing reactivity and component utilities.

## Building and Running

No standard build configuration (e.g., `package.json`, `tsconfig.json`) was found in the root. 

- **TODO:** Identify the build system or bundler used to distribute the library.
- **Running:** The framework is likely intended to be imported as a module or bundled for browser use.

## Development Conventions

### Directives
Directives use the `x-` prefix and are defined in `core/directives.ts`. 
- Supported: `x-text`, `x-html`, `x-show`, `x-if`, `x-init`, `x-model`, `x-class`, `x-for`, `x-bind`, `x-on`.
- Shorthands: `@click` for `x-on:click`, `:attr` for `x-bind:attr`.

### Reactivity
Uses a granular signal system.
- `signal(val)`: Creates a reactive state.
- `effect(fn)`: Runs a function and tracks dependencies.
- `computed(fn)`: Creates a derived signal.

### Components
Defined using `x-data` in HTML and registered via `defineComponent(name, options)`.
- **Magic Properties:** `$el`, `$refs`, `$dispatch`, `$nextTick`, `$watch`.

### Code Style
- Use TypeScript for all core logic.
- Prefer functional patterns for reactivity and directive resolution.
- Ensure new directives are added to the `DIRECTIVES` map in `core/directives.ts`.

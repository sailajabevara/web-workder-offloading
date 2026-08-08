# Web Worker Performance Offloading

React + Vite app demonstrating a Sieve of Eratosthenes (limit 10,000,000) run on the
main thread vs. offloaded to a Web Worker.

## Run

```bash
npm install
npm run dev
```

Open the printed local URL (default `http://localhost:5173`).

## Build

```bash
npm run build
npm run preview
```

## Structure

```
index.html
vite.config.js
package.json
public/
  prime.worker.js       # Web Worker — plain script, not bundled
src/
  main.jsx
  App.jsx
  ComputationOffloader.jsx   # all UI + worker wiring
  index.css
```

## Key implementation notes

- **Spinner (`data-testid="css-animation"`)** is rotated via `requestAnimationFrame`
  writing directly to the element's `transform` style, not a CSS `@keyframes`
  animation. This is deliberate: a pure CSS transform animation can be promoted to
  the compositor thread and keep running even while the main JS thread is
  synchronously blocked, which would make the "freeze on main-thread work" test
  unreliable. Driving it from `requestAnimationFrame` ties it directly to the main
  thread's event loop, so it genuinely stalls when the thread is busy and resumes
  the moment it's free — including while the Web Worker computation is in progress.
- **`prime.worker.js`** lives in `public/` so Vite copies it as-is (not bundled),
  and is instantiated with `new Worker('/prime.worker.js')`, which the browser
  fetches as a separate script — visible as its own network request.
- The worker posts `{ type: 'progress', percent }` messages throughout both the
  sieve-marking phase and the counting phase, and a final
  `{ type: 'result', data, time }` message. The main thread never runs the sieve
  itself when using the worker path.
- The worker instance is created once via `useRef` inside a `useEffect` on mount,
  with a cleanup function that calls `worker.terminate()` on unmount.
- All required `data-testid` attributes are present: `run-main-thread-btn`,
  `run-worker-btn`, `css-animation`, `progress-bar`, `result-display`,
  `main-thread-time`, `worker-time`.

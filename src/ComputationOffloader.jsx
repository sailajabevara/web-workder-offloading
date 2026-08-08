import { useEffect, useRef, useState } from 'react';

const LIMIT = 10000000; // Sieve of Eratosthenes upper bound (>= 10,000,000 per spec)

// Plain, synchronous sieve — used to demonstrate main-thread blocking.
// No progress reporting: this function is expected to freeze the UI while it runs.
function sieveBlocking(limit) {
  const isPrime = new Uint8Array(limit + 1).fill(1);
  isPrime[0] = 0;
  if (limit >= 1) isPrime[1] = 0;

  const sqrtLimit = Math.floor(Math.sqrt(limit));
  for (let p = 2; p <= sqrtLimit; p++) {
    if (isPrime[p]) {
      for (let multiple = p * p; multiple <= limit; multiple += p) {
        isPrime[multiple] = 0;
      }
    }
  }

  let count = 0;
  for (let i = 0; i <= limit; i++) {
    if (isPrime[i]) count++;
  }
  return count;
}

export default function ComputationOffloader() {
  const workerRef = useRef(null);
  const spinnerRef = useRef(null);

  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState(null);
  const [mainThreadTime, setMainThreadTime] = useState(null);
  const [workerTime, setWorkerTime] = useState(null);
  const [mainRunning, setMainRunning] = useState(false);
  const [workerRunning, setWorkerRunning] = useState(false);

  // Set up the worker once on mount, tear it down on unmount.
  useEffect(() => {
    const worker = new Worker('/prime.worker.js');

    worker.onmessage = (e) => {
      const { type, percent, data, time } = e.data;
      if (type === 'progress') {
        setProgress(percent);
      } else if (type === 'result') {
        setResult(data);
        setWorkerTime(time);
        setWorkerRunning(false);
      }
    };

    workerRef.current = worker;

    return () => {
      worker.terminate();
    };
  }, []);

  // Drive the spinner rotation with requestAnimationFrame instead of a CSS
  // @keyframes animation. rAF callbacks are only serviced when the main
  // thread is free to process the event loop, so this spinner genuinely
  // stalls when the main thread is blocked by a synchronous computation —
  // a pure CSS/compositor-driven transform animation would NOT reliably
  // freeze under that same condition.
  useEffect(() => {
    let rafId;
    const startTime = performance.now();

    function tick(now) {
      const elapsedSeconds = (now - startTime) / 1000;
      const degrees = elapsedSeconds * 180; // half a turn per second
      if (spinnerRef.current) {
        spinnerRef.current.style.transform = `rotate(${degrees}deg)`;
      }
      rafId = requestAnimationFrame(tick);
    }

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const runOnMainThread = () => {
    setMainRunning(true);
    // Yield one frame so the "running" state / spinner-freeze is visible
    // before the blocking call locks the thread.
    requestAnimationFrame(() => {
      const start = performance.now();
      const count = sieveBlocking(LIMIT);
      const elapsed = performance.now() - start;
      setResult(count);
      setMainThreadTime(elapsed);
      setMainRunning(false);
    });
  };

  const runOnWorker = () => {
    setProgress(0);
    setWorkerRunning(true);
    workerRef.current.postMessage({ command: 'start', limit: LIMIT });
  };

  return (
    <div className="page">
      <div className="grid-overlay" aria-hidden="true" />

      <header className="hero">
        <span className="eyebrow">JS is single-threaded — until it isn't</span>
        <h1>
          One thread freezes.
          <br />
          Two threads don't.
        </h1>
        <p className="lede">
          Both buttons below run the exact same workload: a Sieve of Eratosthenes up to{' '}
          <strong>{LIMIT.toLocaleString()}</strong>. One runs it on the UI thread. The other
          hands it to a Web Worker. Watch the spinner to see the difference.
        </p>
      </header>

      <section className="pulse-row">
        <div className="pulse-label">
          <span ref={spinnerRef} className="loader" data-testid="css-animation" />
          <div>
            <div className="pulse-title">Main thread pulse</div>
            <div className="pulse-sub">
              {mainRunning ? 'Frozen — thread is blocked' : 'Running — thread is free'}
            </div>
          </div>
        </div>
      </section>

      <section className="lanes">
        <article className="lane lane--main">
          <div className="lane-head">
            <span className="lane-index">01</span>
            <h2>Main Thread</h2>
          </div>
          <p className="lane-copy">
            Runs the sieve directly inside the click handler. There's nowhere for the browser
            to breathe, so rendering stalls until it's done.
          </p>
          <button
            className="btn btn--main"
            data-testid="run-main-thread-btn"
            onClick={runOnMainThread}
            disabled={mainRunning}
          >
            {mainRunning ? 'Blocking UI…' : 'Run on Main Thread'}
          </button>
          <div className="metric">
            <span className="metric-label">Execution time</span>
            <span className="metric-value" data-testid="main-thread-time">
              {mainThreadTime !== null ? `${mainThreadTime.toFixed(1)} ms` : 'Not run yet'}
            </span>
          </div>
        </article>

        <article className="lane lane--worker">
          <div className="lane-head">
            <span className="lane-index">02</span>
            <h2>Web Worker</h2>
          </div>
          <p className="lane-copy">
            Delegates the sieve to <code>prime.worker.js</code> on a background thread.
            Progress arrives via <code>postMessage</code>; the UI stays free the whole time.
          </p>
          <button
            className="btn btn--worker"
            data-testid="run-worker-btn"
            onClick={runOnWorker}
            disabled={workerRunning}
          >
            {workerRunning ? 'Computing in background…' : 'Run with Worker'}
          </button>

          <progress
            className="progress-bar"
            data-testid="progress-bar"
            value={progress}
            max={100}
          />
          <div className="progress-caption">{progress}%</div>

          <div className="metric">
            <span className="metric-label">Execution time</span>
            <span className="metric-value" data-testid="worker-time">
              {workerTime !== null ? `${workerTime.toFixed(1)} ms` : 'Not run yet'}
            </span>
          </div>
        </article>
      </section>

      <section className="result-panel">
        <span className="metric-label">Primes found (latest run)</span>
        <div className="result-value" data-testid="result-display">
          {result !== null ? result.toLocaleString() : 'No result yet'}
        </div>
      </section>

      <footer className="foot-note">
        Tip: click <em>Run on Main Thread</em> first and watch the spinner lock up. Then click{' '}
        <em>Run with Worker</em> and watch it keep spinning through the whole computation.
      </footer>
    </div>
  );
}

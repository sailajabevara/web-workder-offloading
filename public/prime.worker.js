// prime.worker.js
// Runs in its own background thread. No DOM access here — only postMessage.

self.onmessage = function (e) {
  const { command, limit } = e.data || {};
  if (command === 'start') {
    const start = performance.now();
    const count = sieveWithProgress(limit || 10000000);
    const elapsed = performance.now() - start;
    self.postMessage({ type: 'result', data: count, time: elapsed });
  }
};

function sieveWithProgress(limit) {
  // Boolean array, true = "assumed prime" until proven otherwise.
  const isPrime = new Uint8Array(limit + 1).fill(1);
  isPrime[0] = 0;
  if (limit >= 1) isPrime[1] = 0;

  const sqrtLimit = Math.floor(Math.sqrt(limit));

  // Phase 1 (0% -> 85%): mark composites. This is the expensive part.
  let lastReported = -1;
  for (let p = 2; p <= sqrtLimit; p++) {
    if (isPrime[p]) {
      for (let multiple = p * p; multiple <= limit; multiple += p) {
        isPrime[multiple] = 0;
      }
    }

    const percent = Math.floor((p / sqrtLimit) * 85);
    if (percent !== lastReported) {
      lastReported = percent;
      self.postMessage({ type: 'progress', percent });
    }
  }

  // Phase 2 (85% -> 100%): count primes, chunked so progress keeps moving
  // on very large arrays.
  let count = 0;
  const chunkSize = Math.max(1, Math.floor(limit / 200));
  for (let i = 0; i <= limit; i++) {
    if (isPrime[i]) count++;

    if (i % chunkSize === 0) {
      const percent = 85 + Math.floor((i / limit) * 15);
      if (percent !== lastReported) {
        lastReported = percent;
        self.postMessage({ type: 'progress', percent });
      }
    }
  }

  self.postMessage({ type: 'progress', percent: 100 });
  return count;
}

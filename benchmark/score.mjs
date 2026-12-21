// Score recorded animation frame intervals. CPU timings cannot substitute for them.
const policy = Object.freeze({
  target: 'GeForce RTX 3060 desktop, identified by the browser renderer string',
  width: 1920, height: 1080, seconds: 60, durationToleranceMs: 0.1,
  damagedBlocks: 4, minImpacts: 12, minWaves: 12, minFractures: 32, minPeakFragments: 64,
  minUtilityDepthMetres: .01,
  requiredUtilityCounts: Object.freeze(['pipeHits','powerHits','arcs','trips','bursts','ignitions','sprays','peakBlackouts','peakFlooded']),
  targetFps: 60, fpsTolerance: 0.1, minMeanFps: 59.9, frameBudgetMs: 1000/60,
  jitterToleranceMs: 0.5, maxP99Ms: 1000/60 + 0.5, hitchThresholdMs: 1000/30,
  allowedHitches: 0, allowedDroppedSteps: 0,
  percentiles: 'Nearest rank on all frame intervals in milliseconds',
  onePercentLow: '1000 divided by the mean interval of the slowest 1% of frames rounded up',
  strictZeroOverrun: 'A valid run with no interval above 1000/60 ms and no dropped physics steps'
});

function detected3060(name) {
  return typeof name === 'string' && /\bRTX[ -]*3060\b/i.test(name)
    && !/3060[ _-]*(?:Ti|Super|Laptop|Mobile|Max[ -]?Q)|swiftshader|software|llvmpipe|softpipe|basic render|\bWARP\b|virtualbox|vmware|lavapipe/i.test(name);
}
const count = n => Number.isSafeInteger(n) && n >= 0;

export function scoreRun({
  intervals, renderer, width, height, hidden, droppedSteps, impacts, waves, fractures,
  peakFragments, damagedBlocks, errors, utilities, expectedZones, expectedSeconds = 60
} = {}) {
  const invalid = [], failures = [];
  const isRTX3060 = detected3060(renderer);
  if (!isRTX3060) invalid.push('The browser did not identify a desktop RTX 3060.');
  if (width !== policy.width || height !== policy.height)
    invalid.push('The official run requires a 1920 × 1080 drawing buffer.');
  if (expectedSeconds !== policy.seconds) invalid.push('Only a 60-second run can qualify.');
  if (hidden !== false) invalid.push('Keep the benchmark tab visible throughout the run.');
  if (!Array.isArray(errors) || errors.length) invalid.push('Check the report for runtime errors.');
  if (!count(droppedSteps)) invalid.push('Missing or invalid physics step counter.');
  if (damagedBlocks !== policy.damagedBlocks) invalid.push('All four blocks or vertical zones must take damage.');
  for (const [value, minimum, label] of [
    [impacts, policy.minImpacts, 'impacts'], [waves, policy.minWaves, 'shockwaves'],
    [fractures, policy.minFractures, 'fractured modules'],
    [peakFragments, policy.minPeakFragments, 'peak fragments']
  ]) {
    if (!count(value) || value < minimum) invalid.push('Insufficient workload. Requires at least ' + minimum + ' ' + label + '.');
  }

  if (![16,20].includes(expectedZones) || utilities?.zones !== expectedZones) {
    invalid.push('Utility zone count does not match the scenario.');
  } else {
    const missing = policy.requiredUtilityCounts.filter(name => !count(utilities[name]) || utilities[name] < 1);
    if (missing.length) invalid.push('Missing utility activity (' + missing.join(', ') + ').');
    if (utilities.peakBlackouts > expectedZones || utilities.peakFlooded > expectedZones)
      invalid.push('Utility totals exceed the number of loaded zones.');
    if (!Number.isFinite(utilities.peakDepth) || utilities.peakDepth < policy.minUtilityDepthMetres ||
        !Number.isFinite(utilities.peakWater) || utilities.peakWater <= 0)
      invalid.push('Flooding must reach at least 1 cm with water in the live network.');
  }

  // Sort a copy to preserve the caller's chronological raw samples for diagnostics.
  const input = Array.isArray(intervals) || intervals instanceof Float64Array ? intervals : [];
  const values = Array.from(input);
  const total = values.reduce((sum, ms) => sum + (Number.isFinite(ms) && ms > 0 ? ms : NaN), 0);
  const valid = Number.isFinite(total) && total > 0 && Number.isFinite(1000 * values.length / total);
  const times = valid ? values.sort((a,b) => a - b) : [];
  const frames = times.length;
  const elapsedMs = valid ? total : 0;
  if (!valid || !Number.isFinite(elapsedMs))
    invalid.push('Missing or invalid frame intervals.');
  else if (elapsedMs < policy.seconds * 1000 - policy.durationToleranceMs ||
           elapsedMs - input[frames-1] > policy.seconds * 1000 + policy.durationToleranceMs)
    invalid.push('The frame samples must cover 60 seconds through the first interval reaching the time limit.');

  const rank = p => times[Math.ceil(frames * p) - 1] ?? 0;
  const fps = frames ? 1000 * frames / elapsedMs : 0;
  const slow = times.slice(-Math.ceil(frames / 100));
  const onePercentLow = frames ? 1000 * slow.length / slow.reduce((a, b) => a + b, 0) : 0;
  const overBudget = times.filter(ms => ms > policy.frameBudgetMs).length;
  const hitches = times.filter(ms => ms >= policy.hitchThresholdMs).length;
  const p99 = rank(0.99);
  if (frames && fps < policy.minMeanFps) failures.push('Mean frame rate fell below 59.9 FPS.');
  if (p99 > policy.maxP99Ms) failures.push('The p99 frame interval exceeded the 0.5 ms jitter allowance.');
  if (hitches) failures.push('At least one frame took two 60 Hz refresh periods or more.');
  if (droppedSteps > 0) failures.push('The simulation dropped physics steps.');

  return {
    verdict: invalid.length ? 'INVALID' : failures.length ? 'FAIL' : 'PASS',
    reasons: [...invalid, ...failures], isRTX3060,
    strictZeroOverrun: invalid.length === 0 && overBudget === 0 && droppedSteps === 0,
    fps, p50:rank(0.5), p95:rank(0.95), p99, max:rank(1), onePercentLow,
    overBudget, hitches, frames, elapsedMs, policy
  };
}

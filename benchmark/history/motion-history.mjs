// Scroll events give positions at discrete times; retain the last position at
// or before the exposure window as its baseline.
export function createMotionHistory(exposureMs) {
  let samples = [];

  function reset(time, position) {
    samples = [{ time, position }];
  }

  function record(time, position) {
    samples.push({ time, position });
    const cutoff = time - exposureMs;
    while (samples.length > 1 && samples[1].time <= cutoff) samples.shift();
    return position - samples[0].position;
  }

  return { reset, record };
}

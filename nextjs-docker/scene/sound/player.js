/* The player. It knows nothing of the page: it is given a context, a place to play to and the moments, and then the
   decoded files, each with its table of where every recording lies in it. */
const amplitude = (level) => Math.pow(10, level / 20);
const eitherWay = () => Math.random() * 2 - 1;

/** Everything meets here, in two channels, and nothing clips when many sound at once. */
export function createMixer(context, destination) {
  const input = context.createGain();
  const limiter = context.createDynamicsCompressor();
  const output = context.createGain();
  input.channelCount = 2;
  input.channelCountMode = 'explicit';
  input.gain.value = 0.8;
  limiter.threshold.value = -9;
  limiter.knee.value = 6;
  limiter.ratio.value = 14;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.16;
  /* the limiter makes everything louder of its own accord: this takes it back */
  output.gain.value = 0.6;
  input.connect(limiter).connect(output).connect(destination);
  return input;
}

/** Every decoder puts a little silence in front, each its own. The file begins with a mark, and this says how many
 *  seconds later than it should it comes. */
function delayOf(buffer, mark) {
  const samples = buffer.getChannelData(0);
  const end = Math.min(samples.length, Math.floor(buffer.sampleRate * 0.11));
  let loudest = 0;
  for (let i = 0; i < end; i++) {
    if (Math.abs(samples[i]) > Math.abs(samples[loudest])) loudest = i;
  }
  return loudest / buffer.sampleRate - mark;
}

export function createPlayer({ context, destination, moments }) {
  /* { name: { buffer, delay, takes: [[from, length], …] } }, in seconds */
  const recordings = {};
  const last = {};

  /* On whole samples: between two of them a browser draws a straight line, and the finest highs are gone. */
  const whole = (seconds) => Math.round(seconds * context.sampleRate) / context.sampleRate;

  /* never the same take twice in a row */
  function takeOf(name) {
    const { takes } = recordings[name];
    let i = Math.floor(Math.random() * takes.length);
    if (i === last[name] && takes.length > 1) i = (i + 1) % takes.length;
    last[name] = i;
    return takes[i];
  }

  /* the way of one recording to the others: level, side */
  function lineTo(bus, level, side) {
    const gain = context.createGain();
    gain.gain.value = amplitude(level);
    let end = gain;
    if (side && context.createStereoPanner) {
      end = context.createStereoPanner();
      end.pan.value = side;
      gain.connect(end);
    }
    end.connect(bus);
    return gain;
  }

  return {
    add(buffer, { mark, at }) {
      const delay = delayOf(buffer, mark);
      for (const [name, takes] of Object.entries(at)) recordings[name] = { buffer, delay, takes };
    },

    /** Whether anything of a moment is there yet. */
    has: (name, given) => moments[name].layers(...given).some(([recording]) => recordings[recording]),

    /** Returns a way to end it early. A recording that is not there yet is left out.
     *  @param given  what the layers of the moment ask for
     *  @param into   begin so many seconds after its start, for a moment that is already under way
     *  @param level  in dB, for all of it */
    play(name, given, { into = 0, level = 0 } = {}) {
      const start = context.currentTime + 0.005 - into;
      const bus = context.createGain();
      bus.gain.value = amplitude(level);
      bus.connect(destination);

      const sources = [];
      for (const [recording, itsLevel, after, options = {}] of moments[name].layers(...given)) {
        if (!recordings[recording]) continue;
        const { speed = 1, side = 0, loose = 0.4, swell = 0 } = options;
        const { buffer, delay } = recordings[recording];
        const [from, length] = takeOf(recording);
        const rate = speed * (1 + loose * 0.03 * eitherWay());
        const begin = whole(start + after);
        const end = begin + length / rate;
        const late = Math.max(0, context.currentTime - begin);
        if (end - begin - late < 0.03) continue;

        const line = lineTo(bus, itsLevel + loose * 1.2 * eitherWay(), side);
        const { gain } = line;
        const full = gain.value;
        if (late) {
          gain.setValueAtTime(0, context.currentTime);
          gain.linearRampToValueAtTime(full, context.currentTime + 0.03);
        } else if (swell) {
          gain.setValueAtTime(0, begin);
          gain.linearRampToValueAtTime(full, begin + swell);
          gain.setValueAtTime(full, end - swell);
          gain.linearRampToValueAtTime(0, end - 0.02);
        }
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = rate;
        source.connect(line);
        source.start(begin + late, whole(delay + from + late * rate), length - late * rate);
        sources.push(source);
      }
      if (sources.length) sources.at(-1).onended = () => setTimeout(() => bus.disconnect(), 1500);

      return (fade) => {
        const now = context.currentTime;
        bus.gain.setTargetAtTime(0, now, fade);
        for (const source of sources) source.stop(now + fade * 6);
      };
    },

    /** One recording that goes round and round, unheard until its gain is turned up. */
    loop(name) {
      const { buffer, delay, takes } = recordings[name];
      const [from, length] = takes[0];
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      /* it is cut a tenth of a second longer at both ends */
      source.loopStart = delay + from + 0.1;
      source.loopEnd = delay + from + length - 0.1;
      filter.type = 'lowpass';
      filter.Q.value = 0.4;
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(destination);
      source.start(0, source.loopStart);
      return { filter, gain };
    },
  };
}

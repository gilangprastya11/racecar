// Who stands beside the road, and what they do there.
export const POSES = (() => {
  // directions of the arms for the left side; the right side is the mirror image unless given
  const both = (upper, fore, more = {}) => ({ left: [upper, fore], right: [upper, fore], ...more });
  return {
    cheerLow: both([0.75, 0.1, 0.45], [0.1, 0.95, 0.3], { lean: [0.02, 1, 0.05] }),
    cheerUp: both([0.42, 0.9, 0.12], [0.1, 0.99, 0.05], { lean: [0, 1, -0.04] }),
    clapOpen: both([0.5, -0.72, 0.5], [0.12, 0.42, 0.9]),
    clapShut: both([0.32, -0.75, 0.58], [-0.42, 0.42, 0.8], { lean: [0, 1, 0.03] }),
    waveOut: { left: [[0.62, 0.62, 0.25], [0.62, 0.78, 0.1]], right: [[0.2, -0.97, 0.05], [0.05, -0.9, 0.4]], lean: [-0.05, 1, 0] },
    waveIn: { left: [[0.55, 0.68, 0.25], [-0.42, 0.9, 0.12]], right: [[0.2, -0.97, 0.05], [0.05, -0.9, 0.4]], lean: [0.04, 1, 0] },
    phoneA: both([0.24, -0.3, 0.92], [-0.3, 0.72, 0.62], { lean: [0.03, 1, 0] }),
    phoneB: both([0.24, -0.24, 0.94], [-0.3, 0.76, 0.56], { lean: [-0.03, 1, 0] }),
  };
})();

const young = (sex, from) => ({ [`${from}-${sex}-young`]: 1, [`universal-${sex}-young-averagemuscle-averageweight`]: 1 }),
  old = (sex, from) => ({ [`${from}-${sex}-old`]: 1, [`universal-${sex}-old-averagemuscle-averageweight`]: 1 });
// shirt: parts of the picture [x0, y0, x1, y1] that become grey, so that everybody can wear another colour.
// logo: parts that are painted over with plain cloth.
const TOP = [0, 0, 1, 0.45];
export const WEAR = {
  male_casualsuit06: { shirt: [[0, 0, 1, 0.47]], logo: [[0.46, 0.08, 0.7, 0.24], [0.17, 0.09, 0.3, 0.19]] },
  male_casualsuit04: { shirt: [TOP], logo: [[0.51, 0.09, 0.69, 0.26]] },
  male_casualsuit02: { shirt: [TOP, [0.76, 0, 1, 1]], logo: [[0.47, 0.08, 0.64, 0.26]] },
  male_casualsuit03: { shirt: [], logo: [] },
  female_casualsuit01: { shirt: [TOP, [0.72, 0.6, 1, 1]], logo: [[0.68, 0.12, 0.87, 0.36]] },
  female_casualsuit02: { shirt: [TOP, [0.72, 0.6, 1, 1]], logo: [[0.68, 0.12, 0.87, 0.36]] },
  female_elegantsuit01: { shirt: [], logo: [] },
};
/** hairTone: multiplies the picture of the hair. */
export const CAST = {
  tom: { shape: { ...young('male', 'caucasian'), 'universal-male-young-averagemuscle-maxweight': 0.25 }, skin: 'young_caucasian_male2', wear: 'male_casualsuit06', hair: 'short02', shoes: 'shoes05' },
  ade: { shape: young('male', 'african'), skin: 'young_african_male', wear: 'male_casualsuit04', hair: 'afro01', shoes: 'shoes04' },
  ken: { shape: { ...young('male', 'asian'), 'universal-male-young-averagemuscle-minweight': 0.3 }, skin: 'young_asian_male', wear: 'male_casualsuit02', hair: 'short01', shoes: 'shoes05' },
  bert: { shape: { ...old('male', 'caucasian'), 'universal-male-old-averagemuscle-maxweight': 0.6 }, skin: 'old_caucasian_male', wear: 'male_casualsuit03', hair: 'short04', shoes: 'shoes01', hairTone: [3.4, 3.4, 3.5] },
  eva: { shape: young('female', 'caucasian'), skin: 'young_caucasian_female2', wear: 'female_casualsuit01', hair: 'long01', shoes: 'shoes05', hairTone: [1.5, 1.6, 1.5] },
  ama: { shape: { ...young('female', 'african'), 'universal-female-young-averagemuscle-maxweight': 0.2 }, skin: 'young_african_female', wear: 'female_casualsuit02', hair: 'bob01', shoes: 'shoes04' },
  mei: { shape: young('female', 'asian'), skin: 'young_asian_female', wear: 'female_casualsuit01', hair: 'bob01', shoes: 'shoes04', hairTone: [0.7, 0.6, 0.6] },
  ruth: { shape: { ...old('female', 'caucasian'), 'universal-female-old-averagemuscle-maxweight': 0.3 }, skin: 'old_caucasian_female', wear: 'female_elegantsuit01', hair: 'bob02', shoes: 'shoes03' },
};

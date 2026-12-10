import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { register } from "node:module";

register(
  `data:text/javascript,${encodeURIComponent(`
    export async function resolve(specifier, context, defaultResolve) {
      const resolved = await defaultResolve(specifier, context, defaultResolve);
      if (resolved.url.endsWith(".json")) {
        return { ...resolved, importAttributes: { type: "json" } };
      }
      return resolved;
    }
  `)}`,
  import.meta.url
);

const {
  findComparisonCandidate,
  getComparisonFrameStatus,
  getComparisonTargetFrameId,
  getForecastValidTime,
  isComparisonAligned,
  removeComparisonFrame,
} = await import(
  "../src/lib/modelComparison.js"
);

const models = JSON.parse(
  fs.readFileSync(new URL("../src/data/models.json", import.meta.url), "utf8")
);
const monan = models.find((model) => model.value === "MONAN");
const brams08 = models.find((model) => model.value === "BRAMS08");
const globalBam = models.find((model) => model.value === "Global_BAM");

const anchorFrame = {
  id: 1,
  model: "MONAN",
  group: "t",
  product: "t_2m",
  region: "ams",
  city: null,
  init: "2026-12-09 00z",
  forecastTime: "012",
};

test("converts initialization and forecast step to an exact UTC valid time", async () => {
  assert.equal(
    getForecastValidTime("2026-12-09 12z", "012"),
    "2026-12-10T00:00:00.000Z"
  );
});

test("finds another model step with the same valid time", async () => {
  const candidate = findComparisonCandidate({
    anchorFrame,
    anchorModel: monan,
    candidateModel: brams08,
    candidateDates: ["2026-12-09 00z"],
  });

  assert.equal(candidate.model.value, "BRAMS08");
  assert.deepEqual(candidate.frame, {
    model: "BRAMS08",
    group: "t",
    product: "t_2m",
    region: "ams",
    city: null,
    init: "2026-12-09 00z",
    forecastTime: "012",
    isPlaying: false,
  });
  assert.equal(candidate.validTime, "2026-12-09T12:00:00.000Z");
});

test("prefers the newest candidate run for the same valid time", async () => {
  const candidate = findComparisonCandidate({
    anchorFrame,
    anchorModel: monan,
    candidateModel: brams08,
    candidateDates: ["2026-12-08 00z", "2026-12-09 00z"],
  });

  assert.equal(candidate.frame.init, "2026-12-09 00z");
  assert.equal(candidate.frame.forecastTime, "012");
});

test("finds another run of the same model for the same valid time", async () => {
  const candidate = findComparisonCandidate({
    anchorFrame,
    anchorModel: monan,
    candidateModel: monan,
    candidateDates: ["2026-12-09 00z", "2026-12-08 00z"],
  });

  assert.equal(candidate.model.value, "MONAN");
  assert.equal(candidate.frame.init, "2026-12-08 12z");
  assert.equal(candidate.frame.forecastTime, "024");
  assert.equal(candidate.validTime, "2026-12-09T12:00:00.000Z");
});

test("rejects a candidate without the reference region or product", async () => {
  const incompatibleModel = {
    ...brams08,
    value: "INCOMPATIBLE",
    options: {
      ...brams08.options,
      products: brams08.options.products.map((product) =>
        product.value === "t_2m"
          ? { ...product, regions: ["sul"] }
          : product
      ),
    },
  };

  assert.equal(
    findComparisonCandidate({
      anchorFrame,
      anchorModel: monan,
      candidateModel: incompatibleModel,
      candidateDates: ["2026-12-09 00z"],
    }),
    null
  );
});

test("rejects a candidate without an exact valid step", async () => {
  assert.equal(
    findComparisonCandidate({
      anchorFrame: { ...anchorFrame, forecastTime: "015" },
      anchorModel: monan,
      candidateModel: globalBam,
      candidateDates: ["2026-12-09 00z"],
    }),
    null
  );
});

test("uses the next hidden frame as the comparison target", async () => {
  assert.equal(getComparisonTargetFrameId(1), 2);
  assert.equal(getComparisonTargetFrameId(3), 4);
});

test("does not overwrite a fully visible four-frame layout", async () => {
  assert.equal(getComparisonTargetFrameId(4), null);
});

test("recognizes an aligned comparison", async () => {
  const frames = [
    anchorFrame,
    {
      ...anchorFrame,
      id: 2,
      model: "BRAMS08",
      init: "2026-12-09 00z",
    },
  ];

  assert.equal(
    isComparisonAligned({
      frames,
      quantityFrames: 2,
      comparison: {
        active: true,
        validTime: "2026-12-09T12:00:00.000Z",
        frameIds: [1, 2],
        product: "t_2m",
        region: "ams",
        city: null,
      },
    }),
    true
  );
});

test("rejects a comparison after a frame changes its valid time", async () => {
  assert.equal(
    isComparisonAligned({
      frames: [anchorFrame, { ...anchorFrame, forecastTime: "015" }],
      quantityFrames: 2,
      comparison: {
        active: true,
        validTime: "2026-12-09T12:00:00.000Z",
        frameIds: [1, 2],
        product: "t_2m",
        region: "ams",
        city: null,
      },
    }),
    false
  );
});

test("rejects a comparison when one of its frames is hidden", async () => {
  assert.equal(
    isComparisonAligned({
      frames: [anchorFrame, { ...anchorFrame }],
      quantityFrames: 1,
      comparison: {
        active: true,
        validTime: "2026-12-09T12:00:00.000Z",
        frameIds: [1, 2],
        product: "t_2m",
        region: "ams",
        city: null,
      },
    }),
    false
  );
});

test("removes a comparison frame, compacts the remaining frames, and preserves the anchor", async () => {
  const remainingCandidate = {
    ...anchorFrame,
    id: 3,
    model: "BRAMS08",
    init: "2026-12-09 00z",
  };
  const removedCandidate = {
    ...anchorFrame,
    id: 2,
    model: "Global_BAM",
    init: "2026-12-09 00z",
  };

  const result = removeComparisonFrame({
    frames: [anchorFrame, removedCandidate, remainingCandidate],
    quantityFrames: 3,
    comparison: {
      active: true,
      validTime: "2026-12-09T12:00:00.000Z",
      frameIds: [1, 2, 3],
      addedFrameIds: [2, 3],
      anchorFrameId: 1,
      baseQuantityFrames: 1,
      product: "t_2m",
      region: "ams",
      city: null,
    },
    frameId: 2,
  });

  assert.equal(result.quantityFrames, 2);
  assert.deepEqual(result.comparison.frameIds, [1, 2]);
  assert.deepEqual(result.comparison.addedFrameIds, [2]);
  assert.equal(result.frames.find((frame) => frame.id === 1).model, "MONAN");
  assert.equal(result.frames.find((frame) => frame.id === 2).model, "BRAMS08");
});

test("removing the last comparison frame exits comparison mode", async () => {
  const result = removeComparisonFrame({
    frames: [anchorFrame, { ...anchorFrame, id: 2, model: "BRAMS08" }],
    quantityFrames: 2,
    comparison: {
      active: true,
      validTime: "2026-12-09T12:00:00.000Z",
      frameIds: [1, 2],
      addedFrameIds: [2],
      anchorFrameId: 1,
      baseQuantityFrames: 1,
      product: "t_2m",
      region: "ams",
      city: null,
    },
    frameId: 2,
  });

  assert.equal(result.quantityFrames, 1);
  assert.deepEqual(result.comparison, {
    active: false,
    validTime: null,
    frameIds: [],
  });
});

test("classifies visible frames as reference, compared, compatible, or outside comparison", async () => {
  const comparison = {
    active: true,
    validTime: "2026-12-09T12:00:00.000Z",
    frameIds: [1, 2],
    anchorFrameId: 1,
    baseQuantityFrames: 1,
    product: "t_2m",
    region: "ams",
    city: null,
  };

  assert.equal(
    getComparisonFrameStatus({
      frame: anchorFrame,
      anchorFrame,
      comparison,
    }).kind,
    "reference"
  );
  assert.equal(
    getComparisonFrameStatus({
      frame: { ...anchorFrame, id: 2, model: "BRAMS08" },
      anchorFrame,
      comparison,
    }).kind,
    "compared"
  );
  assert.equal(
    getComparisonFrameStatus({
      frame: { ...anchorFrame, id: 3 },
      anchorFrame,
      comparison: { ...comparison, frameIds: [1, 2] },
    }).kind,
    "compatible"
  );
  assert.equal(
    getComparisonFrameStatus({
      frame: { ...anchorFrame, id: 3, forecastTime: "015" },
      anchorFrame,
      comparison,
    }).reason,
    "valid-time"
  );
});

test("removing a pre-existing compared frame keeps it visible", async () => {
  const result = removeComparisonFrame({
    frames: [
      anchorFrame,
      { ...anchorFrame, id: 2, model: "BRAMS08" },
      { ...anchorFrame, id: 3, model: "Global_BAM" },
    ],
    quantityFrames: 3,
    comparison: {
      active: true,
      validTime: "2026-12-09T12:00:00.000Z",
      frameIds: [1, 2, 3],
      addedFrameIds: [3],
      anchorFrameId: 1,
      baseQuantityFrames: 2,
      product: "t_2m",
      region: "ams",
      city: null,
    },
    frameId: 2,
  });

  assert.equal(result.quantityFrames, 3);
  assert.deepEqual(result.comparison.frameIds, [1, 3]);
  assert.deepEqual(result.comparison.addedFrameIds, [3]);
  assert.equal(result.frames.find((frame) => frame.id === 2).model, "BRAMS08");
});

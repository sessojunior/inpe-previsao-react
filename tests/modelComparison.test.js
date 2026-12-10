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
  addFrameToComparison,
  addFrameToComparisonAsReference,
  findComparisonCandidate,
  getComparisonFrameStatus,
  getComparisonTargetFrameId,
  getForecastValidTime,
  isComparisonAligned,
  removeFrameFromComparison,
  removeComparisonFrame,
  removeVisibleFrame,
  setComparisonReference,
  updateComparisonReferenceTime,
} = await import(
  "../src/lib/modelComparison.js"
);

const models = JSON.parse(
  fs.readFileSync(new URL("../src/data/models.json", import.meta.url), "utf8")
);
const monan = models.find((model) => model.value === "MONAN");
const eta08 = models.find((model) => model.value === "ETA08");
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

const compatibleTimeModels = {
  reference: {
    value: "REF",
    options: {
      products: [
        {
          value: "t_2m",
          regions: ["ams"],
          periodStart: "000",
          periodEnd: "024",
          periodHours: 3,
        },
      ],
    },
  },
  candidate: {
    value: "OTHER",
    options: {
      products: [
        {
          value: "t_2m",
          regions: ["ams"],
          periodStart: "000",
          periodEnd: "024",
          periodHours: 6,
        },
      ],
    },
  },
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

test("finds a previous run that reaches the same future target date", () => {
  const candidate = findComparisonCandidate({
    anchorFrame: { ...anchorFrame, forecastTime: "144" },
    anchorModel: monan,
    candidateModel: monan,
    candidateDates: ["2026-12-09 00z", "2026-12-08 00z"],
  });

  assert.equal(candidate.frame.init, "2026-12-08 00z");
  assert.equal(candidate.frame.forecastTime, "168");
  assert.equal(candidate.validTime, "2026-12-15T00:00:00.000Z");
});

test("does not choose a future run when comparing the same model", () => {
  const candidate = findComparisonCandidate({
    anchorFrame: { ...anchorFrame, forecastTime: "144" },
    anchorModel: monan,
    candidateModel: monan,
    candidateDates: [
      "2026-12-10 00z",
      "2026-12-09 00z",
      "2026-12-08 00z",
    ],
  });

  assert.equal(candidate.frame.init, "2026-12-08 00z");
  assert.equal(candidate.frame.forecastTime, "168");
  assert.equal(candidate.validTime, "2026-12-15T00:00:00.000Z");
});

test("maps the real ETA run to the MONAN future target date", () => {
  const candidate = findComparisonCandidate({
    anchorFrame: { ...anchorFrame, forecastTime: "144" },
    anchorModel: monan,
    candidateModel: eta08,
    candidateDates: ["2026-12-09 00z"],
  });

  assert.equal(candidate.frame.init, "2026-12-09 00z");
  assert.equal(candidate.frame.forecastTime, "144");
  assert.equal(candidate.validTime, "2026-12-15T00:00:00.000Z");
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

test("uses the fifth frame before reaching the six-frame layout limit", async () => {
  assert.equal(getComparisonTargetFrameId(4), 5);
  assert.equal(getComparisonTargetFrameId(6), null);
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

test("accepts a visible model with a different current hour when valid times overlap", () => {
  const referenceFrame = {
    ...anchorFrame,
    model: "REF",
  };
  const candidateFrame = {
    ...anchorFrame,
    id: 2,
    model: "OTHER",
    forecastTime: "006",
  };

  assert.equal(
    getComparisonFrameStatus({
      frame: candidateFrame,
      anchorFrame: referenceFrame,
      anchorModel: compatibleTimeModels.reference,
      frameModel: compatibleTimeModels.candidate,
      comparison: null,
    }).kind,
    "compatible"
  );

  const result = addFrameToComparison({
    frames: [referenceFrame, candidateFrame],
    quantityFrames: 2,
    comparison: null,
    anchorFrame: referenceFrame,
    anchorModel: compatibleTimeModels.reference,
    frameModel: compatibleTimeModels.candidate,
    frameId: 2,
  });

  assert.equal(result.comparison.active, true);
  assert.deepEqual(result.comparison.frameIds, [1, 2]);
});

test("keeps a comparison available when compared frames use different compatible current hours", () => {
  const referenceFrame = {
    ...anchorFrame,
    model: "REF",
  };
  const comparedFrame = {
    ...anchorFrame,
    id: 2,
    model: "OTHER",
    forecastTime: "006",
  };

  assert.equal(
    isComparisonAligned({
      frames: [referenceFrame, comparedFrame],
      quantityFrames: 2,
      models: [compatibleTimeModels.reference, compatibleTimeModels.candidate],
      comparison: {
        active: true,
        validTime: "2026-12-09T12:00:00.000Z",
        frameIds: [1, 2],
        anchorFrameId: 1,
        product: "t_2m",
        region: "ams",
        city: null,
      },
    }),
    true
  );
});

test("updates the comparison target when the reference forecast hour changes", () => {
  const referenceFrame = {
    ...anchorFrame,
    model: "REF",
  };
  const comparedFrame = {
    ...anchorFrame,
    id: 2,
    model: "OTHER",
    forecastTime: "006",
  };
  const comparison = {
    active: true,
    validTime: "2026-12-09T12:00:00.000Z",
    frameIds: [1, 2],
    anchorFrameId: 1,
    product: "t_2m",
    region: "ams",
    city: null,
  };
  const nextComparison = updateComparisonReferenceTime({
    comparison,
    frame: referenceFrame,
    init: referenceFrame.init,
    forecastTime: "015",
  });

  assert.equal(nextComparison.validTime, "2026-12-09T15:00:00.000Z");
  assert.equal(
    isComparisonAligned({
      frames: [{ ...referenceFrame, forecastTime: "015" }, comparedFrame],
      quantityFrames: 2,
      comparison: nextComparison,
      models: [compatibleTimeModels.reference, compatibleTimeModels.candidate],
    }),
    true
  );
});

test("rejects a visible model when its available valid times do not overlap", () => {
  const referenceFrame = {
    ...anchorFrame,
    model: "REF",
  };
  const nonOverlappingFrame = {
    ...anchorFrame,
    id: 2,
    model: "OTHER",
    init: "2026-12-12 00z",
    forecastTime: "006",
  };

  assert.deepEqual(
    getComparisonFrameStatus({
      frame: nonOverlappingFrame,
      anchorFrame: referenceFrame,
      anchorModel: compatibleTimeModels.reference,
      frameModel: compatibleTimeModels.candidate,
      comparison: null,
    }),
    { kind: "outside", reason: "valid-time" }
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

test("removes a frame from comparison without removing the visible frame", () => {
  const comparedFrame = { ...anchorFrame, id: 2, model: "BRAMS08" };
  const frames = [anchorFrame, comparedFrame];
  const comparison = {
    active: true,
    validTime: "2026-12-09T12:00:00.000Z",
    frameIds: [1, 2],
    addedFrameIds: [2],
    anchorFrameId: 1,
    baseQuantityFrames: 1,
    product: "t_2m",
    region: "ams",
    city: null,
  };

  const result = removeFrameFromComparison({
    frames,
    quantityFrames: 2,
    comparison,
    frameId: 2,
  });

  assert.deepEqual(result.frames, frames);
  assert.equal(result.quantityFrames, 2);
  assert.deepEqual(result.comparison, {
    active: false,
    validTime: null,
    frameIds: [],
  });
});

test("updates the common valid time when removing after comparison playback advanced", () => {
  const playingAnchorFrame = { ...anchorFrame, forecastTime: "015" };
  const playingComparedFrame = {
    ...playingAnchorFrame,
    id: 2,
    model: "BRAMS08",
  };
  const remainingComparedFrame = {
    ...playingAnchorFrame,
    id: 3,
    model: "Global_BAM",
  };

  const result = removeFrameFromComparison({
    frames: [playingAnchorFrame, playingComparedFrame, remainingComparedFrame],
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

  assert.equal(result.comparison.validTime, "2026-12-09T15:00:00.000Z");
  assert.deepEqual(result.comparison.frameIds, [1, 3]);
});

test("promotes another compared frame when removing the reference only", () => {
  const secondFrame = { ...anchorFrame, id: 2, model: "BRAMS08" };
  const thirdFrame = { ...anchorFrame, id: 3, model: "Global_BAM" };
  const frames = [anchorFrame, secondFrame, thirdFrame];

  const result = removeFrameFromComparison({
    frames,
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
    frameId: 1,
  });

  assert.deepEqual(result.frames, frames);
  assert.equal(result.quantityFrames, 3);
  assert.equal(result.comparison.anchorFrameId, 2);
  assert.deepEqual(result.comparison.frameIds, [2, 3]);
  assert.deepEqual(result.comparison.addedFrameIds, [3]);
});

test("changes the comparison reference without removing the compared frames", () => {
  const secondFrame = {
    ...anchorFrame,
    id: 2,
    model: "BRAMS08",
    forecastTime: "015",
  };
  const thirdFrame = {
    ...anchorFrame,
    id: 3,
    model: "Global_BAM",
    forecastTime: "018",
  };
  const frames = [anchorFrame, secondFrame, thirdFrame];

  const result = setComparisonReference({
    frames,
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

  assert.deepEqual(result.frames, frames);
  assert.equal(result.comparison.anchorFrameId, 2);
  assert.deepEqual(result.comparison.frameIds, [2, 1, 3]);
  assert.deepEqual(result.comparison.addedFrameIds, [3]);
  assert.equal(result.comparison.validTime, "2026-12-09T15:00:00.000Z");
  assert.equal(result.comparison.product, "t_2m");
  assert.equal(result.comparison.region, "ams");
});

test("adds a visible compatible frame and makes it the reference in one action", () => {
  const referenceFrame = {
    ...anchorFrame,
    model: "REF",
  };
  const visibleFrame = {
    ...anchorFrame,
    id: 2,
    model: "OTHER",
    forecastTime: "006",
  };

  const result = addFrameToComparisonAsReference({
    frames: [referenceFrame, visibleFrame],
    quantityFrames: 2,
    comparison: null,
    anchorFrame: referenceFrame,
    anchorModel: compatibleTimeModels.reference,
    frameModel: compatibleTimeModels.candidate,
    frameId: 2,
  });

  assert.equal(result.comparison.active, true);
  assert.equal(result.comparison.anchorFrameId, 2);
  assert.deepEqual(result.comparison.frameIds, [2, 1]);
  assert.deepEqual(result.comparison.addedFrameIds, []);
  assert.equal(result.comparison.validTime, "2026-12-09T06:00:00.000Z");
});

test("does not promote a frame that is not already in the comparison", () => {
  const result = setComparisonReference({
    frames: [anchorFrame, { ...anchorFrame, id: 2, model: "BRAMS08" }],
    comparison: {
      active: true,
      validTime: "2026-12-09T12:00:00.000Z",
      frameIds: [1],
      anchorFrameId: 1,
    },
    frameId: 2,
  });

  assert.equal(result, null);
});

test("adds a visible compatible frame without changing the layout", () => {
  const compatibleFrame = { ...anchorFrame, id: 2, model: "BRAMS08" };
  const frames = [anchorFrame, compatibleFrame];

  const result = addFrameToComparison({
    frames,
    quantityFrames: 2,
    comparison: null,
    anchorFrame,
    frameId: 2,
  });

  assert.deepEqual(result.frames, frames);
  assert.equal(result.quantityFrames, 2);
  assert.equal(result.comparison.active, true);
  assert.deepEqual(result.comparison.frameIds, [1, 2]);
  assert.deepEqual(result.comparison.addedFrameIds, [2]);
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

test("removes a visible frame, compacts the remaining frames, and keeps six slots addressable", () => {
  const removedFrame = { ...anchorFrame, id: 2, model: "BRAMS08" };
  const remainingFrame = { ...anchorFrame, id: 3, model: "Global_BAM" };
  const hiddenFrame = { ...anchorFrame, id: 4, model: "ETA15" };

  const result = removeVisibleFrame({
    frames: [anchorFrame, removedFrame, remainingFrame, hiddenFrame],
    quantityFrames: 3,
    comparison: null,
    frameId: 2,
  });

  assert.equal(result.quantityFrames, 2);
  assert.deepEqual(
    result.frames.map((frame) => [frame.id, frame.model]),
    [
      [1, "MONAN"],
      [2, "Global_BAM"],
      [3, "ETA15"],
      [4, "BRAMS08"],
    ]
  );
});

test("does not remove the last visible frame", () => {
  assert.equal(
    removeVisibleFrame({
      frames: [anchorFrame],
      quantityFrames: 1,
      comparison: null,
      frameId: 1,
    }),
    null
  );
});

test("promotes the next compared frame when the reference is removed", () => {
  const comparedFrame = { ...anchorFrame, id: 2, model: "BRAMS08" };
  const nextComparedFrame = { ...anchorFrame, id: 3, model: "Global_BAM" };

  const result = removeVisibleFrame({
    frames: [anchorFrame, comparedFrame, nextComparedFrame],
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
    frameId: 1,
  });

  assert.equal(result.quantityFrames, 2);
  assert.equal(result.comparison.anchorFrameId, 1);
  assert.deepEqual(result.comparison.frameIds, [1, 2]);
  assert.deepEqual(result.comparison.addedFrameIds, [2]);
  assert.equal(result.frames[0].model, "BRAMS08");
  assert.equal(result.frames[1].model, "Global_BAM");
});

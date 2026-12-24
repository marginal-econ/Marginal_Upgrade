import type { SubjectCurriculum } from "../types";

export const BIOLOGY_CURRICULUM: SubjectCurriculum = {
  subject: "biology",
  units: [
    {
      slug: "bio-as-cells",
      code: "AS 1–4",
      title: "Cell Structure, Biomolecules, Enzymes & Membranes",
      level: "AS",
      description: "Microscopy, proteins/water, enzyme kinetics, and membrane transport.",
    },
    {
      slug: "bio-as-phys",
      code: "AS 7–11",
      title: "Transport, Gas Exchange & Immunity",
      level: "AS",
      description: "Xylem/phloem, Bohr shift, alveoli, and clonal selection/antibodies.",
    },
    {
      slug: "bio-a2-energy",
      code: "A2 12–13",
      title: "Respiration & Photosynthesis",
      level: "A2",
      description: "Glycolysis, Krebs cycle, oxidative phosphorylation, Calvin cycle.",
    },
    {
      slug: "bio-a2-control",
      code: "A2 14–19",
      title: "Homeostasis, Coordination & Genetics",
      level: "A2",
      description: "Action potentials, kidney/ADH, chi-squared, and gene technology.",
    },
  ],
  topics: [
    {
      slug: "as-enzymes",
      unitSlug: "bio-as-cells",
      code: "3.2",
      title: "Enzymes, Inhibitors & Michaelis–Menten",
      level: "AS",
      summary: "Induced-fit catalysis, temperature/pH denaturation, Vmax, Km, and competitive vs non-competitive inhibition.",
      learningOutcomes: [
        "Explain enzyme action via activation energy and induced-fit complementarity.",
        "Distinguish competitive vs non-competitive inhibitors on Vmax and Km.",
        "Use exact Cambridge mark-scheme terminology (active site, tertiary structure, hydrogen/ionic bonds).",
      ],
      coreNotes: [
        "Competitive inhibitor: similar shape to substrate; binds reversibly to the ACTIVE SITE. Vmax stays the same (outcompeted at high [S]); apparent Km increases.",
        "Non-competitive inhibitor: binds to an ALLOSTERIC site (away from active site), changing tertiary structure and active site shape. Vmax decreases; Km stays unchanged.",
        "At high temperatures/extreme pH, hydrogen and ionic bonds maintaining the 3D tertiary structure break, altering the active site shape so substrate can no longer fit (no ESCs form).",
      ],
      commonTraps: [
        "Writing 'enzymes are killed' at high temperature — enzymes are non-living proteins; say 'denatured' and specify 'tertiary structure / active site shape changes'.",
        "Writing 'water concentration' instead of 'water potential (Ψ)' in membrane osmosis questions.",
      ],
      keyFormulasOrTerms: [
        { label: "Km", value: "Substrate concentration at which rate = ½ Vmax (lower Km = higher affinity)" },
        { label: "Magnification", value: "M = Image size ÷ Actual size (convert mm ↔ µm ×1000)" },
      ],
      flashcards: [
        {
          key: "bio-inh-vmax-km",
          kind: "mechanism",
          front: "How do competitive vs non-competitive inhibitors affect Vmax and Km?",
          back: "Competitive: Vmax unchanged, Km increases. Non-competitive: Vmax decreases, Km unchanged.",
          examinerTip: "Always state whether binding is at the active site or allosteric site.",
        },
        {
          key: "bio-denature-trap",
          kind: "trap",
          front: "Why do examiners REJECT 'the enzyme dies at 60 °C'?",
          back: "Enzymes are protein molecules, not living cells. State that thermal vibration breaks hydrogen/ionic bonds, altering tertiary structure and active site shape so fewer enzyme–substrate complexes form.",
        },
      ],
      workedExamples: [
        {
          id: "bio-ex-inh",
          question: "Explain the differences between competitive and non-competitive enzyme inhibition, including effects on Vmax and Km. [5]",
          maxMarks: 5,
          steps: [
            {
              label: "MP1 Binding Site (Competitive)",
              content: "A competitive inhibitor has a shape complementary to the active site and binds to it, preventing substrate binding.",
              examinerNote: "Must explicitly say 'active site' and 'complementary shape'.",
            },
            {
              label: "MP2 Binding Site (Non-competitive)",
              content: "A non-competitive inhibitor binds to an allosteric site away from the active site.",
              examinerNote: "Accept: 'binds to another site on the enzyme'.",
            },
            {
              label: "MP3 Structural Effect",
              content: "Non-competitive binding alters the enzyme's tertiary structure and changes the shape of the active site so substrate cannot bind.",
              examinerNote: "Tertiary structure + active site shape change = key mark point.",
            },
            {
              label: "MP4–MP5 Vmax & Km",
              content: "With competitive inhibition, Vmax is unchanged (increasing [S] outcompetes inhibitor) and Km increases; with non-competitive inhibition, Vmax decreases and Km remains unchanged.",
              examinerNote: "Exact distinction earns both kinetic marks.",
            },
          ],
          finalTakeaway: "Biology marks are awarded per atomic point—write tight, keyword-rich sentences rather than long vague paragraphs.",
        },
      ],
      drillQuestions: [
        {
          id: "bio-q-enz-1",
          type: "mcq",
          prompt: "An enzyme has Km = 2.0 mmol dm^-3 without inhibitor. Adding an inhibitor reduces Vmax by 40% while Km stays 2.0 mmol dm^-3. Which inhibitor was added?",
          options: [
            "Competitive reversible inhibitor",
            "Non-competitive inhibitor",
            "Allosteric activator",
            "Substrate analogue at high [S]",
          ],
          correctOptionIndex: 1,
          explanation: "Decreased Vmax with unchanged Km is the classic signature of non-competitive inhibition.",
        },
      ],
    },
    {
      slug: "a2-coordination",
      unitSlug: "bio-a2-control",
      code: "15.1",
      title: "Nervous Coordination & Action Potentials",
      level: "A2",
      summary: "Resting potential, voltage-gated Na+/K+ channels, saltatory conduction, and cholinergic synapses.",
      learningOutcomes: [
        "Explain maintenance of −70 mV resting potential via Na+/K+ ATPase and K+ leak channels.",
        "Trace depolarisation (+40 mV), repolarisation, and hyperpolarisation.",
        "Explain saltatory conduction across nodes of Ranvier and refractory period significance.",
      ],
      coreNotes: [
        "Resting potential (~−70 mV): Na+/K+ pump moves 3 Na+ out and 2 K+ in using ATP; membrane is much more permeable to K+ diffusing out.",
        "Depolarisation: threshold (−55 mV) opens voltage-gated Na+ channels → rapid Na+ influx down electrochemical gradient → inside reaches +30 to +40 mV.",
        "Repolarisation: Na+ channels close/inactivate, voltage-gated K+ channels open → K+ efflux restores negative inside potential.",
        "Myelin sheath (Schwann cells) acts as electrical insulation; action potentials jump between nodes of Ranvier (saltatory conduction), greatly increasing speed.",
      ],
      commonTraps: [
        "Saying Na+ moves 'in by active transport' during depolarisation — depolarisation is FACILITATED DIFFUSION through voltage-gated Na+ channels.",
      ],
      keyFormulasOrTerms: [
        { label: "Na+/K+ Pump", value: "3 Na⁺ out : 2 K⁺ in (active transport, uses ATP)" },
        { label: "Refractory Period", value: "Ensures unidirectional impulses & discrete action potentials" },
      ],
      flashcards: [
        {
          key: "bio-depol-trap",
          kind: "trap",
          front: "By what transport process do Na+ ions enter the axon during depolarisation?",
          back: "Facilitated diffusion through open voltage-gated Na+ channel proteins (down their electrochemical gradient — NOT active transport).",
        },
      ],
      workedExamples: [],
      drillQuestions: [],
    },
  ],
};

import type { SubjectCurriculum } from "../types";

export const CHEMISTRY_CURRICULUM: SubjectCurriculum = {
  subject: "chemistry",
  units: [
    {
      slug: "chem-as-phys",
      code: "AS 1–8",
      title: "Atomic Structure, Moles, Bonding, Energetics & Equilibria",
      level: "AS",
      description: "Stoichiometry, Hess's law, Le Chatelier, Kc/Kp, kinetics & Boltzmann curves.",
    },
    {
      slug: "chem-as-inorg",
      code: "AS 9–11",
      title: "Periodicity, Group 2 & Group 17",
      level: "AS",
      description: "Period 3 trends, Group 2 thermal stability, halide reactions.",
    },
    {
      slug: "chem-as-org",
      code: "AS 13–18",
      title: "Organic Chemistry & Mechanisms",
      level: "AS",
      description: "Alkanes, alkenes, halogenoalkanes (SN1/SN2), alcohols, carbonyls, IR.",
    },
    {
      slug: "chem-a2-adv",
      code: "A2 23–36",
      title: "Entropy/Gibbs, Electrochemistry, Acids/Bases & Arenes",
      level: "A2",
      description: "ΔG = ΔH − TΔS, electrode potentials, buffers, Ksp, and electrophilic substitution.",
    },
  ],
  topics: [
    {
      slug: "as-energetics",
      unitSlug: "chem-as-phys",
      code: "5.1",
      title: "Enthalpy Changes, Calorimetry & Hess's Law",
      level: "AS",
      summary: "q = mcΔT, ΔH = −q/n, standard enthalpy of formation & combustion cycles, and sig-fig/sign discipline.",
      learningOutcomes: [
        "Define ΔH°f, ΔH°c, and ΔH°neut with exact standard state conditions (298 K, 101 kPa, 1 mol).",
        "Calculate ΔH from calorimetry data with correct sign, kJ mol^-1 units, and 3 significant figures.",
        "Apply Hess's Law cycles correctly without sign reversal errors.",
      ],
      coreNotes: [
        "Calorimetry: q (in J) = m × c × ΔT, where m is the MASS OF WATER/SOLUTION heated (NOT mass of fuel!).",
        "Convert to kJ mol^-1: ΔH = −(q / 1000) / n(limiting reactant). Exothermic reactions MUST carry a negative (−) sign.",
        "Standard enthalpy of combustion (ΔH°c): enthalpy change when 1 mole of a substance is completely burned in excess oxygen under standard conditions (298 K, 101 kPa).",
      ],
      commonTraps: [
        "Using mass of ethanol instead of mass of water in q = mcΔT.",
        "Omitting the negative sign on an exothermic ΔH or forgetting to divide by 1000 to convert J → kJ.",
        "Using ΔH = ΣΔHf(reactants) − ΣΔHf(products) backwards (formation is Products − Reactants; combustion is Reactants − Products).",
      ],
      keyFormulasOrTerms: [
        { label: "Calorimetry", value: "q = m c ΔT ;  ΔH = −(q / 1000) ÷ n  (kJ mol⁻¹)" },
        { label: "Hess (Formation)", value: "ΔH°rxn = Σ ΔH°f(products) − Σ ΔH°f(reactants)" },
        { label: "Hess (Combustion)", value: "ΔH°rxn = Σ ΔH°c(reactants) − Σ ΔH°c(products)" },
      ],
      flashcards: [
        {
          key: "chem-cal-mass",
          kind: "trap",
          front: "In q = mcΔT for burning ethanol under a beaker of water, what is m?",
          back: "m is the mass of the WATER (in grams) absorbing the heat — NEVER the mass of ethanol burned.",
        },
        {
          key: "chem-dhf-def",
          kind: "definition",
          front: "Define standard enthalpy change of formation (ΔH°f).",
          back: "Enthalpy change when 1 mole of a compound is formed from its elements in their standard states under standard conditions (298 K, 101 kPa).",
          examinerTip: "Must say '1 mole of compound', 'from its elements', and 'standard states/conditions'.",
        },
      ],
      workedExamples: [
        {
          id: "chem-ex-cal",
          question: "0.92 g of ethanol (Mr = 46.0) heats 200 g of water from 20.0 °C to 45.0 °C (c = 4.18 J g^-1 K^-1). Calculate ΔHc of ethanol in kJ mol^-1 to 3 sig figs. [4]",
          maxMarks: 4,
          steps: [
            {
              label: "MP1 Heat Energy q",
              content: "ΔT = 45.0 − 20.0 = 25.0 K. q = 200 × 4.18 × 25.0 = 20,900 J = 20.9 kJ",
              examinerNote: "1 mark for using m = 200 g (water) and getting 20.9 kJ.",
            },
            {
              label: "MP2 Moles of Ethanol",
              content: "n(C2H5OH) = 0.92 / 46.0 = 0.0200 mol",
              examinerNote: "1 mark for accurate mole calculation.",
            },
            {
              label: "MP3–MP4 Molar Enthalpy, Sign & 3 SF",
              content: "ΔHc = −20.9 / 0.0200 = −1045 kJ mol^-1 → −1050 kJ mol^-1 (3 s.f.)",
              examinerNote: "Final marks require BOTH negative sign (exothermic) and 3 significant figures (−1050 kJ mol⁻¹).",
            },
          ],
          finalTakeaway: "Chemistry calculation questions dock 1 full accuracy mark for missing minus signs or wrong significant figures.",
        },
      ],
      drillQuestions: [
        {
          id: "chem-q-hess-1",
          type: "mcq",
          prompt: "Given ΔH°f[CO2(g)] = −394, ΔH°f[H2O(l)] = −286, and ΔH°f[CH4(g)] = −75 kJ mol^-1, what is ΔH°c[CH4(g)]?",
          options: ["−891 kJ mol⁻¹", "−755 kJ mol⁻¹", "+891 kJ mol⁻¹", "−605 kJ mol⁻¹"],
          correctOptionIndex: 0,
          explanation: "CH4 + 2O2 → CO2 + 2H2O. ΣProducts − ΣReactants = [−394 + 2(−286)] − [−75 + 0] = −966 + 75 = −891 kJ mol⁻¹.",
        },
      ],
    },
    {
      slug: "as-organic-mechanisms",
      unitSlug: "chem-as-org",
      code: "15.2",
      title: "Nucleophilic Substitution: SN1 vs SN2",
      level: "AS",
      summary: "Curly-arrow mechanisms, carbocation stability, inductive effects, and stereochemical consequences.",
      learningOutcomes: [
        "Draw exact curly arrows (lone pair → δ+ carbon, C–X bond → X) and dipoles.",
        "Explain why primary halogenoalkanes favour SN2 and tertiary favour SN1.",
        "Compare hydrolysis rates across C–Cl, C–Br, and C–I using bond enthalpy.",
      ],
      coreNotes: [
        "SN2 (primary): single-step concerted backside attack via a 5-coordinate transition state; rate = k[R–X][OH⁻]; inverts stereochemistry.",
        "SN1 (tertiary): two-step mechanism; slow rate-determining C–X heterolytic fission forms a planar tertiary carbocation stabilised by 3 electron-donating alkyl groups (+I effect); fast OH⁻ attack.",
        "Hydrolysis rate depends on C–X bond strength (C–I weakest < C–Br < C–Cl), NOT bond polarity.",
      ],
      commonTraps: [
        "Starting curly arrows on a negative charge sign or H atom instead of the O lone pair / covalent bond.",
        "Forgetting partial charges δ+ and δ− on the C–X bond.",
      ],
      keyFormulasOrTerms: [
        { label: "SN1 Rate Law", value: "rate = k [R–X] (unimolecular, planar carbocation)" },
        { label: "SN2 Rate Law", value: "rate = k [R–X][Nu⁻] (bimolecular, inversion)" },
      ],
      flashcards: [
        {
          key: "chem-sn1-stab",
          kind: "mechanism",
          front: "Why do tertiary halogenoalkanes react predominantly by SN1?",
          back: "Three alkyl groups exert a positive inductive (+I) effect, stabilising the tertiary carbocation intermediate, while steric hindrance blocks SN2 backside attack.",
        },
      ],
      workedExamples: [],
      drillQuestions: [],
    },
  ],
};

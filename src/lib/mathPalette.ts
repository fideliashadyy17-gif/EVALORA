/**
 * The structured mathematical keypad.
 *
 * Every entry is a STRUCTURE (fraction with numerator and denominator slots, a
 * root with an index and a radicand, a matrix with r×c cells) or a SYMBOL —
 * never a raw LaTeX snippet the author has to repair. The keyboard therefore
 * builds mathematics by clicking, and the caret walks the slots in reading
 * order.
 *
 * Categories are ordered the way a teacher writes a question: the structures
 * that appear in almost every paper first (fraction, power, root), then the
 * algebra/calculus tools, then the specialist notation (matrices, vectors,
 * statistics, chemistry). `MATH_PALETTE` is grouped into `MATH_PALETTE_GROUPS`
 * so the UI can show two levels instead of one overwhelming grid.
 *
 * The templates are built with the helpers in src/lib/mathInput.ts, so the
 * LaTeX they serialise is identical whether the author is editing a question,
 * the formula library, or an examination's formula sheet.
 */

import { grid, literal, raw, slot, template, type MathNode } from "./mathInput.ts";

export interface PaletteEntry {
  /** Stable id, also used as the test handle. */
  id: string;
  /** Name announced by assistive technology. */
  title: string;
  /** Short LaTeX rendered on the key face by the UI (KaTeX, display=false). */
  face: string;
  /** Build the document fragment this key inserts. */
  build: () => MathNode[];
}

export interface PaletteCategory {
  id: string;
  label: string;
  /** One-line explanation shown under the keypad. */
  hint: string;
  entries: PaletteEntry[];
}

export interface PaletteGroup {
  id: string;
  label: string;
  categories: string[];
}

const fraction = (): MathNode[] =>
  [
    template("frac", "Fraction", [
      literal("\\frac{"),
      slot("expression"),
      literal("}{"),
      slot("expression"),
      literal("}"),
    ]),
  ];

const mixedFraction = (): MathNode[] =>
  [
    template("mixed", "Mixed number", [
      slot("number"),
      literal("\\frac{"),
      slot("number"),
      literal("}{"),
      slot("number"),
      literal("}"),
    ]),
  ];

const power = (exponent = ""): MathNode[] =>
  [
    template("power", "Power", [
      literal("^{"),
      slot("expression", exponent),
      literal("}"),
    ]),
  ];

const subscript = (): MathNode[] =>
  [
    template("sub", "Subscript", [
      literal("_{"),
      slot("expression"),
      literal("}"),
    ]),
  ];

const sqrt = (): MathNode[] =>
  [
    template("sqrt", "Square root", [
      literal("\\sqrt{"),
      slot("expression"),
      literal("}"),
    ]),
  ];

const nthRoot = (): MathNode[] =>
  [
    template("nthroot", "nth root", [
      literal("\\sqrt["),
      slot("number"),
      literal("]{"),
      slot("expression"),
      literal("}"),
    ]),
  ];

/**
 * A bracket pair. `left`/`right` are the LaTeX that is STORED (`\left(` …
 * `\right)` so the pair scales with its contents); `open`/`close` are the
 * glyphs the editor DRAWS, because half of a `\left…\right` pair is not valid
 * LaTeX on its own and each literal is rendered independently.
 */
const delimited = (
  open: string,
  close: string,
  title: string,
  left: string,
  right: string,
  leftFace = open,
  rightFace = close,
): MathNode[] =>
  [
    template("group", title, [
      literal(left, open, leftFace),
      slot("expression"),
      literal(right, close, rightFace),
    ]),
  ].map((node) => {
    if (node.kind === "template") {
      // Keep the visible delimiters in the title for the UI, but render the
      // author-facing glyphs.
      return { ...node, title: `${title} ${open}${close}` };
    }
    return node;
  });

const functionCall = (name: string, latex: string): MathNode[] =>
  [
    template(name, `${name}()`, [
      literal(latex),
      // `\left(` is half of a sizing pair, so it is invalid on its own and the
      // editor draws each literal independently — it showed as a red KaTeX
      // error beside a perfectly good slot. The `face` argument draws a plain
      // bracket while the stored and printed LaTeX keeps the sizing pair.
      literal("\\left(", "(", "("),
      slot("expression"),
      literal("\\right)", ")", ")"),
    ]),
  ];

const limit = (): MathNode[] =>
  [
    template("limit", "Limit", [
      literal("\\lim_{x\\to 0}"),
      slot("expression"),
    ]),
  ];

const integral = (kind: "int" | "iint" | "iiint" | "oint"): MathNode[] => {
  const glyph = { int: "\\int", iint: "\\iint", iiint: "\\iiint", oint: "\\oint" }[kind];
  const differential = { int: "dx", iint: "dA", iiint: "dV", oint: "ds" }[kind];
  return [
    template(kind, kind === "int" ? "Definite integral" : "Multiple integral", [
      literal(glyph),
      literal("_{"),
      slot("expression"),
      literal("}^{"),
      slot("expression"),
      literal("}"),
      slot("expression"),
      literal(`\\, ${differential}`),
    ]),
  ];
};

const summation = (): MathNode[] =>
  [
    template("sum", "Summation", [
      literal("\\sum_{"),
      slot("expression", "i=1"),
      literal("}^{"),
      slot("expression", "n"),
      literal("}"),
      slot("expression"),
    ]),
  ];

const product = (): MathNode[] =>
  [
    template("prod", "Product", [
      literal("\\prod_{"),
      slot("expression", "i=1"),
      literal("}^{"),
      slot("expression", "n"),
      literal("}"),
      slot("expression"),
    ]),
  ];

const derivative = (): MathNode[] =>
  [
    template("derivative", "Derivative", [
      literal("\\frac{d}{d"),
      slot("expression", "x"),
      literal("}\\left(", "}", "}"),
      slot("expression"),
      literal("\\right)", ")", ")"),
    ]),
  ];

const partialDerivative = (): MathNode[] =>
  [
    template("partial", "Partial derivative", [
      literal("\\frac{\\partial}{\\partial "),
      slot("expression", "x"),
      literal("}"),
      slot("expression"),
    ]),
  ];

/**
 * A matrix, determinant or column vector as an editable grid.
 *
 * This used to be a `raw` node — one atomic LaTeX string containing four
 * `\square` characters — so pressing "2×2 matrix" produced a formula with four
 * placeholders a teacher could see and could not fill. The grid serialises to
 * the identical `\begin{pmatrix}…\end{pmatrix}`, so nothing downstream changed.
 */
const matrix = (rows: number, columns: number, style: "pmatrix" | "bmatrix" | "vmatrix" = "pmatrix"): MathNode[] => [
  grid(style, style === "vmatrix" ? "Determinant" : "Matrix", rows, columns),
];

const cases = (): MathNode[] => [
  grid("cases", "Piecewise function", 2, 1, {
    // Case rows are drawn as a suffix beside each cell. Stored as LaTeX for the
    // paper; drawn as readable words, because `& \\text{if } x>0` is only valid
    // inside a cases environment and renders as a red error on its own.
    rowSuffix: ["& \\text{if } x>0", "& \\text{otherwise}"],
    rowSuffixFace: ["if x > 0", "otherwise"],
  }),
];

const symbol = (latex: string, title: string, plain?: string): PaletteEntry => ({
  id: `sym-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
  title,
  face: latex,
  build: () => [literal(plain ?? ` ${latex.trim()} `)],
});

const structure = (
  id: string,
  title: string,
  face: string,
  build: () => MathNode[],
): PaletteEntry => ({ id, title, face, build });

/** A symbol key that must serialise as LaTeX (Greek, operators, relations). */
const texSymbol = (id: string, title: string, latex: string): PaletteEntry => ({
  id,
  title,
  face: latex,
  build: () => [literal(` ${latex} `)],
});

export const MATH_PALETTE: PaletteCategory[] = [
  {
    id: "basic",
    label: "Basic",
    hint: "Arithmetic, brackets and grouping.",
    entries: [
      structure("frac", "Fraction", "\\frac{\\square}{\\square}", fraction),
      structure("mixed", "Mixed number", "2\\frac{1}{2}", mixedFraction),
      structure("sqrt", "Square root", "\\sqrt{\\square}", sqrt),
      structure("nthroot", "nth root", "\\sqrt[n]{\\square}", nthRoot),
      structure("power", "Power", "x^{\\square}", () => [literal("x"), ...power()]),
      structure("sub", "Subscript", "x_{\\square}", subscript),
      structure("paren", "Parentheses", "\\left(\\square\\right)", () => delimited("(", ")", "Parentheses", "\\left(", "\\right)", "(", ")")),
      structure("bracket", "Brackets", "\\left[\\square\\right]", () => delimited("[", "]", "Brackets", "\\left[", "\\right]", "[", "]")),
      structure("absolute", "Absolute value", "\\left|\\square\\right|", () => delimited("|", "|", "Absolute value", "\\left|", "\\right|", "|", "|")),
      texSymbol("plus", "Plus", "+"),
      texSymbol("minus", "Minus", "-"),
      texSymbol("times", "Multiply", "\\times"),
      texSymbol("divide", "Divide", "\\div"),
      texSymbol("equals", "Equals", "="),
    ],
  },
  {
    id: "algebra",
    label: "Algebra",
    hint: "Powers, logarithms, quadratics and sequences.",
    entries: [
      structure("sq", "Squared", "x^{2}", () => [literal("x^{2}")]),
      structure("cube", "Cubed", "x^{3}", () => [literal("x^{3}")]),
      structure("recip", "Reciprocal", "\\frac{1}{\\square}", () => [
        template("recip", "Reciprocal", [literal("\\frac{1}{"), slot("expression"), literal("}")]),
      ]),
      structure("exp", "Exponential", "e^{\\square}", () => [literal("e"), ...power()]),
      structure("tenpow", "Power of ten", "10^{\\square}", () => [literal("10"), ...power()]),
      structure("quadratic", "Quadratic formula", "\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}", () => [
        raw("\\frac{-b\\pm\\sqrt{b^{2}-4ac}}{2a}", "Quadratic formula", "(-b±√(b^2-4ac))/(2a)"),
      ]),
      structure("log", "Logarithm", "\\log_{\\square}\\square", () => [
        template("log", "Logarithm", [
          literal("\\log_{", "log", "log"),
          slot("expression"),
          literal("}\\left(", "", ""),
          slot("expression"),
          literal("\\right)", ")", ")"),
        ]),
      ]),
      structure("ln", "Natural logarithm", "\\ln\\square", () => functionCall("ln", "\\ln")),
      structure("log10", "Log base 10", "\\log\\square", () => functionCall("log10", "\\log")),
      structure("binom", "Binomial coefficient", "\\binom{n}{k}", () => [
        template("binom", "Binomial coefficient", [
          literal("\\binom{", "(", "("),
          slot("expression"),
          literal("}{", ", ", ", "),
          slot("expression"),
          literal("}", ")", ")"),
        ]),
      ]),
      structure("factorial", "Factorial", "n!", () => [literal("!")]),
      structure("floor", "Floor", "\\lfloor x\\rfloor", () => [
        template("floor", "Floor", [literal("\\lfloor "), slot("expression"), literal(" \\rfloor")]),
      ]),
      structure("ceil", "Ceiling", "\\lceil x\\rceil", () => [
        template("ceil", "Ceiling", [literal("\\lceil "), slot("expression"), literal(" \\rceil")]),
      ]),
      structure("nthterm", "nth term (arithmetic)", "a_n = a_1+(n-1)d", () => [
        raw("a_{n}=a_{1}+(n-1)d", "Arithmetic nth term", "aₙ = a₁ + (n−1)d"),
      ]),
      structure("geothterm", "nth term (geometric)", "a_n = a_1 r^{n-1}", () => [
        raw("a_{n}=a_{1}r^{n-1}", "Geometric nth term", "aₙ = a₁r^(n−1)"),
      ]),
      structure("geosum", "Sum to infinity", "S_\\infty=\\frac{a}{1-r}", () => [
        raw("S_{\\infty}=\\frac{a}{1-r}", "Sum to infinity", "S∞ = a/(1−r)"),
      ]),
    ],
  },
  {
    id: "relations",
    label: "Equations & inequalities",
    hint: "Comparison, implication and proportionality.",
    entries: [
      texSymbol("ne", "Not equal", "\\ne"),
      texSymbol("lt", "Less than", "<"),
      texSymbol("gt", "Greater than", ">"),
      texSymbol("le", "Less than or equal", "\\le"),
      texSymbol("ge", "Greater than or equal", "\\ge"),
      texSymbol("approx", "Approximately", "\\approx"),
      texSymbol("equiv", "Identical to", "\\equiv"),
      texSymbol("propto", "Proportional to", "\\propto"),
      texSymbol("implies", "Implies", "\\Rightarrow"),
      texSymbol("iff", "If and only if", "\\Leftrightarrow"),
      texSymbol("therefore", "Therefore", "\\therefore"),
      texSymbol("because", "Because", "\\because"),
      texSymbol("pm", "Plus or minus", "\\pm"),
      texSymbol("infinity", "Infinity", "\\infty"),
    ],
  },
  {
    id: "calculus",
    label: "Calculus",
    hint: "Limits, derivatives, integrals, sums and products.",
    entries: [
      structure("limit", "Limit", "\\lim_{x\\to a}", limit),
      structure("derivative", "Derivative", "\\frac{d}{dx}", derivative),
      structure("secondderivative", "Second derivative", "\\frac{d^2y}{dx^2}", () => [
        template("secondderiv", "Second derivative", [
          literal("\\frac{d^{2}}{d"),
          slot("expression", "x"),
          literal("^{2}}\\left(", "²", "²"),
          slot("expression"),
          literal("\\right)", ")", ")"),
        ]),
      ]),
      structure("partial", "Partial derivative", "\\frac{\\partial}{\\partial x}", partialDerivative),
      structure("int", "Definite integral", "\\int_{a}^{b}", () => integral("int")),
      structure("indefint", "Indefinite integral", "\\int \\square \\, dx", () => [
        template("indefint", "Indefinite integral", [
          literal("\\int "),
          slot("expression"),
          literal("\\, dx"),
        ]),
      ]),
      structure("iint", "Double integral", "\\iint", () => integral("iint")),
      structure("oint", "Contour integral", "\\oint", () => integral("oint")),
      structure("sum", "Summation", "\\sum_{i=1}^{n}", summation),
      structure("prod", "Product", "\\prod_{i=1}^{n}", product),
      structure("evalbar", "Evaluate between limits", "\\left[\\square\\right]_{a}^{b}", () => [
        template("evalbar", "Evaluation bar", [
          literal("\\left[", "[", "["),
          slot("expression"),
          literal("\\right]_{", "]", "]"),
          slot("expression"),
          literal("}^{"),
          slot("expression"),
          literal("}"),
        ]),
      ]),
      texSymbol("to", "Tends to", "\\to"),
      texSymbol("nabla", "Gradient", "\\nabla"),
      texSymbol("dot", "Dot (time derivative)", "\\dot{x}"),
    ],
  },
  {
    id: "trigonometry",
    label: "Trigonometry",
    hint: "The trigonometric and hyperbolic functions.",
    entries: [
      structure("sin", "Sine", "\\sin\\square", () => functionCall("sin", "\\sin")),
      structure("cos", "Cosine", "\\cos\\square", () => functionCall("cos", "\\cos")),
      structure("tan", "Tangent", "\\tan\\square", () => functionCall("tan", "\\tan")),
      structure("arcsin", "Inverse sine", "\\sin^{-1}", () => functionCall("arcsin", "\\sin^{-1}")),
      structure("arccos", "Inverse cosine", "\\cos^{-1}", () => functionCall("arccos", "\\cos^{-1}")),
      structure("arctan", "Inverse tangent", "\\tan^{-1}", () => functionCall("arctan", "\\tan^{-1}")),
      structure("sinh", "Hyperbolic sine", "\\sinh", () => functionCall("sinh", "\\sinh")),
      structure("cosh", "Hyperbolic cosine", "\\cosh", () => functionCall("cosh", "\\cosh")),
      structure("tanh", "Hyperbolic tangent", "\\tanh", () => functionCall("tanh", "\\tanh")),
      texSymbol("degree", "Degrees", "^\\circ"),
      texSymbol("radian", "Radians", "\\text{rad}"),
      structure("sineRule", "Sine rule", "\\frac{a}{\\sin A}=\\frac{b}{\\sin B}", () => [
        raw("\\frac{a}{\\sin A}=\\frac{b}{\\sin B}", "Sine rule", "a/sin A = b/sin B"),
      ]),
      structure("cosineRule", "Cosine rule", "a^2=b^2+c^2-2bc\\cos A", () => [
        raw("a^{2}=b^{2}+c^{2}-2bc\\cos A", "Cosine rule", "a² = b² + c² − 2bc cos A"),
      ]),
    ],
  },
  {
    id: "geometry-vectors",
    label: "Geometry & vectors",
    hint: "Angles, segments, circles and vector notation.",
    entries: [
      texSymbol("angle", "Angle", "\\angle"),
      texSymbol("parallel", "Parallel", "\\parallel"),
      texSymbol("perpendicular", "Perpendicular", "\\perp"),
      texSymbol("triangle", "Triangle", "\\triangle"),
      texSymbol("congruent", "Congruent", "\\cong"),
      texSymbol("similar", "Similar", "\\sim"),
      structure("segment", "Line segment", "\\overline{AB}", () => [
        template("segment", "Line segment", [literal("\\overline{", "AB‾", "AB‾"), slot("expression", "AB"), literal("}", "", "")]),
      ]),
      structure("arc", "Arc", "\\widehat{AB}", () => [
        template("arc", "Arc", [literal("\\widehat{", "AB\u0302", "AB\u0302"), slot("expression", "AB"), literal("}", "", "")]),
      ]),
      structure("directed", "Directed segment", "\\overrightarrow{AB}", () => [
        template("directed", "Directed segment", [literal("\\overrightarrow{", "AB\u20d7", "AB\u20d7"), slot("expression", "AB"), literal("}", "", "")]),
      ]),
      structure("vector", "Vector", "\\vec{a}", () => [
        template("vector", "Vector", [literal("\\vec{", "a\u20d7", "a\u20d7"), slot("expression", "a"), literal("}", "", "")]),
      ]),
      structure("magnitude", "Magnitude", "\\left|\\vec{a}\\right|", () => [
        template("magnitude", "Magnitude", [literal("\\left|\\vec{", "|", "|"), slot("expression", "a"), literal("}\\right|", "|", "|")]),
      ]),
      structure("dotproduct", "Dot product", "\\vec{a}\\cdot\\vec{b}", () => [
        template("dotproduct", "Dot product", [
          literal("\\vec{", "a\u20d7", "a\u20d7"),
          slot("expression", "a"),
          literal("}\\cdot\\vec{", " · b\u20d7", " · b\u20d7"),
          slot("expression", "b"),
          literal("}", "", ""),
        ]),
      ]),
      structure("circlearea", "Area of a circle", "\\pi r^2", () => [literal("\\pi r^{2}")]),
      structure("circumference", "Circumference", "2\\pi r", () => [literal("2\\pi r")]),
    ],
  },
  {
    id: "matrices",
    label: "Matrices",
    hint: "Matrices, determinants and vectors as column matrices.",
    entries: [
      structure("matrix2", "2×2 matrix", "\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}", () => matrix(2, 2, "pmatrix")),
      structure("matrix3", "3×3 matrix", "\\begin{pmatrix}\\cdot&\\cdot&\\cdot\\end{pmatrix}", () => matrix(3, 3, "pmatrix")),
      structure("bracketmatrix", "2×2 matrix (brackets)", "\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}", () => matrix(2, 2, "bmatrix")),
      structure("determinant", "2×2 determinant", "\\begin{vmatrix}a&b\\\\c&d\\end{vmatrix}", () => matrix(2, 2, "vmatrix")),
      structure("columnvector", "Column vector", "\\begin{pmatrix}a\\\\b\\end{pmatrix}", () => matrix(2, 1, "pmatrix")),
      structure("identity", "Identity matrix", "I_2", () => [literal("I_{2}")]),
      structure("inverse", "Inverse matrix", "A^{-1}", () => [literal("A^{-1}")]),
      structure("transpose", "Transpose", "A^{T}", () => [literal("A^{T}")]),
      structure("det", "Determinant of A", "\\det(A)", () => functionCall("det", "\\det")),
    ],
  },
  {
    id: "sets-logic",
    label: "Sets & logic",
    hint: "Set notation, number systems and logic symbols.",
    entries: [
      texSymbol("in", "Belongs to", "\\in"),
      texSymbol("notin", "Does not belong to", "\\notin"),
      texSymbol("subset", "Subset", "\\subset"),
      texSymbol("subseteq", "Subset or equal", "\\subseteq"),
      texSymbol("union", "Union", "\\cup"),
      texSymbol("intersect", "Intersection", "\\cap"),
      texSymbol("setminus", "Set difference", "\\setminus"),
      texSymbol("emptyset", "Empty set", "\\emptyset"),
      texSymbol("naturals", "Natural numbers", "\\mathbb{N}"),
      texSymbol("integers", "Integers", "\\mathbb{Z}"),
      texSymbol("rationals", "Rational numbers", "\\mathbb{Q}"),
      texSymbol("reals", "Real numbers", "\\mathbb{R}"),
      texSymbol("complex", "Complex numbers", "\\mathbb{C}"),
      texSymbol("forall", "For all", "\\forall"),
      texSymbol("exists", "There exists", "\\exists"),
      texSymbol("and", "And", "\\land"),
      texSymbol("or", "Or", "\\lor"),
      texSymbol("not", "Not", "\\neg"),
    ],
  },
  {
    id: "statistics",
    label: "Statistics",
    hint: "Probability, averages and distributions.",
    entries: [
      structure("mean", "Mean", "\\bar{x}", () => [
        template("mean", "Mean", [literal("\\bar{", "x\u0304", "x\u0304"), slot("expression", "x"), literal("}", "", "")]),
      ]),
      structure("estimate", "Estimate", "\\hat{x}", () => [
        template("estimate", "Estimate", [literal("\\hat{", "x\u0302", "x\u0302"), slot("expression", "x"), literal("}", "", "")]),
      ]),
      structure("sd", "Standard deviation", "\\sigma", () => [literal("\\sigma")]),
      structure("variance", "Variance", "\\sigma^2", () => [literal("\\sigma^{2}")]),
      structure("probability", "Probability", "P(A)", () => functionCall("probability", "P")),
      structure("conditional", "Conditional probability", "P(A\\mid B)", () => [
        template("conditional", "Conditional probability", [
          literal("P\\left(", "P(", "P("),
          slot("expression", "A"),
          literal("\\mid ", "|", "|"),
          slot("expression", "B"),
          literal("\\right)", ")", ")"),
        ]),
      ]),
      structure("combination", "Combination", "{}^{n}C_{r}", () => [
        template("combination", "Combination", [
          literal("{}^{", "", ""),
          slot("expression", "n"),
          literal("}C_{", "C", "C"),
          slot("expression", "r"),
          literal("}", "", ""),
        ]),
      ]),
      structure("permutation", "Permutation", "{}^{n}P_{r}", () => [
        template("permutation", "Permutation", [
          literal("{}^{", "", ""),
          slot("expression", "n"),
          literal("}P_{", "P", "P"),
          slot("expression", "r"),
          literal("}", "", ""),
        ]),
      ]),
      structure("expected", "Expected value", "E(X)", () => functionCall("expected", "E")),
      structure("normal", "Normal distribution", "X\\sim N(\\mu,\\sigma^2)", () => [
        raw("X\\sim N\\left(\\mu,\\sigma^{2}\\right)", "Normal distribution", "X ~ N(µ, σ²)"),
      ]),
      structure("chisq", "Chi-squared", "\\chi^2", () => [literal("\\chi^{2}")]),
    ],
  },
  {
    id: "greek",
    label: "Greek letters",
    hint: "The Greek alphabet used across mathematics and science.",
    entries: [
      texSymbol("alpha", "alpha", "\\alpha"),
      texSymbol("beta", "beta", "\\beta"),
      texSymbol("gamma", "gamma", "\\gamma"),
      texSymbol("delta", "delta", "\\delta"),
      texSymbol("epsilon", "epsilon", "\\epsilon"),
      texSymbol("theta", "theta", "\\theta"),
      texSymbol("lambda", "lambda", "\\lambda"),
      texSymbol("mu", "mu", "\\mu"),
      texSymbol("nu", "nu", "\\nu"),
      texSymbol("pi", "pi", "\\pi"),
      texSymbol("rho", "rho", "\\rho"),
      texSymbol("sigma", "sigma", "\\sigma"),
      texSymbol("tau", "tau", "\\tau"),
      texSymbol("phi", "phi", "\\phi"),
      texSymbol("omega", "omega", "\\omega"),
      texSymbol("Delta", "Delta (capital)", "\\Delta"),
      texSymbol("Sigma", "Sigma (capital)", "\\Sigma"),
      texSymbol("Omega", "Omega (capital)", "\\Omega"),
    ],
  },
  {
    id: "units",
    label: "Units & science",
    hint: "SI units, scientific notation and chemical formulae.",
    entries: [
      structure("sci", "Scientific notation", "\\times 10^{n}", () => [
        template("sci", "Scientific notation", [literal("\\times 10^{", "×10", "×10"), slot("number", "n"), literal("}", "", "")]),
      ]),
      structure("perSecond", "Metres per second", "\\text{m/s}", () => [
        template("unit-speed", "Metres per second", [literal("\\,\\text{m/s}", " m/s")]),
      ]),
      structure("acceleration", "Metres per second squared", "\\text{m/s}^2", () => [
        template("unit-accel", "Metres per second squared", [literal("\\,\\text{m/s}^{2}", " m/s²")]),
      ]),
      structure("newton", "Newton", "\\text{N}", () => [literal("\\,\\text{N}", " N")]),
      structure("joule", "Joule", "\\text{J}", () => [literal("\\,\\text{J}", " J")]),
      structure("watt", "Watt", "\\text{W}", () => [literal("\\,\\text{W}", " W")]),
      structure("pascal", "Pascal", "\\text{Pa}", () => [literal("\\,\\text{Pa}", " Pa")]),
      structure("volt", "Volt", "\\text{V}", () => [literal("\\,\\text{V}", " V")]),
      structure("hertz", "Hertz", "\\text{Hz}", () => [literal("\\,\\text{Hz}", " Hz")]),
      structure("celsius", "Degrees Celsius", "^{\\circ}\\text{C}", () => [literal("^{\\circ}\\text{C}")]),
      structure("mole", "Mole", "\\text{mol}", () => [literal("\\text{mol}")]),
      structure("concentration", "Concentration", "\\text{mol/L}", () => [literal("\\text{mol/L}")]),
      structure("density", "Density", "\\text{g/cm}^3", () => [literal("\\text{g/cm}^{3}")]),
      structure("reaction", "Reaction arrow", "\\rightarrow", () => [literal(" \\rightarrow ")]),
      structure("equilibrium", "Equilibrium arrow", "\\rightleftharpoons", () => [literal(" \\rightleftharpoons ")]),
      structure("water", "Water", "\\mathrm{H_2O}", () => [literal("\\mathrm{H_{2}O}")]),
      structure("carbondioxide", "Carbon dioxide", "\\mathrm{CO_2}", () => [literal("\\mathrm{CO_{2}}")]),
      structure("acid", "Sulfuric acid", "\\mathrm{H_2SO_4}", () => [literal("\\mathrm{H_{2}SO_{4}}")]),
    ],
  },
  {
    id: "structures",
    label: "Structures",
    hint: "Piecewise functions, braces and annotations.",
    entries: [
      structure("cases", "Piecewise function", "\\begin{cases}\\end{cases}", cases),
      structure("overbrace", "Overbrace", "\\overbrace{a+b}^{n}", () => [
        template("overbrace", "Overbrace", [
          literal("\\overbrace{", "⏞", "⏞"),
          slot("expression"),
          literal("}^{", "", ""),
          slot("expression"),
          literal("}", "", ""),
        ]),
      ]),
      structure("underbrace", "Underbrace", "\\underbrace{a+b}_{n}", () => [
        template("underbrace", "Underbrace", [
          literal("\\underbrace{", "⏟", "⏟"),
          slot("expression"),
          literal("}_{", "", ""),
          slot("expression"),
          literal("}", "", ""),
        ]),
      ]),
      structure("boxed", "Boxed answer", "\\boxed{x}", () => [
        template("boxed", "Boxed answer", [literal("\\boxed{", "▭ ", "▭ "), slot("expression"), literal("}", "", "")]),
      ]),
      structure("overline", "Overline", "\\overline{x}", () => [
        template("overline", "Overline", [literal("\\overline{", "x‾", "x‾"), slot("expression"), literal("}", "", "")]),
      ]),
      structure("text", "Text inside mathematics", "\\text{…}", () => [
        template("text", "Text", [literal("\\text{", "text: ", "text: "), slot("expression"), literal("}", "", "")]),
      ]),
    ],
  },
];

/** Two-level navigation: the groups shown above the category row. */
export const MATH_PALETTE_GROUPS: PaletteGroup[] = [
  { id: "common", label: "Common", categories: ["basic", "algebra", "relations"] },
  { id: "advanced", label: "Advanced", categories: ["calculus", "trigonometry", "geometry-vectors"] },
  { id: "specialist", label: "Specialist", categories: ["matrices", "sets-logic", "statistics"] },
  { id: "reference", label: "Reference", categories: ["greek", "units", "structures"] },
];

export const paletteCategory = (id: string): PaletteCategory | undefined =>
  MATH_PALETTE.find((category) => category.id === id);

export const paletteEntry = (id: string): PaletteEntry | undefined => {
  for (const category of MATH_PALETTE) {
    const found = category.entries.find((entry) => entry.id === id);
    if (found) return found;
  }
  return undefined;
};

/** Flat list, used by tests that assert every key is well-formed. */
export const ALL_PALETTE_ENTRIES: PaletteEntry[] = MATH_PALETTE.flatMap((category) => category.entries);

// `symbol` is exported for hosts that want a plain literal key without the
// LaTeX spacing convention above.
export { symbol };

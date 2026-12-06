"""Registry of the 46 Areas of Concentration (verbatim from production).

Topic titles/descriptions are quoted exactly as submitted by the teachers in
`competition_submission_topics` (Supabase nqxqisjtbfsratgztmch, round
abacus-mental-maths-2026-2027). Never edit their wording.
"""

from __future__ import annotations

# stage family plans: 4 stages x family names; 50 questions per stage.
# stage 1 = Eliminatory preparation … stage 4 = Finals preparation.

def S(a: list[str], b: list[str], c: list[str], d: list[str]) -> tuple:
    return (a, b, c, d)


GRADES: dict[str, dict] = {
    "KG": {
        "grade": "KG", "label": "KG", "file": "EVALORA_KG_COMPETITION_PREPARATION",
        "title_en": "Kindergarten", "title_fr": "Maternelle (KG)",
    },
    "G1": {
        "grade": "Grade 1", "label": "CI", "file": "EVALORA_GRADE_1_COMPETITION_PREPARATION",
        "title_en": "Grade 1", "title_fr": "Grade 1 (CI)",
    },
    "G2": {
        "grade": "Grade 2", "label": "CP", "file": "EVALORA_GRADE_2_COMPETITION_PREPARATION",
        "title_en": "Grade 2", "title_fr": "Grade 2 (CP)",
    },
    "G3": {
        "grade": "Grade 3", "label": "CE1", "file": "EVALORA_GRADE_3_COMPETITION_PREPARATION",
        "title_en": "Grade 3", "title_fr": "Grade 3 (CE1)",
    },
    "G5": {
        "grade": "Grade 5", "label": "CM1", "file": "EVALORA_GRADE_5_COMPETITION_PREPARATION",
        "title_en": "Grade 5", "title_fr": "Grade 5 (CM1)",
    },
    "G6": {
        "grade": "Grade 6", "label": "Grade 6 / CM2 — MYP 1",
        "file": "EVALORA_GRADE_6_COMPETITION_PREPARATION",
        "title_en": "Grade 6 (MYP 1)", "title_fr": "Grade 6 (CM2 — MYP 1)",
    },
    "G7": {
        "grade": "Grade 7", "label": "Grade 7 — MYP 2",
        "file": "EVALORA_GRADE_7_COMPETITION_PREPARATION",
        "title_en": "Grade 7 (MYP 2)", "title_fr": "Grade 7 (MYP 2)",
    },
    "G9": {
        "grade": "Grade 9", "label": "Grade 9 — MYP 4",
        "file": "EVALORA_GRADE_9_COMPETITION_PREPARATION",
        "title_en": "Grade 9 (MYP 4)", "title_fr": "Grade 9 (MYP 4)",
    },
    "G10": {
        "grade": "Grade 10", "label": "Grade 10 — MYP 5",
        "file": "EVALORA_GRADE_10_COMPETITION_PREPARATION",
        "title_en": "Grade 10 (MYP 5)", "title_fr": "Grade 10 (MYP 5)",
    },
}

# Classes in competition scope with NO composition (reported, no workbook):
MISSING_CLASSES = [
    ("Grade 4", "CE2"), ("Grade 8", "Grade 8 — MYP 3"),
    ("Grade 11", "Grade 11"), ("Grade 12", "Grade 12"),
    ("Grade 13", "Grade 13"),
]

AOC_LIST: list[dict] = [
    # ---------------------------------------------------------------- KG (fr)
    dict(
        key="KG-fr-1", grade="KG", subject="french_maths", lang="fr",
        teacher="HOUNGBEDJI ROSALINE", position=1,
        title="Le chiffre qui vient immédiatement avant, entre, après. Comparaison , suite numérique , dénombrement des quantités, les formes géométriques, compté à rebours, les solides , j'ordonne les nombres par ordre croissant, identification des nombres parmis d'autres , addiction, soustraction.",
        description=None,
        stages=S(
            ["before_after", "compare_sign", "count_dots", "subitize"],
            ["order_numbers_kg", "count_back", "shape_solid", "story_small"],
            ["missing_small", "pattern_tiles", "add_chain_small", "true_false_math"],
            ["number_riddle_kg", "shape_solid", "story_small", "before_after"],
        ),
    ),
    # -------------------------------------------------------------- G1 (fr)
    dict(
        key="G1-fr-1", grade="G1", subject="french_maths", lang="fr",
        teacher="AKODOGBO Thimoté", position=1,
        title="Les nombres de 0 à 10 écriture en chiffres et en lettres, la comparaison des nombres de 0 à 10, les nombres de la famille, le nombre qui se trouve immédiatement avant ou après, Addition des nombres de 0 à 10",
        description="Addition des nombres de 0 à 10, les nombres de la famille, la comparaison des nombres de 0 à 10.",
        stages=S(
            ["number_letters", "family_neighbours", "compare_sign", "add_chain_small"],
            ["missing_small", "before_after", "story_small", "count_dots"],
            ["true_false_math", "order_numbers_kg", "add_vertical", "subitize"],
            ["number_riddle_kg", "story_small", "compare_sign", "add_chain_small"],
        ),
    ),
    # -------------------------------------------------------------- G2 (en)
    dict(
        key="G2-en-1", grade="G2", subject="english_maths", lang="en",
        teacher="Arhewoh Amanda", position=1,
        title="Number up to 200",
        description="1. Number names \n2. Place value \n3. Comparing numbers \n4. Even and odd numbers",
        stages=S(
            ["word_names_1000", "place_hundreds", "compare_sign", "even_odd_range"],
            ["ten_more_less", "expanded_form", "order_big", "number_line_hops"],
            ["riddle_digits", "digit_value", "count_range", "true_false_math"],
            ["missing_small", "order_big", "even_odd_range", "expanded_form"],
        ),
    ),
    dict(
        key="G2-en-2", grade="G2", subject="english_maths", lang="en",
        teacher="Arhewoh Amanda", position=2,
        title="Addition",
        description="1. Adding three 2-digit numbers \n2. Addition with regrouping to ten and more than ten",
        stages=S(
            ["add_vertical", "add_chain_small", "missing_small", "story_small"],
            ["add_three", "true_false_math", "compare_expr", "missing_small"],
            ["add_chain_ops", "story_multistep", "vertical_fill", "add_three"],
            ["make_target", "story_multistep", "add_chain_ops", "add_three"],
        ),
    ),
    dict(
        key="G2-en-3", grade="G2", subject="english_maths", lang="en",
        teacher="Arhewoh Amanda", position=3,
        title="Subtraction",
        description="1. Count back to subtract ( numbers up to 50)\n2. Subtraction using a number line \n3. Subtracting a 2-digit number from a 2-digit number \n4. Subtraction with 0 and 1 in the ones place",
        stages=S(
            ["sub_vertical", "number_line_hops", "count_back", "story_small"],
            ["missing_small", "sub_zero_ones", "true_false_math", "compare_expr"],
            ["sub_chain_ops", "vertical_fill", "story_multistep", "sub_zero_ones"],
            ["make_target", "story_multistep", "sub_chain_ops", "riddle_digits"],
        ),
    ),
    dict(
        key="G2-en-4", grade="G2", subject="english_maths", lang="en",
        teacher="Arhewoh Amanda", position=4,
        title="Numbers up to 1000",
        description="1. Numbers in hundreds \n2. Numbers names up to 1000 \n3. 10 more than or less than,  100 more than and 100 less than \n4. Building Numbers ( hundreds,  tens and ones) \n5. Comparing numbers \n6. Order of numbers \n7. 3-digit numbers Addition without Regrouping",
        stages=S(
            ["place_hundreds", "word_names_1000", "ten_more_less", "compare_sign"],
            ["expanded_form", "order_big", "add_vertical", "digit_value"],
            ["riddle_digits", "count_range", "missing_small", "true_false_math"],
            ["order_big", "add_chain_ops", "expanded_form", "make_target"],
        ),
    ),
    # -------------------------------------------------------------- G2 (fr)
    dict(
        key="G2-fr-1", grade="G2", subject="french_maths", lang="fr",
        teacher="Jérémia Azandegbe", position=1,
        title="Addition sans retenue, des nombres de 0 à 300.",
        description=None,
        stages=S(
            ["add_vertical", "add_chain_small", "missing_small", "story_small"],
            ["compare_expr", "true_false_math", "add_three", "order_numbers_kg"],
            ["add_chain_ops", "story_multistep", "vertical_fill", "make_target"],
            ["story_multistep", "add_chain_ops", "riddle_digits", "add_three"],
        ),
    ),
    dict(
        key="G2-fr-2", grade="G2", subject="french_maths", lang="fr",
        teacher="Jérémia Azandegbe", position=2,
        title="Addition avec retenue, des nombres de 0 à 300.",
        description=None,
        stages=S(
            ["add_vertical", "add_chain_small", "missing_small", "story_small"],
            ["add_three", "vertical_fill", "true_false_math", "compare_expr"],
            ["add_chain_ops", "story_multistep", "make_target", "add_three"],
            ["story_multistep", "add_chain_ops", "riddle_digits", "vertical_fill"],
        ),
    ),
    dict(
        key="G2-fr-3", grade="G2", subject="french_maths", lang="fr",
        teacher="Jérémia Azandegbe", position=3,
        title="Soustraction sans retenue, des nombres de 0 à 300.",
        description=None,
        stages=S(
            ["sub_vertical", "count_back", "missing_small", "story_small"],
            ["compare_expr", "true_false_math", "number_line_hops", "order_numbers_kg"],
            ["sub_chain_ops", "story_multistep", "vertical_fill", "make_target"],
            ["story_multistep", "sub_chain_ops", "riddle_digits", "sub_zero_ones"],
        ),
    ),
    dict(
        key="G2-fr-4", grade="G2", subject="french_maths", lang="fr",
        teacher="Jérémia Azandegbe", position=4,
        title="Soustraction avec retenue, des nombres de 0 à 300.",
        description=None,
        stages=S(
            ["sub_vertical", "missing_small", "story_small", "sub_zero_ones"],
            ["vertical_fill", "true_false_math", "compare_expr", "count_back"],
            ["sub_chain_ops", "story_multistep", "make_target", "vertical_fill"],
            ["story_multistep", "sub_chain_ops", "riddle_digits", "sub_zero_ones"],
        ),
    ),
    dict(
        key="G2-fr-5", grade="G2", subject="french_maths", lang="fr",
        teacher="Jérémia Azandegbe", position=5,
        title="Ranger les nombres dans l'ordre croissant et d\u00e9croissant .",
        description=None,
        stages=S(
            ["order_numbers_kg", "compare_sign", "order_big", "count_dots"],
            ["true_false_math", "order_big", "missing_small", "subitize"],
            ["order_big", "riddle_digits", "compare_expr", "number_line_hops"],
            ["order_big", "true_false_math", "riddle_digits", "make_target"],
        ),
    ),
    dict(
        key="G2-fr-6", grade="G2", subject="french_maths", lang="fr",
        teacher="Jérémia Azandegbe", position=6,
        title="Comptage et decomptage des nombres.",
        description=None,
        stages=S(
            ["count_back", "count_dots", "number_line_hops", "before_after"],
            ["subitize", "count_back", "missing_small", "story_small"],
            ["number_line_hops", "count_range", "true_false_math", "add_chain_small"],
            ["count_back", "order_numbers_kg", "story_multistep", "compare_expr"],
        ),
    ),
    # -------------------------------------------------------------- G3 (en)
    dict(
        key="G3-en-1", grade="G3", subject="english_maths", lang="en",
        teacher="Ifeanyi Chidinma Joy", position=1,
        title="chapter 1,2,3,8 and about to do chapter 4",
        description="place value, numbers in words, expanded form, standard form, comparing numbers, ordering,building numbers, Rounding numbers, odd and even number and ordinals . in fact every thing in each chapter given",
        stages=S(
            ["place_hundreds", "word_names_1000", "expanded_form", "compare_sign"],
            ["order_big", "round_place", "even_odd_range", "ordinal_position"],
            ["riddle_digits", "digit_value", "count_range", "true_false_math"],
            ["round_place", "make_target", "expanded_form", "riddle_digits"],
        ),
    ),
    # -------------------------------------------------------------- G3 (fr)
    dict(
        key="G3-fr-1", grade="G3", subject="french_maths", lang="fr",
        teacher="Mr Elias", position=1,
        title="Addition et soustraction des nombres de 0 à 1000",
        description=None,
        stages=S(
            ["add_vertical", "sub_vertical", "add_chain_small", "story_small"],
            ["missing_small", "true_false_math", "compare_expr", "add_three"],
            ["add_chain_ops", "sub_chain_ops", "story_multistep", "vertical_fill"],
            ["make_target", "story_multistep", "add_chain_ops", "riddle_digits"],
        ),
    ),
    dict(
        key="G3-fr-2", grade="G3", subject="french_maths", lang="fr",
        teacher="Mr Elias", position=2,
        title="D\u00e9composition et recomposition des nombres de 0 à 1000",
        description=None,
        stages=S(
            ["expanded_form", "place_hundreds", "word_names_1000", "compare_sign"],
            ["decompose_recompose", "order_big", "true_false_math", "digit_value"],
            ["riddle_digits", "decompose_recompose", "missing_small", "count_range"],
            ["decompose_recompose", "make_target", "riddle_digits", "expanded_form"],
        ),
    ),
    dict(
        key="G3-fr-3", grade="G3", subject="french_maths", lang="fr",
        teacher="Mr Elias", position=3,
        title="La valeur de position d'un chiffre dans un nombre",
        description=None,
        stages=S(
            ["digit_value", "place_hundreds", "expanded_form", "compare_sign"],
            ["word_names_1000", "true_false_math", "digit_value", "count_range"],
            ["riddle_digits", "decompose_recompose", "digit_value", "order_big"],
            ["make_target", "riddle_digits", "digit_value", "expanded_form"],
        ),
    ),
    dict(
        key="G3-fr-4", grade="G3", subject="french_maths", lang="fr",
        teacher="Mr Elias", position=4,
        title="Rangement des nombres dans l'ordre croissant et d\u00e9croissant",
        description=None,
        stages=S(
            ["order_big", "compare_sign", "order_numbers_kg", "count_dots"],
            ["true_false_math", "order_big", "missing_small", "number_line_hops"],
            ["order_big", "riddle_digits", "compare_expr", "count_range"],
            ["order_big", "true_false_math", "make_target", "riddle_digits"],
        ),
    ),
    dict(
        key="G3-fr-5", grade="G3", subject="french_maths", lang="fr",
        teacher="Mr Elias", position=5,
        title="Comparaison",
        description=None,
        stages=S(
            ["compare_sign", "order_big", "true_false_math", "compare_expr"],
            ["digit_value", "compare_sign", "missing_small", "count_range"],
            ["compare_expr", "order_big", "true_false_math", "riddle_digits"],
            ["compare_expr", "make_target", "true_false_math", "order_big"],
        ),
    ),
    dict(
        key="G3-fr-6", grade="G3", subject="french_maths", lang="fr",
        teacher="Mr Elias", position=6,
        title="Les sous-multiples du m\u00e8tre: mesure de longueur",
        description=None,
        stages=S(
            ["length_measure", "compare_sign", "count_dots", "story_small"],
            ["length_measure", "true_false_math", "missing_small", "order_big"],
            ["length_measure", "story_multistep", "compare_expr", "count_range"],
            ["length_measure", "riddle_digits", "story_multistep", "true_false_math"],
        ),
    ),
    # -------------------------------------------------------------- G5 (en)
    dict(
        key="G5-en-1", grade="G5", subject="english_maths", lang="en",
        teacher="NWACHUKWU GLADYS", position=1,
        title="Number systems, factors and multiples, addition and subtraction of numbers, decimals, word problems on multiplication and division, fractions, percentages",
        description=None,
        stages=S(
            ["place_decimals", "factors_multiples", "decimal_ops", "fraction_basics"],
            ["mult_div_story", "percent_basics", "add_chain_ops", "even_odd_range"],
            ["lcm_hcf", "decimal_ops", "fraction_basics", "story_multistep"],
            ["percent_basics", "riddle_digits", "mult_div_story", "make_target"],
        ),
    ),
    # -------------------------------------------------------------- G6 (en)
    dict(
        key="G6-en-1", grade="G6", subject="english_maths", lang="en",
        teacher="Oluwole Ayokunmi Esther", position=1,
        title="Place Values",
        description="Place Values of bigger numbers also place Values of decimal numbers",
        stages=S(
            ["place_decimals", "expanded_form", "digit_value", "compare_sign"],
            ["word_names_1000", "true_false_math", "order_big", "digit_value"],
            ["riddle_digits", "count_range", "expanded_form", "missing_small"],
            ["place_decimals", "make_target", "riddle_digits", "compare_expr"],
        ),
    ),
    dict(
        key="G6-en-2", grade="G6", subject="english_maths", lang="en",
        teacher="Oluwole Ayokunmi Esther", position=2,
        title="Factors: LCF AND HCF",
        description="Finding the LCM AND HCF of numbers",
        stages=S(
            ["factors_multiples", "lcm_hcf", "prime_factor", "true_false_math"],
            ["lcm_hcf", "factors_multiples", "missing_small", "compare_expr"],
            ["prime_factor", "lcm_hcf", "count_range", "story_multistep"],
            ["lcm_hcf", "prime_factor", "make_target", "riddle_digits"],
        ),
    ),
    dict(
        key="G6-en-3", grade="G6", subject="english_maths", lang="en",
        teacher="Oluwole Ayokunmi Esther", position=3,
        title="Negative and Positive numbers",
        description="Finding addition and subtraction of negative and Positive numbers.",
        stages=S(
            ["signed_ops", "number_line_hops", "compare_sign", "true_false_math"],
            ["signed_ops", "story_signed", "missing_small", "compare_expr"],
            ["signed_chain", "story_signed", "signed_ops", "riddle_digits"],
            ["signed_chain", "make_target", "story_signed", "signed_ops"],
        ),
    ),
    dict(
        key="G6-en-4", grade="G6", subject="english_maths", lang="en",
        teacher="Oluwole Ayokunmi Esther", position=4,
        title="Roots and cube root",
        description="Finding the square root and cube root of numbers",
        stages=S(
            ["roots", "compare_sign", "true_false_math", "missing_small"],
            ["roots", "roots", "compare_expr", "count_range"],
            ["roots", "story_multistep", "riddle_digits", "true_false_math"],
            ["roots", "make_target", "compare_expr", "roots"],
        ),
    ),
    dict(
        key="G6-en-5", grade="G6", subject="english_maths", lang="en",
        teacher="Oluwole Ayokunmi Esther", position=5,
        title="Equations, substitution method, integers",
        description=None,
        stages=S(
            ["equation_linear", "substitution_eval", "signed_ops", "true_false_math"],
            ["equation_linear", "missing_small", "compare_expr", "substitution_eval"],
            ["equation_linear", "story_equation", "signed_chain", "riddle_digits"],
            ["equation_linear", "story_equation", "make_target", "equation_linear"],
        ),
    ),
    dict(
        key="G6-en-6", grade="G6", subject="english_maths", lang="en",
        teacher="Oluwole Ayokunmi Esther", position=6,
        title="Basic geometrical ideas",
        description="Lines, point, ray, line segment, types of angles.",
        stages=S(
            ["geometry_basics", "angle_classify", "count_dots", "true_false_math"],
            ["geometry_basics", "angle_classify", "compare_sign", "shape_solid"],
            ["geometry_basics", "angle_calc_basic", "story_small", "true_false_math"],
            ["geometry_basics", "angle_calc_basic", "riddle_digits", "angle_classify"],
        ),
    ),
    # -------------------------------------------------------------- G7 (en)
    dict(
        key="G7-en-1", grade="G7", subject="english_maths", lang="en",
        teacher="Mr SADIKOU", position=1,
        title="Ratios, Rates and Proportions",
        description=None,
        stages=S(
            ["ratio_rate", "proportion_direct", "fraction_basics", "percent_basics"],
            ["ratio_rate", "currency_units", "mult_div_story", "compare_expr"],
            ["proportion_direct", "pattern_flows", "ratio_rate", "story_multistep"],
            ["ratio_rate", "proportion_direct", "make_target", "pattern_flows"],
        ),
    ),
    dict(
        key="G7-en-2", grade="G7", subject="english_maths", lang="en",
        teacher="Mr SADIKOU", position=2,
        title="SET theory , Venn diagram and simple probability",
        description=None,
        stages=S(
            ["set_venn", "probability_simple", "count_range", "true_false_math"],
            ["set_venn", "probability_simple", "compare_expr", "missing_small"],
            ["probability_simple", "set_venn", "story_multistep", "riddle_digits"],
            ["probability_simple", "set_venn", "make_target", "probability_simple"],
        ),
    ),
    dict(
        key="G7-en-3", grade="G7", subject="english_maths", lang="en",
        teacher="Mr SADIKOU", position=3,
        title="Integers",
        description=None,
        stages=S(
            ["integers_ops", "signed_ops", "compare_sign", "true_false_math"],
            ["integers_ops", "story_signed", "missing_small", "compare_expr"],
            ["signed_chain", "integers_ops", "story_signed", "number_line_hops"],
            ["signed_chain", "integers_ops", "make_target", "riddle_digits"],
        ),
    ),
    # -------------------------------------------------------------- G7 (fr)
    dict(
        key="G7-fr-1", grade="G7", subject="french_maths", lang="fr",
        teacher="GAMBA ABDEL AFIS", position=1,
        title="Cube et pav\u00e9 droit",
        description=None,
        stages=S(
            ["solid_cube", "shape_solid", "true_false_math", "compare_sign"],
            ["solid_cube", "solid_cuboid", "count_dots", "missing_small"],
            ["solid_cuboid", "solid_cube", "story_multistep", "compare_expr"],
            ["solid_cube", "solid_cuboid", "riddle_digits", "story_multistep"],
        ),
    ),
    dict(
        key="G7-fr-2", grade="G7", subject="french_maths", lang="fr",
        teacher="GAMBA ABDEL AFIS", position=2,
        title="C\u00f4ne",
        description=None,
        stages=S(
            ["solid_cone", "shape_solid", "true_false_math", "compare_sign"],
            ["solid_cone", "solid_cone", "missing_small", "count_dots"],
            ["solid_cone", "story_multistep", "compare_expr", "true_false_math"],
            ["solid_cone", "riddle_digits", "story_multistep", "solid_cone"],
        ),
    ),
    dict(
        key="G7-fr-3", grade="G7", subject="french_maths", lang="fr",
        teacher="GAMBA ABDEL AFIS", position=3,
        title="Droites, Demi droite, segment",
        description=None,
        stages=S(
            ["lines_fr", "geometry_basics", "true_false_math", "count_dots"],
            ["lines_fr", "geometry_basics", "compare_sign", "shape_solid"],
            ["lines_fr", "angle_classify", "story_small", "true_false_math"],
            ["lines_fr", "riddle_digits", "angle_classify", "geometry_basics"],
        ),
    ),
    dict(
        key="G7-fr-4", grade="G7", subject="french_maths", lang="fr",
        teacher="GAMBA ABDEL AFIS", position=4,
        title="Angles",
        description=None,
        stages=S(
            ["angles_fr", "angle_classify", "angle_calc_basic", "true_false_math"],
            ["angles_fr", "angle_calc_basic", "compare_sign", "missing_small"],
            ["angles_fr", "angle_calc_basic", "story_multistep", "compare_expr"],
            ["angles_fr", "angle_calc_basic", "riddle_digits", "angle_calc_basic"],
        ),
    ),
    # -------------------------------------------------------------- G9 (en)
    dict(
        key="G9-en-1", grade="G9", subject="english_maths", lang="en",
        teacher="Mr SADIKOU", position=1,
        title="Types of data  and  representing a  data set",
        description=None,
        stages=S(
            ["data_types", "data_display", "true_false_math", "count_range"],
            ["data_types", "data_display", "compare_expr", "missing_small"],
            ["data_display", "data_types", "story_multistep", "riddle_digits"],
            ["data_display", "data_types", "make_target", "true_false_math"],
        ),
    ),
    dict(
        key="G9-en-2", grade="G9", subject="english_maths", lang="en",
        teacher="Mr SADIKOU", position=2,
        title="Central  tendency,  spread and  standard  deviation",
        description=None,
        stages=S(
            ["stats_tendency", "stats_spread", "true_false_math", "compare_expr"],
            ["stats_tendency", "stats_spread", "missing_small", "count_range"],
            ["stats_spread", "stats_tendency", "story_multistep", "riddle_digits"],
            ["stats_spread", "stats_tendency", "make_target", "stats_spread"],
        ),
    ),
    dict(
        key="G9-en-3", grade="G9", subject="english_maths", lang="en",
        teacher="Mr SADIKOU", position=3,
        title="Interpreting  distributions  and judging  validity",
        description=None,
        stages=S(
            ["distribution_judge", "data_display", "true_false_math", "compare_expr"],
            ["distribution_judge", "stats_tendency", "missing_small", "data_types"],
            ["distribution_judge", "stats_spread", "story_multistep", "riddle_digits"],
            ["distribution_judge", "data_display", "make_target", "distribution_judge"],
        ),
    ),
    dict(
        key="G9-en-4", grade="G9", subject="english_maths", lang="en",
        teacher="Mr SADIKOU", position=4,
        title="Rational and  irrational  numbers  \u25cf Fractional  exponents  \u25cf Absolute value",
        description=None,
        stages=S(
            ["number_kinds", "fractional_exp", "abs_value", "true_false_math"],
            ["number_kinds", "fractional_exp", "abs_value", "compare_expr"],
            ["fractional_exp", "abs_value", "number_kinds", "riddle_digits"],
            ["fractional_exp", "abs_value", "make_target", "number_kinds"],
        ),
    ),
    dict(
        key="G9-en-5", grade="G9", subject="english_maths", lang="en",
        teacher="Mr SADIKOU", position=5,
        title="Direct and  indirect  proportion  \u25cf Currency and  unit conversion  \u25cf Using patterns  to work  backwards  \u25cf Quadratic  functions and  equivalent  forms",
        description=None,
        stages=S(
            ["proportion_direct", "currency_units", "pattern_flows", "quadratic_forms"],
            ["proportion_direct", "currency_units", "quadratic_forms", "compare_expr"],
            ["pattern_flows", "quadratic_forms", "proportion_direct", "story_multistep"],
            ["quadratic_forms", "currency_units", "make_target", "pattern_flows"],
        ),
    ),
    dict(
        key="G9-en-6", grade="G9", subject="english_maths", lang="en",
        teacher="Mr SADIKOU", position=6,
        title="Right-angled  triangles and  trigonometric  ratios",
        description=None,
        stages=S(
            ["trig_ratios", "pythagoras", "angle_calc_basic", "true_false_math"],
            ["trig_ratios", "pythagoras", "compare_expr", "missing_small"],
            ["pythagoras", "trig_ratios", "story_multistep", "riddle_digits"],
            ["trig_ratios", "pythagoras", "make_target", "trig_ratios"],
        ),
    ),
    # ------------------------------------------------------------- G10 (en)
    dict(
        key="G10-en-1", grade="G10", subject="english_maths", lang="en",
        teacher="Mr SADIKOU", position=1,
        title="Finding patterns in  sequences; making  generalisations;  arithmetic &  geometric sequences",
        description=None,
        stages=S(
            ["seq_patterns", "seq_nth", "true_false_math", "compare_expr"],
            ["seq_nth", "seq_patterns", "missing_small", "count_range"],
            ["seq_sum", "seq_nth", "story_multistep", "riddle_digits"],
            ["seq_sum", "seq_nth", "make_target", "seq_patterns"],
        ),
    ),
    dict(
        key="G10-en-2", grade="G10", subject="english_maths", lang="en",
        teacher="Mr SADIKOU", position=2,
        title="Comparing  arithmetic vs  geometric change;  evaluating/graphing  exponential  expressions;",
        description=None,
        stages=S(
            ["exp_change", "fractional_exp", "true_false_math", "compare_expr"],
            ["exp_change", "exp_eval", "missing_small", "data_display"],
            ["exp_eval", "exp_change", "story_multistep", "riddle_digits"],
            ["exp_eval", "exp_change", "make_target", "exp_change"],
        ),
    ),
    dict(
        key="G10-en-3", grade="G10", subject="english_maths", lang="en",
        teacher="Mr SADIKOU", position=3,
        title="Simple probability;  probability systems;  conditional  probability.",
        description=None,
        stages=S(
            ["probability_simple", "prob_systems", "conditional_prob", "true_false_math"],
            ["prob_systems", "probability_simple", "conditional_prob", "compare_expr"],
            ["conditional_prob", "prob_systems", "story_multistep", "riddle_digits"],
            ["conditional_prob", "prob_systems", "make_target", "conditional_prob"],
        ),
    ),
    # ------------------------------------------------------------- G10 (fr)
    dict(
        key="G10-fr-1", grade="G10", subject="french_maths", lang="fr",
        teacher="GAMBA ABDEL AFIS", position=1,
        title="Nombres r\u00e9els",
        description="Notion de la racine carr\u00e9e d'un nombre",
        stages=S(
            ["real_roots", "compare_sign", "true_false_math", "missing_small"],
            ["real_roots", "roots", "compare_expr", "count_range"],
            ["real_roots", "story_multistep", "riddle_digits", "true_false_math"],
            ["real_roots", "make_target", "compare_expr", "real_roots"],
        ),
    ),
    dict(
        key="G10-fr-2", grade="G10", subject="french_maths", lang="fr",
        teacher="GAMBA ABDEL AFIS", position=2,
        title="La Valeur absolue",
        description=None,
        stages=S(
            ["abs_value", "compare_sign", "true_false_math", "missing_small"],
            ["abs_value", "signed_ops", "compare_expr", "count_range"],
            ["abs_value", "story_multistep", "riddle_digits", "true_false_math"],
            ["abs_value", "make_target", "compare_expr", "abs_value"],
        ),
    ),
    dict(
        key="G10-fr-3", grade="G10", subject="french_maths", lang="fr",
        teacher="GAMBA ABDEL AFIS", position=3,
        title="Intervalles",
        description=None,
        stages=S(
            ["intervals", "compare_sign", "true_false_math", "missing_small"],
            ["intervals", "abs_value", "compare_expr", "count_range"],
            ["intervals", "story_multistep", "riddle_digits", "true_false_math"],
            ["intervals", "make_target", "abs_value", "intervals"],
        ),
    ),
    dict(
        key="G10-fr-4", grade="G10", subject="french_maths", lang="fr",
        teacher="GAMBA ABDEL AFIS", position=4,
        title="Thal\u00e8s",
        description="Propri\u00e9t\u00e9, cons\u00e9quence et r\u00e9ciproque",
        stages=S(
            ["thales", "compare_sign", "true_false_math", "missing_small"],
            ["thales", "angle_calc_basic", "compare_expr", "count_range"],
            ["thales", "story_multistep", "riddle_digits", "true_false_math"],
            ["thales", "make_target", "angle_calc_basic", "thales"],
        ),
    ),
]

QUESTIONS_PER_AOC = 200
STAGES_PER_AOC = 4
QUESTIONS_PER_STAGE = QUESTIONS_PER_AOC // STAGES_PER_AOC  # 50

STAGE_TITLES = {
    "en": [
        "Stage 1 — Eliminatory Round preparation",
        "Stage 2 — Quarter-Final preparation",
        "Stage 3 — Semi-Final preparation",
        "Stage 4 — Finals preparation",
    ],
    "fr": [
        "Palier 1 — Préparation au tour éliminatoire",
        "Palier 2 — Préparation aux quarts de finale",
        "Palier 3 — Préparation aux demi-finales",
        "Palier 4 — Préparation à la finale",
    ],
}

SUBJECT_LABELS = {
    "en": {"english_maths": "Mathematics in English",
           "french_maths": "Mathématiques en français"},
    "fr": {"english_maths": "Mathematics in English",
           "french_maths": "Mathématiques en français"},
}

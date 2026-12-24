// Turns the AI's category scores into the final grade line.
// The AI judges each category. The adding, percentage and letter grade happen here,
// so the total always matches the rubric.

export const GRADE_MARK = "[GRADE]";

const SCALE = [[97, "A+"], [93, "A"], [90, "A-"], [87, "B+"], [83, "B"], [80, "B-"], [77, "C+"], [73, "C"], [70, "C-"], [67, "D+"], [63, "D"], [60, "D-"]];
const letterFor = (pct) => (SCALE.find(([min]) => pct >= min) || [0, "F"])[1];
const tidy = (n) => String(Math.round(n * 100) / 100);

export const SCORE_RULES = `SCORING (do this first):
- Start your reply with a scoring block in exactly this format, then a blank line, then ONLY the sections requested at the end of this message:
SCORES
category name | points earned | points possible
LETTER: none
END SCORES
- Write one line for EVERY category in the rubric, using that category's own point value. Never add categories together, never leave one out, and never add a line for the total.
- Score only against the rubric, the same way no matter which sections are requested. Full points in a category means nothing the rubric asks for is missing. Take points off for each specific problem you find.
- For extra credit, write 0 as the points possible.
- If the rubric gives only one overall point value, write a single line: Overall | points earned | points possible
- If there is no rubric, or it has no point values, write a single line: Percent | your percentage | 100
- LETTER stays "none" unless the rubric sets its own letter grade scale. Then write the letter from that scale.
- Do not do any adding or percentages yourself. Where the feedback calls for the grade, write ${GRADE_MARK} and nothing else. It will be filled in.
- Do not state a total, a percentage or a letter grade anywhere else.`;

export const studentRules = (name) => `REFERRING TO THE STUDENT:
- ${name ? `The student's name is ${name}. Use the name or "they".` : `No name was given. Say "your student" to parents and "you" to the student. Never invent a name.`}
- Never guess gender. Do not write son, daughter, boy, girl, he, she, him, his or her about the student.`;

// Returns the feedback with the real grade filled in, or null if the scores can't be used.
export function finishResult(text, studentWork = "") {
  const block = text.match(/^[\s\S]*?SCORES[^\n]*\n([\s\S]*?)END SCORES[^\n]*\n?/i);
  if (!block) return null;
  const rows = [];
  let letter = "";
  for (const raw of block[1].split("\n")) {
    const line = raw.replace(/\*/g, "").trim();
    if (!line) continue;
    const own = line.match(/^LETTER:\s*(.*)$/i);
    if (own) { if (/^[A-F][+-]?$/i.test(own[1].trim())) letter = own[1].trim().toUpperCase(); continue; }
    const parts = line.split("|").map((p) => p.trim());
    if (parts.length !== 3) return null;
    const [earned, possible] = parts.slice(1).map((p) => {
      const n = p.replace(/\s*(points?|pts?\.?|%)$/i, "");
      return /^\d+(\.\d+)?$/.test(n) ? Number(n) : NaN;
    });
    // Only extra credit may be worth 0 possible points.
    if (!(possible >= 0) || !(earned >= 0) || (possible > 0 && earned > possible)) return null;
    rows.push({ name: parts[0], earned, possible });
  }
  if (!rows.length) return null;

  const earned = rows.reduce((sum, r) => sum + r.earned, 0);
  const possible = rows.reduce((sum, r) => sum + r.possible, 0);
  if (!(possible > 0)) return null;
  const pct = Math.round((earned / possible) * 100);
  const noPoints = rows.length === 1 && /^percent$/i.test(rows[0].name);
  const grade = [letter || letterFor(pct), `${pct}%`, ...(noPoints ? [] : [`${tidy(earned)}/${tidy(possible)}`])].join(" | ");

  let body = text.slice(block[0].length).trim();
  if (!body) return null;
  body = body.includes(GRADE_MARK) ? body.split(GRADE_MARK).join(grade) : `Grade: ${grade}\n\n${body}`;

  // Show the points behind the grade, so the teacher can see and question each category.
  if (rows.length > 1) {
    const points = rows.map((r) => `- ${r.name.replace(/^[-•\s]+/, "")}: ${r.possible ? `${tidy(r.earned)}/${tidy(r.possible)}` : `+${tidy(r.earned)}`}`);
    const lines = body.split("\n");
    const at = lines.findIndex((l) => l.includes(grade));
    const after = lines.slice(at + 1).join("\n").replace(/^\s*\n/, "");
    body = [...lines.slice(0, at + 1), "", "Points by category:", ...points, "", after].join("\n");
  }

  // Safety net in case the AI still guesses.
  if (!/\byour (son|daughter)\b/i.test(studentWork)) {
    body = body.replace(/\b(y)our (son|daughter)\b/gi, (m, y) => `${y}our student`);
  }
  return body;
}

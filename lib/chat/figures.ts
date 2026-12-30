/**
 * The numbers in a text, so an answer's can be held against what it was
 * written from. A made-up number is the guess that does the most harm, and the
 * one that can be caught without asking another AI.
 */
const ONES = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const WORD = `(?:${TENS.join("|")})(?:-(?:${ONES.slice(0, 9).join("|")}))?|${ONES.join("|")}`;

/** `1,200` or `1.5`, and whether it is in thousands. */
const DIGITS = /\d+(?:[.,]\d+)*(k\b)?/gi;
const WORDS = new RegExp(`\\b(?:${WORD})\\b`, "gi");
/** Written out, a number is only a claim when it counts something: "two ways" isn't one, "eight years" is. */
const COUNTED = new RegExp(
  `\\b(?:${WORD})(?=[ -](?:(?:and a half|more|other|full|straight) )?(?:years?|months?|weeks?|days?|hours?|minutes?|seconds?|times|people|engineers?|developers?|users?|customers?|clients?|percent)\\b)`,
  "gi",
);

const spelled = (word: string): string => {
  const [first, second = ""] = word.toLowerCase().split("-");
  const ten = TENS.indexOf(first);
  return String(ten < 0 ? ONES.indexOf(first) + 1 : (ten + 2) * 10 + ONES.indexOf(second) + 1);
};

/** `1,200` → `1200`, `05` → `5`, `10k` → `10000`. A version such as 1.5.17 stays as it is. */
const plain = (digits: string): string => {
  const thousands = /k$/i.test(digits);
  const number = digits.replace(/k$/i, "").replaceAll(",", "");
  return /^\d+(\.\d+)?$/.test(number) ? String(Number(number) * (thousands ? 1000 : 1)) : number;
};

/** Every number a text has, however it is written. */
export const figuresIn = (text: string): string[] => [
  ...(text.match(DIGITS) ?? []).map(plain),
  ...(text.match(WORDS) ?? []).map(spelled),
];

/** The numbers a sentence claims something with. */
export const figuresClaimed = (sentence: string): string[] => [
  ...(sentence.match(DIGITS) ?? []).map(plain),
  ...(sentence.match(COUNTED) ?? []).map(spelled),
];

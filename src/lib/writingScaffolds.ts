// Khung viết từng đoạn theo dạng đề. Bản nháp lưu theo thứ tự 4 đoạn, nên mọi khung đều giữ đúng 4 bước và id cũ.
// Tổng `minWords` của 4 bước phải đủ số từ tối thiểu của đề (150/250): viết đủ từng đoạn là đủ cả bài.
import type { WritingCategory, WritingScaffoldStep, WritingTaskType } from './types';

/** Tên chung của từng dạng đề (nút lọc). Thẻ đề vẫn hiện `categoryLabel` riêng của nó. */
export const CATEGORY_LABELS: Record<WritingCategory, string> = {
  line: 'Line Graph',
  bar: 'Bar Chart',
  pie: 'Pie Chart',
  table: 'Table & Mixed',
  process: 'Process Diagram',
  map: 'Map',
  opinion: 'Agree / Disagree',
  discussion: 'Discussion + Opinion',
  advantages: 'Advantages / Positive–Negative',
  problem_solution: 'Problems / Causes & Solutions',
  two_part: 'Two-Part Question',
};

const DATA: WritingScaffoldStep[] = [
  {
    id: 'intro',
    label: '1. Introduction',
    hint: 'Paraphrase the prompt in 1–2 sentences: state what the visual shows, where, and over what time period.',
    starters: ['The chart compares the percentage of...', 'The graph illustrates how ... changed between ... and ...', 'The table provides data regarding...'],
    minWords: 22,
  },
  {
    id: 'overview',
    label: '2. Overview (Essential)',
    hint: 'Highlight the 2 most noticeable big-picture features (overall trends or largest contrasts) without citing specific figures.',
    starters: ['Overall, it is clear that...', 'In general, the most noticeable trend is that...', 'Overall, while ..., ...'],
    minWords: 32,
  },
  {
    id: 'body1',
    label: '3. Body 1 (Key Group 1)',
    hint: 'Describe the first group of data in detail, backing up comparisons with accurate figures.',
    starters: ['Looking at the details, ...', 'In terms of ..., the figure stood at...', 'In [year], ... accounted for...'],
    minWords: 48,
  },
  {
    id: 'body2',
    label: '4. Body 2 (Key Group 2)',
    hint: 'Cover the remaining categories, highlighting contrasts, exceptions, or similar patterns.',
    starters: ['By contrast, ...', 'Turning to the remaining categories, ...', '... followed a similar pattern, ...'],
    minWords: 48,
  },
];

const PROCESS: WritingScaffoldStep[] = [
  {
    id: 'intro',
    label: '1. Introduction',
    hint: 'Say what the diagram shows being made or happening. Change the wording of the prompt: "the process of recycling bottles" → "how bottles are recycled".',
    starters: ['The diagram illustrates how ... is produced.', 'The diagram shows the stages in...', 'The diagram outlines the life cycle of...'],
    minWords: 18,
  },
  {
    id: 'overview',
    label: '2. Overview (Essential)',
    hint: 'Give the number of stages, how the process starts and ends, and whether it is a straight line or a cycle. Mention two main phases if you can see them.',
    starters: ['Overall, the process consists of ... stages, beginning with ... and ending with...', 'Overall, this is a continuous cycle in which...'],
    minWords: 32,
  },
  {
    id: 'body1',
    label: '3. Body 1 (First half of the stages)',
    hint: 'Describe the stages in order. Use the present simple passive for things people do (is collected, are washed) and link each step.',
    starters: ['To begin with, ...', 'After this, the ... is/are ...', 'Once ..., it is then...'],
    minWords: 50,
  },
  {
    id: 'body2',
    label: '4. Body 2 (Remaining stages)',
    hint: 'Finish the sequence without skipping a stage. Include any numbers, by-products or return arrows shown in the diagram.',
    starters: ['In the next phase, ...', '..., after which ...', 'Finally, ...'],
    minWords: 50,
  },
];

const MAP: WritingScaffoldStep[] = [
  {
    id: 'intro',
    label: '1. Introduction',
    hint: 'Name the place and the two points in time. Say whether the second map is the past, the present or a plan.',
    starters: ['The maps show how ... has changed since...', 'The two maps compare ... at present with the plans for its future development.'],
    minWords: 18,
  },
  {
    id: 'overview',
    label: '2. Overview (Essential)',
    hint: 'Sum up the character of the change (rural → residential, fishing → tourism) and say what stays the same.',
    starters: ['Overall, the area has been transformed from ... into...', 'Overall, the most significant change is...', 'However, ... has remained unchanged.'],
    minWords: 32,
  },
  {
    id: 'body1',
    label: '3. Body 1 (One side of the map)',
    hint: 'Choose one part of the map (for example, north of the road) and compare before and after. Locate everything: to the north of, next to, in the south-east corner.',
    starters: ['To the north of ..., there used to be...', 'In the western part of the area, ...', '... has been replaced by...'],
    minWords: 50,
  },
  {
    id: 'body2',
    label: '4. Body 2 (The other side)',
    hint: 'Do the same for the rest of the map. Match the tense to the map: has been built (past → now), will be built (plan).',
    starters: ['The most striking changes have taken place...', '... has been converted into...', 'In addition, a new ... has been/will be constructed...'],
    minWords: 50,
  },
];

const T2_CONCLUSION: WritingScaffoldStep = {
  id: 'conclusion',
  label: '4. Conclusion',
  hint: 'Restate your position and summarize your two main ideas in fresh words. Do not introduce new arguments.',
  starters: ['In conclusion, although..., I believe that...', 'In conclusion, ...'],
  minWords: 30,
};

const OPINION: WritingScaffoldStep[] = [
  {
    id: 'intro',
    label: '1. Introduction',
    hint: 'Sentence 1: paraphrase the topic. Sentence 2: say exactly how far you agree (completely, partly, not at all) and keep that position to the end.',
    starters: ['I completely agree that... because...', 'While I accept that..., I disagree with the idea that...', 'I partly agree with this view: ...'],
    minWords: 35,
  },
  {
    id: 'body1',
    label: '2. Body 1 (Your main reason — or the side you accept)',
    hint: 'Point → Explain why → Example → Link back to the question. If you partly agree, start with what is right about the statement.',
    starters: ['The main reason for my view is that...', 'There are strong arguments in favour of...', 'For example, ...'],
    minWords: 90,
  },
  {
    id: 'body2',
    label: '3. Body 2 (Your second reason — or where you disagree)',
    hint: 'Give a different reason, not the same idea again. If you partly agree, explain the limits of the statement and what you would do instead.',
    starters: ['However, ... would create more problems than it solves.', 'A further reason is that...', 'For this reason, I would prefer...'],
    minWords: 95,
  },
  T2_CONCLUSION,
];

const DISCUSSION: WritingScaffoldStep[] = [
  {
    id: 'intro',
    label: '1. Introduction',
    hint: 'Introduce both views in your own words, then give your opinion. "Discuss both views" without an opinion loses marks in Task Response.',
    starters: ['People disagree about whether...', 'Some feel that ..., while others argue that...', 'In my view, ...'],
    minWords: 35,
  },
  {
    id: 'body1',
    label: '2. Body 1 (The first view)',
    hint: 'Explain why people hold this view, with a reason and an example. Report it fairly, even if you do not agree.',
    starters: ['Those who support ... usually point to...', 'Supporters also claim that...', 'It is easy to see why some people believe...'],
    minWords: 90,
  },
  {
    id: 'body2',
    label: '3. Body 2 (The second view + where you stand)',
    hint: 'Explain the other view in equal depth and make clear which side you find stronger and why.',
    starters: ['On the other hand, there are good reasons for...', 'I find this argument more convincing because...', 'In my opinion, ...'],
    minWords: 95,
  },
  T2_CONCLUSION,
];

const ADVANTAGES: WritingScaffoldStep[] = [
  {
    id: 'intro',
    label: '1. Introduction',
    hint: 'Paraphrase the trend, then answer directly: which side is stronger, or is it mainly positive or negative?',
    starters: ['Although this trend has some drawbacks, I believe its advantages are greater.', 'I consider this a largely negative development because...'],
    minWords: 35,
  },
  {
    id: 'body1',
    label: '2. Body 1 (The weaker side)',
    hint: 'Start with the side you find less important. One or two points, each explained, so the essay stays balanced.',
    starters: ['The main disadvantages are...', 'It is true that...', 'Admittedly, ...'],
    minWords: 90,
  },
  {
    id: 'body2',
    label: '3. Body 2 (The stronger side)',
    hint: 'Develop the side you support in more depth and say WHY it matters more: it affects more people, lasts longer, or is harder to undo.',
    starters: ['Nevertheless, the benefits are considerable.', 'However, these benefits depend on...', 'This matters more because...'],
    minWords: 95,
  },
  T2_CONCLUSION,
];

const PROBLEM_SOLUTION: WritingScaffoldStep[] = [
  {
    id: 'intro',
    label: '1. Introduction',
    hint: 'Check the question word: causes or problems? Then preview your answer to both parts in one sentence.',
    starters: ['This is mainly the result of ..., and reducing it will require...', 'This trend creates difficulties for..., but it can be addressed if...'],
    minWords: 35,
  },
  {
    id: 'body1',
    label: '2. Body 1 (Causes or problems)',
    hint: 'Two causes (or problems), each with an explanation of how it leads to the result.',
    starters: ['There are two main reasons why...', 'The most serious effects are felt...', 'This leads to...'],
    minWords: 90,
  },
  {
    id: 'body2',
    label: '3. Body 2 (Solutions)',
    hint: 'Match each solution to a cause from Body 1, and say who should act (government, schools, companies, individuals) and what would change.',
    starters: ['Several measures could improve the situation.', 'Governments could ..., which would...', 'As for individuals, ...'],
    minWords: 95,
  },
  {
    ...T2_CONCLUSION,
    hint: 'Sum up the main causes or problems and the most important solution in fresh words. Do not add new ideas.',
    starters: ['In conclusion, ... is caused mainly by..., and can be tackled by...', 'In conclusion, ...'],
  },
];

const TWO_PART: WritingScaffoldStep[] = [
  {
    id: 'intro',
    label: '1. Introduction',
    hint: 'Paraphrase the topic, then answer BOTH questions briefly in one or two sentences.',
    starters: ['This change has come about mainly because of...', 'The main causes are ..., and I believe that...'],
    minWords: 35,
  },
  {
    id: 'body1',
    label: '2. Body 1 (Answer to question 1)',
    hint: 'Use this whole paragraph for the first question only: two reasons, each explained with an example.',
    starters: ['Two factors largely explain this shift.', 'First of all, ...', 'Furthermore, ...'],
    minWords: 90,
  },
  {
    id: 'body2',
    label: '3. Body 2 (Answer to question 2)',
    hint: 'Now answer the second question in the same depth. If it asks for your opinion, state it in the first sentence.',
    starters: ['In spite of these advantages, ...', 'The effects of this trend can be seen...', 'In my view, ...'],
    minWords: 95,
  },
  {
    ...T2_CONCLUSION,
    hint: 'Answer both questions once more in fresh words. Do not introduce new arguments.',
  },
];

export function scaffoldFor(task: WritingTaskType, category: WritingCategory): WritingScaffoldStep[] {
  if (task === 'task1') return category === 'process' ? PROCESS : category === 'map' ? MAP : DATA;
  if (category === 'discussion') return DISCUSSION;
  if (category === 'advantages') return ADVANTAGES;
  if (category === 'problem_solution') return PROBLEM_SOLUTION;
  if (category === 'two_part') return TWO_PART;
  return OPINION;
}

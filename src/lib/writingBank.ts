// Đề Writing tự soạn (không lấy từ sách), số liệu và địa danh đều là hư cấu.
// `mockSet`: một Task 1 và một Task 2 cùng số ghép thành một bài thi 60 phút.
import {
  columnChart,
  columnsAndTable,
  describeSeries,
  describeTable,
  flowDiagram,
  lineChart,
  pieCharts,
  tableChart,
  type SeriesData,
  type TableData,
} from './chartSvg';
import type { WritingPrompt } from './types';
import { scaffoldFor } from './writingScaffolds';

const T1_ASK = 'Summarise the information by selecting and reporting the main features, and make comparisons where relevant.';

type Draft = Omit<WritingPrompt, 'task' | 'minWords' | 'recommendedMinutes' | 'scaffold'>;

const task1 = (p: Draft): WritingPrompt => ({
  ...p,
  task: 'task1',
  prompt: `${p.prompt}\n\n${T1_ASK}`,
  minWords: 150,
  recommendedMinutes: 20,
  scaffold: scaffoldFor('task1', p.category),
});

const task2 = (p: Draft): WritingPrompt => ({
  ...p,
  task: 'task2',
  minWords: 250,
  recommendedMinutes: 40,
  scaffold: scaffoldFor('task2', p.category),
});

// ---- Số liệu Task 1 ----

const ELECTRICITY: SeriesData = {
  labels: ['1990', '2000', '2010', '2020', '2030'],
  unit: '%',
  series: [
    { name: 'Coal', values: [60, 50, 40, 20, 10] },
    { name: 'Natural gas', values: [15, 20, 30, 35, 25] },
    { name: 'Nuclear', values: [20, 20, 15, 15, 15] },
    { name: 'Renewables', values: [5, 10, 15, 30, 50] },
  ],
};

const COMMUTING: SeriesData = {
  labels: ['Car', 'Bus', 'Train & metro', 'Bicycle', 'On foot'],
  unit: '%',
  series: [
    { name: '2000', values: [48, 22, 15, 5, 10] },
    { name: '2020', values: [32, 18, 26, 14, 10] },
  ],
};

const LEISURE: SeriesData = {
  labels: ['16–24', '25–44', '45–64', '65 and over'],
  series: [
    { name: 'Watching television', values: [12, 14, 18, 26] },
    { name: 'Exercising', values: [6, 4, 3, 4] },
    { name: 'Socialising', values: [14, 8, 7, 10] },
  ],
};

const WASTE: SeriesData = {
  labels: ['Alderby', 'Brenwick', 'Carrowmoor', 'Dunhaven'],
  series: [
    { name: '2010', values: [520, 460, 380, 300] },
    { name: '2022', values: [410, 450, 440, 310] },
  ],
};
const WASTE_TREATMENT: TableData = {
  head: ['Town', 'Recycled', 'Burned for energy', 'Landfill'],
  widths: [1.15, 1, 1.45, 0.95],
  rows: [
    ['Alderby', '55%', '30%', '15%'],
    ['Brenwick', '40%', '25%', '35%'],
    ['Carrowmoor', '25%', '20%', '55%'],
    ['Dunhaven', '35%', '45%', '20%'],
  ],
};

const STUDENT_COSTS: TableData = {
  head: ['City', 'Rent ($)', 'Food ($)', 'Transport ($)', 'Entertainment ($)', 'Total ($)'],
  rows: [
    ['Norwell', 820, 260, 110, 150, 1340],
    ['Eastmere', 640, 240, 90, 140, 1110],
    ['Carding', 520, 230, 60, 130, 940],
    ['Holt Bay', 480, 250, 75, 95, 900],
    ['Ravenby', 390, 220, 40, 100, 750],
  ],
};

const VISITORS: SeriesData = {
  labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  series: [
    { name: 'Beach', values: [2, 2, 5, 12, 25, 42, 58, 60, 35, 14, 4, 2] },
    { name: 'City museum', values: [28, 26, 24, 22, 20, 18, 16, 15, 20, 24, 27, 30] },
    { name: 'Botanical garden', values: [4, 5, 12, 22, 30, 28, 25, 24, 18, 14, 6, 4] },
  ],
};

const INTERNET: SeriesData = {
  labels: ['Email', 'Shopping', 'Banking', 'Watching videos', 'Studying'],
  unit: '%',
  series: [
    { name: '2005', values: [62, 20, 15, 10, 5] },
    { name: '2015', values: [85, 58, 50, 55, 14] },
    { name: '2025', values: [88, 82, 78, 90, 35] },
  ],
};

// ---- Bản đồ Sandleby (vẽ tay) ----

const tree = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="7" fill="#b9d8b4" stroke="#2f7d4a"/>`;
const house = (x: number, y: number) =>
  `<path d="M${x} ${y} h16 v12 h-16 Z M${x - 2} ${y} L${x + 8} ${y - 8} L${x + 18} ${y} Z" fill="#e8dfd3" stroke="#8c7a70"/>`;
const boat = (x: number, y: number) => `<path d="M${x} ${y} h18 l-4 6 h-10 Z" fill="#fff" stroke="#5c4b43"/>`;
const label = (x: number, y: number, s: string, fill = '#3b2e28') =>
  `<text x="${x}" y="${y}" font-size="10" text-anchor="middle" font-weight="600" fill="${fill}">${s}</text>`;
const box = (x: number, y: number, w: number, h: number, s: string, kind: 'old' | 'new' = 'old') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${kind === 'new' ? '#fde6df' : '#efe4d6'}" stroke="${kind === 'new' ? '#e56a45' : '#8c7a70'}"/>${label(x + w / 2, y + h / 2 + 4, s)}`;

/** Phần giống nhau ở hai bản đồ: khung, biển, bãi cát, đường chính, rừng, dãy nhà nhỏ. */
const sandlebyBase = (x: number, year: string) => `<rect x="${x}" y="58" width="310" height="262" fill="#f4f7ee" stroke="#d8c5b4" rx="6"/>
<text x="${x + 155}" y="50" text-anchor="middle" font-size="12" font-weight="700" fill="#3b2e28">${year}</text>
<rect x="${x + 1}" y="272" width="308" height="47" fill="#cfe5ee"/>${label(x + 70, 304, 'Sea', '#245266')}
<rect x="${x + 1}" y="252" width="205" height="20" fill="#f3e2b8"/>${label(x + 45, 266, 'Beach')}
<line x1="${x + 1}" y1="152" x2="${x + 309}" y2="152" stroke="#8c7a70" stroke-width="9"/>${label(x + 262, 172, 'Main road', '#5c4b43')}
${[195, 215, 235, 255, 275, 205, 225, 245, 265].map((dx, i) => tree(x + dx, i < 5 ? 86 : 104)).join('')}${label(x + 238, 128, 'Woodland', '#2f7d4a')}
${[16, 42, 68].map(dx => house(x + dx, 184)).join('')}${label(x + 50, 212, 'Cottages')}`;

const SANDLEBY_SVG = `<svg viewBox="0 0 680 335" xmlns="http://www.w3.org/2000/svg" font-family="system-ui, sans-serif" role="img" aria-label="Sandleby in 1985 and today">
<rect width="680" height="335" fill="#faf5ee" rx="8"/>
<text x="340" y="24" text-anchor="middle" font-size="13" font-weight="700" fill="#3b2e28">The Seaside Village of Sandleby</text>
<text x="340" y="50" text-anchor="middle" font-size="11" font-weight="700" fill="#5c4b43">N ↑</text>
${sandlebyBase(20, '1985')}
${box(34, 74, 150, 58, 'Farmland')}
<path d="M145 157 L145 252" stroke="#8c7a70" stroke-width="3" stroke-dasharray="5 4"/>${label(166, 226, 'Track')}
${box(228, 194, 84, 34, 'Fish market')}
<path d="M250 252 L250 296 L292 296" fill="none" stroke="#5c4b43" stroke-width="4"/>${boat(262, 280)}${label(290, 266, 'Fishing')}${label(290, 314, 'harbour')}
${sandlebyBase(350, 'Today')}
${box(364, 74, 88, 58, 'Holiday flats', 'new')}
${box(458, 74, 62, 58, 'Car park', 'new')}
<line x1="475" y1="157" x2="475" y2="248" stroke="#e56a45" stroke-width="5"/>${label(504, 240, 'Footpath')}
${box(488, 184, 52, 36, 'Hotel', 'new')}
${box(556, 184, 88, 36, 'Restaurants', 'new')}
<line x1="351" y1="250" x2="556" y2="250" stroke="#e56a45" stroke-width="5"/>${label(415, 244, 'Promenade')}
<path d="M572 252 L572 302 L648 302 M612 252 L612 302" fill="none" stroke="#5c4b43" stroke-width="4"/>${boat(582, 262)}${boat(582, 278)}${boat(622, 262)}${boat(622, 278)}${label(610, 316, 'Marina')}
</svg>`;

// ---- Sơ đồ quy trình ----

const OLIVE_STEPS = [
  ['Picking', 'by hand or shaken', 'from trees (Oct–Dec)'],
  ['Cleaning', 'leaves & stems out,', 'washed in cold water'],
  ['Crushing', 'whole olives with', 'stones → thick paste'],
  ['Mixing', 'paste stirred slowly', '30–40 min at 27°C'],
  ['Spinning', 'centrifuge separates', 'oil, water & solids'],
  ['Filtering', 'last small pieces', 'removed from oil'],
  ['Storage', 'in steel tanks'],
  ['Bottling', 'in dark glass', '(keeps out light)'],
];

const TURTLE_STEPS = [
  ['Nest on sandy beach', 'female lays about', '100 eggs in the sand'],
  ['Eggs hatch', 'after about 60 days,', 'usually at night'],
  ['Hatchlings crawl', 'straight down the', 'beach to the sea'],
  ['Open ocean (5–10 years)', 'young turtles drift and eat', 'small sea creatures'],
  ['Coastal waters (10–20 years)', 'turtles grow, eating', 'seagrass & shellfish'],
  ['Adults return to breed', 'females go back to the beach', 'where they were born'],
];

export const ORIGINAL_PROMPTS: WritingPrompt[] = [
  // ---- TASK 1 ----
  task1({
    id: 'w-pie-01',
    mockSet: 4,
    category: 'pie',
    categoryLabel: 'Pie Charts',
    title: 'How Commuters Travelled to Work (2000 and 2020)',
    prompt: 'The pie charts below show the main ways in which commuters in one city travelled to work in 2000 and 2020.',
    chartSvg: pieCharts({ title: 'Main Way of Travelling to Work in One City (% of commuters)', ...COMMUTING }),
    chartSummary: `Share of commuters by main way of travelling to work. ${describeSeries(COMMUTING)}`,
    sampleBand7:
      'The pie charts compare the ways in which commuters in one city travelled to work in 2000 and 2020.\n\nOverall, the car remained the most popular choice in both years, but its lead narrowed considerably as more people switched to rail and cycling. The proportion of people walking to work, meanwhile, did not change.\n\nIn 2000, almost half of all commuters (48%) drove to work, which was more than double the figure for buses, the second most common option at 22%. Trains and the metro accounted for 15% of journeys, while walking and cycling were the least popular, at 10% and 5% respectively.\n\nBy 2020, the share of car users had fallen by a third to 32%. Rail travel gained the most ground, rising by 11 percentage points to 26% and overtaking the bus, whose share slipped to 18%. Cycling also became far more common: its figure almost tripled, reaching 14% and moving ahead of walking, which stayed at 10%. As a result, rail and bicycle journeys together made up 40% of the total in 2020, compared with only 20% two decades earlier.',
    keyVocab: [
      { word: 'account for', pos: 'phr.v', vi: 'make up a particular part of a total', context: 'Trains and the metro accounted for 15% of journeys.' },
      { word: 'percentage point', pos: 'n.phr', vi: 'the unit for the difference between two percentages', context: 'Rail travel rose by 11 percentage points to 26%.' },
      { word: 'overtake', pos: 'v', vi: 'become greater than something that used to be ahead', context: 'By 2020, rail travel had overtaken the bus.' },
      { word: 'narrow considerably', pos: 'v.phr', vi: 'become much smaller (of a gap or lead)', context: 'The lead of the car narrowed considerably.' },
    ],
  }),
  task1({
    id: 'w-map-01',
    mockSet: 7,
    category: 'map',
    categoryLabel: 'Map (Past → Present)',
    title: 'The Seaside Village of Sandleby: 1985 and Today',
    prompt: 'The maps below show the seaside village of Sandleby in 1985 and today.',
    chartSvg: SANDLEBY_SVG,
    chartSummary:
      '1985: main road running east–west through the village. North of the road: farmland (west), woodland (east). South of the road: a row of cottages (west), a track running from the road to the beach (centre), a fish market (east). Beach along the coast in the west and centre; small fishing harbour with one jetty in the south-east. Today: main road, woodland, cottages and beach unchanged. Farmland replaced by holiday flats and a car park. Track replaced by a footpath. New promenade along the whole length of the beach. New hotel south of the road, just east of the footpath. Fish market replaced by restaurants. Fishing harbour enlarged into a marina with more jetties and boats.',
    sampleBand7:
      'The maps show how the seaside village of Sandleby has changed since 1985.\n\nOverall, the village has developed from a quiet fishing community into a tourist destination, with new accommodation and leisure facilities replacing farmland and fishing-related buildings. However, the main road, the cottages and the woodland have been left untouched.\n\nIn 1985, the area north of the main road was entirely rural, with farmland in the west and woodland in the east. The farmland has since disappeared: a block of holiday flats now stands there, with a car park beside it. The woodland, by contrast, looks exactly the same.\n\nThe most striking changes have taken place between the road and the sea. The fish market in the east has been converted into restaurants, and the small fishing harbour next to it has been enlarged to form a marina. A hotel has been built on previously empty land in the centre of the village. In addition, the old track which used to lead to the beach has been turned into a footpath, and this now joins a new promenade running along the full length of the beach.',
    keyVocab: [
      { word: 'be converted into', pos: 'v.phr', vi: 'be changed so that it can be used for a different purpose', context: 'The fish market has been converted into restaurants.' },
      { word: 'leave untouched', pos: 'v.phr', vi: 'not change something at all', context: 'The cottages and the woodland have been left untouched.' },
      { word: 'enlarge', pos: 'v', vi: 'make something bigger', context: 'The fishing harbour has been enlarged to form a marina.' },
      { word: 'promenade', pos: 'n', vi: 'a wide path for walking beside the sea', context: 'A new promenade runs along the full length of the beach.' },
    ],
  }),
  task1({
    id: 'w-line-01',
    mockSet: 3,
    category: 'line',
    categoryLabel: 'Line Graph (with projections)',
    title: 'Electricity Production by Source (1990–2030)',
    prompt: 'The graph below shows the share of electricity produced from four sources in one country between 1990 and 2020, with projections for 2030.',
    chartSvg: lineChart({ title: 'Share of Electricity Produced from Four Sources in One Country', ...ELECTRICITY, yMax: 60, yStep: 10, yTitle: '% of electricity', projectedFrom: 4 }),
    chartSummary: `Share of electricity by source (2030 figures are projections). ${describeSeries(ELECTRICITY)}`,
    sampleBand7:
      'The line graph illustrates how the proportion of electricity generated from coal, natural gas, nuclear power and renewables changed in one country from 1990 to 2020, and what is expected by 2030.\n\nOverall, coal has lost its dominant position, while renewable energy has grown steadily and is forecast to become the main source. Nuclear power, by contrast, has changed very little.\n\nIn 1990, coal supplied 60% of the country’s electricity, four times as much as natural gas (15%) and three times the share of nuclear power (20%). Its contribution then fell by ten percentage points in each of the next two decades before halving to 20% in 2020. A further drop to just 10% is predicted for 2030.\n\nRenewables followed the opposite pattern. From a mere 5% in 1990, their share climbed to 15% in 2010 and then doubled to 30% over the following decade. By 2030, they are projected to account for half of all electricity. Natural gas rose from 15% to a peak of 35% in 2020, when it was the largest source, but is expected to decline to 25%. Meanwhile, the figure for nuclear power slipped from 20% to 15% in 2010 and is likely to remain at that level.',
    keyVocab: [
      { word: 'be projected to', pos: 'v.phr', vi: 'be expected to do something, based on current figures', context: 'Renewables are projected to account for half of all electricity.' },
      { word: 'dominant position', pos: 'n.phr', vi: 'the place of the largest or most powerful one', context: 'Coal has lost its dominant position.' },
      { word: 'halve', pos: 'v', vi: 'fall to half of the previous amount', context: 'The share of coal halved to 20% in 2020.' },
      { word: 'a mere', pos: 'adj.phr', vi: 'only; used to show that a number is surprisingly small', context: 'From a mere 5% in 1990, their share climbed to 15%.' },
    ],
  }),
  task1({
    id: 'w-process-02',
    mockSet: 6,
    category: 'process',
    categoryLabel: 'Process Diagram',
    title: 'How Olive Oil Is Produced',
    prompt: 'The diagram below shows how olive oil is produced.',
    chartSvg: flowDiagram({
      title: 'The Production of Olive Oil',
      steps: OLIVE_STEPS,
      perRow: 4,
      // Bước 5 nằm đầu hàng dưới bên phải: nhánh phụ đi xuống
      extra:
        '<path d="M586 264 L586 280 M581 275 L586 280 L591 275" fill="none" stroke="#8c7a70" stroke-width="1.5"/><text x="586" y="296" font-size="11" text-anchor="middle" fill="#5c4b43">Solids used as fuel or animal feed</text>',
    }),
    chartSummary:
      '8 stages: (1) Olives picked by hand or shaken from the trees, October–December -> (2) Cleaning: leaves and stems removed, olives washed in cold water -> (3) Whole olives, including stones, crushed into a thick paste -> (4) Paste stirred slowly for 30–40 minutes at 27°C -> (5) Paste spun in a centrifuge, which separates oil, water and solids (by-product: solids used as fuel or animal feed) -> (6) Oil filtered -> (7) Oil stored in steel tanks -> (8) Oil bottled in dark glass, which keeps out light.',
    sampleBand7:
      'The diagram illustrates how olive oil is produced, from the picking of the fruit to the bottling of the finished product.\n\nOverall, the process consists of eight stages, which fall into two phases: the olives are first cleaned and turned into a paste, and the oil is then extracted, filtered and packaged. Little is wasted, as the solid residue is also put to use.\n\nTo begin with, the olives are picked by hand or shaken from the trees between October and December. Any leaves and stems are removed, after which the fruit is washed in cold water. The clean olives, including their stones, are then crushed into a thick paste. This paste is stirred slowly for 30 to 40 minutes at a temperature of 27°C.\n\nIn the next phase, the paste is spun in a centrifuge, which separates the oil from the water and solid matter. While the solids are taken away to be used as fuel or animal feed, the oil is filtered so that the last small pieces are removed. It is then kept in steel tanks until it is finally bottled in dark glass, which protects it from light.',
    keyVocab: [
      { word: 'consist of', pos: 'phr.v', vi: 'be made up of particular parts or stages', context: 'The process consists of eight stages.' },
      { word: 'extract', pos: 'v', vi: 'remove a substance from something', context: 'The oil is extracted from the paste.' },
      { word: 'residue', pos: 'n', vi: 'what is left after the main part has been taken away', context: 'The solid residue is used as fuel or animal feed.' },
      { word: 'after which', pos: 'phr', vi: 'and then; links two steps in one sentence', context: 'Stems are removed, after which the fruit is washed.' },
    ],
  }),
  task1({
    id: 'w-bar-01',
    mockSet: 5,
    category: 'bar',
    categoryLabel: 'Bar Chart (one year)',
    title: 'Weekly Hours Spent on Leisure by Age Group',
    prompt: 'The chart below shows the average number of hours per week that people in four age groups in one country spent on three leisure activities in 2023.',
    chartSvg: columnChart({ title: 'Average Hours per Week Spent on Three Leisure Activities, by Age Group (2023)', ...LEISURE, yMax: 30, yStep: 5, yTitle: 'Hours per week' }),
    chartSummary: `Average hours per week in 2023, by age group. ${describeSeries(LEISURE)}`,
    sampleBand7:
      'The bar chart shows how many hours per week people in four age groups spent on watching television, exercising and socialising in one country in 2023.\n\nOverall, watching television was the most popular activity for everyone except the youngest group, and the time devoted to it rose steadily with age. Exercise took up the least time in every age group.\n\nTelevision viewing ranged from 12 hours a week among 16–24-year-olds to 26 hours among people aged 65 and over, who therefore watched more than twice as much. The figures for the two middle groups were 14 and 18 hours respectively.\n\nSocialising followed a different pattern. Those aged 16–24 spent 14 hours a week with other people, two hours more than they spent in front of the television. This figure dropped sharply to 8 hours for 25–44-year-olds and reached a low of 7 hours in the 45–64 group, before recovering to 10 hours among the oldest people. Exercise, by contrast, never exceeded 6 hours. The youngest group was the most active, whereas those aged 45–64 managed only 3 hours, half as much.',
    keyVocab: [
      { word: 'devote time to', pos: 'v.phr', vi: 'spend time on a particular activity', context: 'The time devoted to television rose steadily with age.' },
      { word: 'range from … to …', pos: 'v.phr', vi: 'vary between a lowest and a highest figure', context: 'Television viewing ranged from 12 to 26 hours a week.' },
      { word: 'reach a low of', pos: 'v.phr', vi: 'fall to the smallest figure', context: 'Socialising reached a low of 7 hours in the 45–64 group.' },
      { word: 'exceed', pos: 'v', vi: 'be more than a particular number', context: 'Exercise never exceeded 6 hours a week.' },
    ],
  }),
  task1({
    id: 'w-mixed-01',
    mockSet: 9,
    category: 'table',
    categoryLabel: 'Bar Chart & Table (Mixed)',
    title: 'Household Waste in Four Towns',
    prompt:
      'The chart below shows the amount of household waste produced per person in four towns in 2010 and 2022. The table shows how the waste was dealt with in 2022.',
    chartSvg: columnsAndTable({
      title: 'Household Waste in Four Towns',
      chart: { ...WASTE, heading: 'Waste per person (kg per year)', yMax: 600, yStep: 100, yTitle: 'kg' },
      table: { ...WASTE_TREATMENT, heading: 'How waste was dealt with, 2022' },
    }),
    chartSummary: `Household waste per person (kg per year). ${describeSeries(WASTE)}\nTreatment of waste in 2022. ${describeTable(WASTE_TREATMENT)}`,
    sampleBand7:
      'The bar chart compares the amount of household waste produced per person in four towns in 2010 and 2022, while the table shows how this waste was dealt with in the latter year.\n\nOverall, the gap between the towns narrowed over the period, mainly because Alderby cut its waste significantly. Alderby also recycled the largest proportion of its rubbish, whereas Carrowmoor depended most heavily on landfill.\n\nIn 2010, residents of Alderby threw away 520 kg each, the highest figure of the four. By 2022, this had fallen by 110 kg to 410 kg. Brenwick saw only a marginal decrease, from 460 kg to 450 kg, which left it as the largest producer. Carrowmoor moved in the opposite direction, with its figure climbing from 380 kg to 440 kg, while Dunhaven remained the least wasteful town at roughly 300 kg in both years.\n\nTurning to treatment, more than half of Alderby’s waste (55%) was recycled and just 15% was buried. The reverse was true of Carrowmoor, where 55% went to landfill and only a quarter was recycled. Brenwick recycled 40% of its waste, and Dunhaven was the only town to burn the largest share of its rubbish for energy, at 45%.',
    keyVocab: [
      { word: 'the latter', pos: 'pron', vi: 'the second of two things just mentioned', context: 'The table shows how waste was dealt with in the latter year.' },
      { word: 'marginal decrease', pos: 'n.phr', vi: 'a very small fall', context: 'Brenwick saw only a marginal decrease, from 460 kg to 450 kg.' },
      { word: 'the reverse was true of', pos: 'phr', vi: 'the situation was the opposite for', context: 'The reverse was true of Carrowmoor, where 55% went to landfill.' },
      { word: 'landfill', pos: 'n', vi: 'the burying of waste in the ground, or the place where it is buried', context: 'More than half of the waste went to landfill.' },
    ],
  }),
  task1({
    id: 'w-line-02',
    mockSet: 10,
    category: 'line',
    categoryLabel: 'Line Graph (one year)',
    title: 'Monthly Visitors to Three Attractions',
    prompt: 'The graph below shows the number of visitors to three attractions in one coastal city in each month of 2024.',
    chartSvg: lineChart({ title: 'Visitors to Three Attractions in One Coastal City, 2024', ...VISITORS, yMax: 60, yStep: 10, yTitle: 'Visitors (thousands)' }),
    chartSummary: `Visitors per month in 2024, in thousands. ${describeSeries(VISITORS)}`,
    sampleBand7:
      'The line graph shows how many people visited a beach, a city museum and a botanical garden in one coastal city in each month of 2024.\n\nOverall, visitor numbers depended strongly on the season. The beach had the highest figures in summer but hardly any visitors in winter, while the museum showed the opposite pattern. The botanical garden was busiest in late spring.\n\nThe beach attracted only about 2,000 people in January and February. Numbers then rose rapidly from March onwards and reached a peak of 60,000 in August, the highest figure for any attraction. They fell just as quickly afterwards, dropping to 35,000 in September and back to around 2,000 in December.\n\nBy contrast, the museum was the most popular of the three in the winter months. Its monthly figure declined gradually from 28,000 in January to a low of 15,000 in August, before recovering steadily to 30,000 at the end of the year. As for the botanical garden, it received roughly 4,000 visitors in January, and this rose to a high of 30,000 in May, when it was the busiest of the three sites. Numbers then decreased slowly to 24,000 in August and returned to 4,000 by December.',
    keyVocab: [
      { word: 'reach a peak of', pos: 'v.phr', vi: 'rise to the highest figure', context: 'Numbers reached a peak of 60,000 in August.' },
      { word: 'the opposite pattern', pos: 'n.phr', vi: 'a change that goes the other way', context: 'The museum showed the opposite pattern.' },
      { word: 'decline gradually', pos: 'v.phr', vi: 'fall slowly over a period', context: 'The figure declined gradually from 28,000 to 15,000.' },
      { word: 'as for', pos: 'prep.phr', vi: 'used to move on to the next item', context: 'As for the botanical garden, it received 4,000 visitors.' },
    ],
  }),
  task1({
    id: 'w-table-02',
    mockSet: 8,
    category: 'table',
    categoryLabel: 'Table',
    title: 'Monthly Living Costs for Students in Five Cities',
    prompt: 'The table below shows the average monthly living costs of students in five university cities in one country.',
    chartSvg: tableChart({ title: 'Average Monthly Living Costs of Students in Five Cities', ...STUDENT_COSTS }),
    chartSummary: `Average monthly living costs of students. ${describeTable(STUDENT_COSTS)}`,
    sampleBand7:
      'The table compares the average monthly living costs of students in five university cities in one country, broken down into rent, food, transport and entertainment.\n\nOverall, Norwell is by far the most expensive place to study, whereas Ravenby is the cheapest. In every city, rent is the largest expense and accounts for more than half of the total budget.\n\nStudents in Norwell spend $1,340 a month, including $820 on accommodation alone. Eastmere is the second most expensive city, with a total of $1,110, although rent there is considerably lower at $640. At the other end of the scale, living in Ravenby costs just $750 a month. Its average rent, at $390, is less than half the Norwell figure, and students there also pay the least for transport ($40).\n\nCarding and Holt Bay fall between these extremes, with similar totals of $940 and $900 respectively. Interestingly, spending on food varies little, ranging only from $220 in Ravenby to $260 in Norwell. The figures for entertainment differ slightly more: students in Norwell spend $150, while those in Holt Bay spend the least, at $95.',
    keyVocab: [
      { word: 'break down into', pos: 'phr.v', vi: 'divide a total into smaller parts', context: 'The costs are broken down into rent, food, transport and entertainment.' },
      { word: 'by far', pos: 'adv.phr', vi: 'by a large amount (with superlatives)', context: 'Norwell is by far the most expensive place to study.' },
      { word: 'at the other end of the scale', pos: 'phr', vi: 'used to introduce the opposite extreme', context: 'At the other end of the scale, Ravenby costs just $750 a month.' },
      { word: 'vary little', pos: 'v.phr', vi: 'be almost the same in every case', context: 'Spending on food varies little between the cities.' },
    ],
  }),
  task1({
    id: 'w-process-03',
    mockSet: 11,
    category: 'process',
    categoryLabel: 'Life Cycle (Natural Process)',
    title: 'The Life Cycle of the Sea Turtle',
    prompt: 'The diagram below shows the life cycle of the sea turtle.',
    chartSvg: flowDiagram({
      title: 'The Life Cycle of the Sea Turtle',
      steps: TURTLE_STEPS,
      perRow: 3,
      loop: true,
      extra: '<text x="340" y="292" font-size="11" text-anchor="middle" fill="#5c4b43">Females return to the beach to lay eggs every 2–4 years</text>',
    }),
    chartSummary:
      'A 6-stage natural cycle: (1) Female digs a nest on a sandy beach and lays about 100 eggs in the sand -> (2) Eggs hatch after about 60 days, usually at night -> (3) Hatchlings crawl straight down the beach to the sea -> (4) Young turtles drift in the open ocean for 5–10 years, eating small sea creatures -> (5) They live in coastal waters for 10–20 years, eating seagrass and shellfish, and grow -> (6) Adults return to breed; females go back to the beach where they were born and lay eggs (every 2–4 years) -> back to stage 1.',
    sampleBand7:
      'The diagram shows the life cycle of the sea turtle, from the laying of eggs to the return of adult females to the beach.\n\nOverall, this is a continuous natural cycle made up of six stages. Although it begins on land, the animal spends nearly its entire life in the sea, and it takes at least 15 years before a turtle is ready to breed.\n\nThe cycle begins when a female digs a nest on a sandy beach and lays around 100 eggs. These are left in the sand for approximately 60 days until they hatch, which usually happens at night. The tiny hatchlings then crawl straight down the beach to the sea.\n\nOnce in the water, the young turtles drift in the open ocean for between five and ten years, feeding on small sea creatures. They subsequently move to coastal waters, where they live on seagrass and shellfish and continue to grow for a further 10 to 20 years. When they are fully mature, the adults return to breed. Finally, the females come ashore on the beach where they themselves were born in order to lay their eggs, and the cycle starts again. This last journey is repeated every two to four years.',
    keyVocab: [
      { word: 'hatch', pos: 'v', vi: 'come out of an egg', context: 'The eggs hatch after approximately 60 days.' },
      { word: 'feed on', pos: 'phr.v', vi: 'eat a particular type of food (of animals)', context: 'Young turtles feed on small sea creatures.' },
      { word: 'mature', pos: 'adj', vi: 'fully grown', context: 'When they are fully mature, the adults return to breed.' },
      { word: 'continuous cycle', pos: 'n.phr', vi: 'a series of stages that ends where it began and repeats', context: 'This is a continuous cycle made up of six stages.' },
    ],
  }),
  task1({
    id: 'w-bar-02',
    mockSet: 12,
    category: 'bar',
    categoryLabel: 'Bar Chart (over time)',
    title: 'What Adults Used the Internet For (2005–2025)',
    prompt: 'The chart below shows the percentage of adults in one country who used the internet for five different purposes in 2005, 2015 and 2025.',
    chartSvg: columnChart({ title: 'Adults Using the Internet for Five Purposes in One Country (%)', ...INTERNET, yMax: 100, yStep: 20, yTitle: '% of adults' }),
    chartSummary: `Percentage of adults using the internet for each purpose. ${describeSeries(INTERNET)}`,
    sampleBand7:
      'The bar chart shows the percentage of adults in one country who used the internet for five different purposes in 2005, 2015 and 2025.\n\nOverall, all five activities became more common over the twenty-year period. Email was the leading use in the first two years, but by 2025 it had been narrowly overtaken by watching videos. Studying online was the least common activity throughout.\n\nIn 2005, email was the only purpose for which a majority of adults (62%) went online. The figure rose to 85% in 2015 but then levelled off, reaching 88% in 2025. By comparison, the other activities started from a very low base. Only 10% of adults watched videos online in 2005, yet this jumped to 55% a decade later and to 90% in 2025, which was the most dramatic increase on the chart.\n\nShopping and banking followed similar paths. The former grew from 20% to 82% over the period, while the latter climbed from 15% to 78%, with both reaching at least half of all adults by 2015. Online study increased more slowly, from 5% to 14%, before more than doubling to 35% in the final year.',
    keyVocab: [
      { word: 'level off', pos: 'phr.v', vi: 'stop rising or falling and stay about the same', context: 'The figure for email levelled off after 2015.' },
      { word: 'from a low base', pos: 'phr', vi: 'starting with a small number', context: 'The other activities started from a very low base.' },
      { word: 'the former … the latter', pos: 'pron', vi: 'the first and the second of two things just mentioned', context: 'The former grew to 82%, while the latter climbed to 78%.' },
      { word: 'throughout', pos: 'adv', vi: 'during the whole period', context: 'Studying online was the least common activity throughout.' },
    ],
  }),

  // ---- TASK 2 ----
  task2({
    id: 'w-opinion-01',
    mockSet: 4,
    category: 'opinion',
    categoryLabel: 'Opinion (Agree / Disagree)',
    title: 'Free Public Transport for Everyone',
    prompt: 'Some people think that buses and trains in cities should be free of charge for everyone.\n\nTo what extent do you agree or disagree with this opinion?',
    sampleBand7:
      'Whether city residents should have to pay for buses and trains is an increasingly common question as governments look for ways to cut traffic and pollution. I partly agree with making public transport free: it would bring real benefits, but only if services are improved at the same time, and I believe certain passengers should come first.\n\nThere are strong arguments in favour of removing fares. The most obvious is fairness, since low-paid workers often live far from the city centre and spend a large share of their income on travelling to work. Free transport would give them more money for essentials and make it easier to accept jobs in other districts. It could also persuade some drivers to leave their cars at home, which would ease congestion and improve air quality. A family of four, for example, may currently find it cheaper to drive into town than to buy four return tickets.\n\nHowever, abolishing fares for everyone would be expensive and might not achieve its main aim. Ticket sales help to pay for drivers, maintenance and new vehicles, so losing this income could lead to older, less frequent and more crowded services. Many motorists complain about slow or unreliable buses rather than the price, and they are unlikely to change their habits unless quality improves. For this reason, I would prefer governments to offer free travel to students, older people and those on low incomes, while spending the remaining revenue on faster and more regular routes.\n\nIn conclusion, although free public transport would help poorer residents and might reduce car use, offering it to every passenger risks damaging the service itself. A targeted approach, combined with investment in quality, would be a wiser use of public money.',
    keyVocab: [
      { word: 'ease congestion', pos: 'v.phr', vi: 'make traffic less heavy', context: 'Fewer cars would ease congestion in the city centre.' },
      { word: 'abolish fares', pos: 'v.phr', vi: 'officially end the charge for travelling', context: 'Abolishing fares for everyone would be expensive.' },
      { word: 'a targeted approach', pos: 'n.phr', vi: 'a plan aimed at particular people rather than everyone', context: 'A targeted approach would be a wiser use of public money.' },
      { word: 'on low incomes', pos: 'prep.phr', vi: 'earning little money', context: 'Free travel could be offered to people on low incomes.' },
    ],
  }),
  task2({
    id: 'w-discuss-02',
    mockSet: 3,
    category: 'discussion',
    categoryLabel: 'Discussion + Opinion',
    title: 'Should Museums Be Free or Charge for Entry?',
    prompt:
      'Some people believe that museums and art galleries should be free for everyone. Others think that visitors should pay to enter.\n\nDiscuss both views and give your own opinion.',
    sampleBand7:
      'Museums preserve a nation’s history and art, but people disagree about who should pay for them. Some feel that entry ought to be free, while others argue that visitors should buy a ticket. In my view, the permanent collections of public museums should be free, although charging for special exhibitions is reasonable.\n\nThose who support entrance fees usually point to the cost of running a museum. Old buildings have to be heated and repaired, valuable objects must be protected, and trained staff need to be paid. If visitors do not contribute, the whole burden falls on taxpayers, including many who never set foot in a gallery. Supporters also claim that people value an experience more when they have paid for it, and that ticket income allows museums to buy new pieces and modernise their displays.\n\nOn the other hand, there are good reasons for opening the doors to everybody. Museums are places of learning, and a charge discourages exactly those who would gain the most, such as large families, students and people on low incomes. When entry is free, people can drop in for half an hour and return as often as they like, so a visit becomes a normal part of life rather than a rare treat. Museums can still earn money from their shops, cafés and donations, and extra visitors bring business to nearby hotels and restaurants.\n\nIn conclusion, although museums clearly need funding, I believe that basic admission should be free because culture and knowledge belong to everyone. Charging for temporary exhibitions and earning income from other services would allow them to cover part of their costs without shutting anybody out.',
    keyVocab: [
      { word: 'the burden falls on', pos: 'phr', vi: 'a particular group has to pay or do the work', context: 'If visitors do not pay, the burden falls on taxpayers.' },
      { word: 'set foot in', pos: 'v.phr', vi: 'enter or visit a place', context: 'Many taxpayers never set foot in a gallery.' },
      { word: 'permanent collection', pos: 'n.phr', vi: 'the objects a museum always owns and shows', context: 'The permanent collection should be free to visit.' },
      { word: 'admission', pos: 'n', vi: 'the right to enter a place, or the price of entering', context: 'Basic admission should be free for everyone.' },
    ],
  }),
  task2({
    id: 'w-prob-02',
    mockSet: 7,
    category: 'problem_solution',
    categoryLabel: 'Problems & Solutions',
    title: 'Young People Leaving the Countryside',
    prompt: 'In many countries, young people are leaving the countryside to live and work in cities.\n\nWhat problems does this cause, and what can be done to solve them?',
    sampleBand7:
      'In many parts of the world, villages are losing their younger residents as school leavers move to cities in search of work and excitement. This trend creates difficulties both for the communities left behind and for the cities themselves, but it can be slowed if governments bring jobs and services to rural areas.\n\nThe most serious effects are felt in the countryside. When the young leave, the population that remains is mostly elderly, and there are fewer people to farm the land or care for older relatives. Shops, schools and bus services then close because they have too few users, which encourages even more families to go. At the same time, cities struggle to absorb the newcomers. Rents rise, roads and hospitals become overcrowded, and many young migrants end up in poorly paid jobs and cramped accommodation, far from the support of their families.\n\nSeveral measures could improve the situation. The most important is to create attractive jobs outside the big cities. Governments could offer lower taxes to companies that open offices or factories in small towns, and provide loans to young people who want to start a business or modernise a family farm. Fast internet connections would also allow more graduates to work remotely from their home village. Jobs alone are not enough, however. Young adults will stay only if they also have access to good schools, health care and places to meet, so investment in local services and regular transport to the nearest town is equally necessary.\n\nIn conclusion, the movement of young people to cities leaves rural communities ageing and puts pressure on urban areas. By encouraging employers to invest in the countryside and by improving services there, governments can give young people a genuine reason to stay.',
    keyVocab: [
      { word: 'in search of', pos: 'prep.phr', vi: 'looking for', context: 'School leavers move to cities in search of work.' },
      { word: 'cramped accommodation', pos: 'n.phr', vi: 'a home that is too small for the people living there', context: 'Many newcomers end up in cramped accommodation.' },
      { word: 'absorb newcomers', pos: 'v.phr', vi: 'take in new people successfully', context: 'Cities struggle to absorb the newcomers.' },
      { word: 'put pressure on', pos: 'v.phr', vi: 'make it hard for a system to cope', context: 'Migration puts pressure on housing and hospitals.' },
    ],
  }),
  task2({
    id: 'w-adv-02',
    mockSet: 5,
    category: 'advantages',
    categoryLabel: 'Advantages / Disadvantages',
    title: 'More People Choosing to Live Alone',
    prompt: 'In some countries, a growing number of people are choosing to live alone.\n\nDo the advantages of this trend outweigh the disadvantages?',
    sampleBand7:
      'In a growing number of countries, living alone has become a normal choice rather than something that happens only in old age. While this lifestyle has some drawbacks, particularly cost and loneliness, I believe that its advantages are greater for most of the people who choose it.\n\nThe main disadvantages are financial and emotional. A person who lives alone has to pay the entire rent and all the bills, which would normally be shared, and this can take up a large part of a young worker’s salary. There is also nobody to talk to after a difficult day or to help in an emergency. For elderly people in particular, weeks with little human contact can damage both mental and physical health. At a wider level, more single households mean that more homes have to be built and more energy is consumed.\n\nNevertheless, the benefits are considerable. Living alone teaches people to be independent: they learn to cook, manage a budget and solve everyday problems without relying on parents or a partner. It also gives them control over their time and surroundings, so they can study, rest or invite friends whenever they wish. Moreover, being on your own at home does not have to mean being isolated. Many single residents have active social lives, and it is now easy to stay in touch with relatives through video calls. As they have made this choice themselves, they may well be more content than those who share a home simply to save money.\n\nIn conclusion, although living alone can be expensive and sometimes lonely, the independence and personal freedom it offers outweigh these problems, provided that people make an effort to maintain their relationships.',
    keyVocab: [
      { word: 'single household', pos: 'n.phr', vi: 'a home with only one person living in it', context: 'More single households mean that more homes have to be built.' },
      { word: 'rely on', pos: 'phr.v', vi: 'need or trust someone to help you', context: 'They solve problems without relying on their parents.' },
      { word: 'may well be', pos: 'v.phr', vi: 'are quite likely to be (careful claim)', context: 'They may well be more content than people who share a home.' },
      { word: 'provided that', pos: 'conj', vi: 'only if', context: 'Living alone works, provided that people keep up their friendships.' },
    ],
  }),
  task2({
    id: 'w-twopart-02',
    mockSet: 6,
    category: 'two_part',
    categoryLabel: 'Two-Part Question',
    title: 'Getting the News from Social Media',
    prompt:
      'Many people now get most of their news from social media rather than from newspapers or television.\n\nWhy is this happening? Do you think social media is a reliable source of news?',
    sampleBand7:
      'For a large part of the population, the day no longer begins with a newspaper but with a quick look at a social media feed. This change has come about mainly because of speed and convenience. However, I do not believe that these platforms can be regarded as a reliable source of news.\n\nSocial media has become popular as a news source for several reasons. First of all, it is immediate. A video of a flood or an election result can reach millions of people within minutes, long before the evening bulletin is broadcast. It is also effortless and free: users see headlines while they are chatting with friends, so they do not need to buy a paper or sit down at a fixed time. Furthermore, the content is short and selected according to each person’s interests, which suits people with busy lives.\n\nIn spite of these advantages, the information is often untrustworthy. Professional journalists are expected to check facts and correct their mistakes, whereas anyone can post a rumour or an edited photograph online. False stories tend to be surprising or upsetting, and therefore they can spread faster than careful reports. Another problem is that the platforms show people what they already like. A person who reads only posts that support one political opinion may come to believe that nobody thinks differently. For these reasons, social media is useful for discovering that something has happened, but not for understanding it fully.\n\nIn conclusion, people turn to social media for news because it is fast, free and personal. Nevertheless, since much of its content is neither checked nor balanced, readers should confirm important stories through established news organisations before they accept them as true.',
    keyVocab: [
      { word: 'come about', pos: 'phr.v', vi: 'happen, especially as a result of something', context: 'This change has come about because of speed and convenience.' },
      { word: 'spread a rumour', pos: 'v.phr', vi: 'pass on a story that may not be true', context: 'Anyone can spread a rumour online in seconds.' },
      { word: 'untrustworthy', pos: 'adj', vi: 'not able to be trusted', context: 'The information on these sites is often untrustworthy.' },
      { word: 'an established organisation', pos: 'n.phr', vi: 'one that has existed for a long time and is respected', context: 'Readers should check stories with established news organisations.' },
    ],
  }),
  task2({
    id: 'w-opinion-02',
    mockSet: 8,
    category: 'opinion',
    categoryLabel: 'Opinion (Agree / Disagree)',
    title: 'Replacing Printed Textbooks with Tablets',
    prompt:
      'Some people say that schools no longer need printed books and that all reading in class should be done on tablets or computers.\n\nTo what extent do you agree or disagree with this opinion?',
    sampleBand7:
      'In many classrooms, screens are taking the place of paper, and some people would like printed books to vanish from schools altogether. While I accept that digital devices have clear strengths, I strongly disagree with the idea that they should be the only source of reading material.\n\nSupporters of digital classrooms make some valid points. A single tablet can hold an entire year’s reading, so pupils no longer need to carry heavy bags. Digital materials can also be updated within minutes, whereas a printed science or geography book may be out of date a few years after it is published. In addition, videos and interactive exercises can bring difficult ideas to life: a short animation of the heart, for instance, is far easier to follow than a diagram on a page.\n\nNevertheless, removing printed books completely would create more problems than it solves. Firstly, many students find it harder to concentrate on a device, because games and messages are only one tap away. Reading a chapter on paper involves no such temptation. Secondly, a school that depends entirely on technology is vulnerable. When the internet fails or a battery runs out, the lesson comes to a halt, and children from poorer families may have no suitable device or connection at home. Printed books, by contrast, can be shared, reused for years and opened anywhere.\n\nIn conclusion, tablets are an excellent addition to lessons, particularly for topics that benefit from sound and movement. However, because printed books support concentration and are available to every child, I believe schools should use the two side by side rather than abandon paper.',
    keyVocab: [
      { word: 'bring to life', pos: 'v.phr', vi: 'make something interesting and easy to imagine', context: 'Videos can bring difficult ideas to life.' },
      { word: 'come to a halt', pos: 'v.phr', vi: 'stop completely', context: 'When the internet fails, the lesson comes to a halt.' },
      { word: 'vulnerable', pos: 'adj', vi: 'easily harmed or badly affected', context: 'A school that depends entirely on technology is vulnerable.' },
      { word: 'side by side', pos: 'adv.phr', vi: 'together, at the same time', context: 'Schools should use books and tablets side by side.' },
    ],
  }),
  task2({
    id: 'w-discuss-03',
    mockSet: 9,
    category: 'discussion',
    categoryLabel: 'Discussion + Opinion',
    title: 'Working from Home or in the Office?',
    prompt:
      'Some people think that employees work better when they are allowed to work from home. Others believe that people should work together in an office.\n\nDiscuss both views and give your own opinion.',
    sampleBand7:
      'Since the technology needed to work from home became widely available, opinions have been divided over whether employees should still travel to an office. Although remote work offers valuable freedom, I believe that the best arrangement for most people is a combination of the two.\n\nPeople who favour working from home emphasise the time and flexibility it provides. An employee who no longer spends two hours a day on a crowded train can use that time to sleep, exercise or be with family. Many also find that they complete demanding tasks, such as writing reports, more quickly without interruptions from colleagues. Companies benefit as well, because they can rent smaller offices and recruit skilled staff who live in other towns or even other countries.\n\nThose who prefer the office argue that working life involves more than finishing individual tasks. Problems that would take a dozen emails can often be solved in a five-minute conversation, and new ideas tend to emerge when people meet informally. This is especially important for young employees, who learn a great deal by watching and questioning experienced colleagues. Furthermore, remote staff can feel isolated, and when the kitchen table becomes a desk, the line between work and private life easily disappears. In my opinion, neither extreme is ideal. Spending two or three days a week in the office gives teams enough contact to build trust and train newcomers, while the remaining days allow people to concentrate and avoid tiring journeys.\n\nIn conclusion, working from home saves time and improves concentration, whereas the office encourages teamwork and learning. A flexible mixture of both therefore seems the most sensible solution for employers and employees alike.',
    keyVocab: [
      { word: 'opinions are divided over', pos: 'phr', vi: 'people disagree about', context: 'Opinions are divided over whether employees should go to an office.' },
      { word: 'emerge', pos: 'v', vi: 'appear or become known', context: 'New ideas tend to emerge when people meet informally.' },
      { word: 'neither extreme is ideal', pos: 'phr', vi: 'both complete opposites have problems', context: 'In my opinion, neither extreme is ideal.' },
      { word: 'the line between … and …', pos: 'n.phr', vi: 'the separation between two things', context: 'The line between work and private life easily disappears.' },
    ],
  }),
  task2({
    id: 'w-prob-03',
    mockSet: 11,
    category: 'problem_solution',
    categoryLabel: 'Causes & Solutions',
    title: 'Why So Much Food Is Thrown Away',
    prompt:
      'Large amounts of food are thrown away every day by households, shops and restaurants.\n\nWhat are the main causes of this, and what measures could be taken to reduce it?',
    sampleBand7:
      'While many families struggle to afford a healthy diet, huge quantities of food that could have been eaten end up in the bin. This waste is mainly the result of careless shopping habits and strict commercial standards, and reducing it will require action from both consumers and businesses.\n\nThere are two main reasons why so much food is thrown away. At home, people often buy more than they need, partly because supermarkets promote large packs and offers such as “buy one, get one free”. Busy families then forget what is at the back of the fridge, or throw away food that is still safe because they misunderstand the date printed on the label. Businesses are responsible too. Supermarkets reject fruit and vegetables that are the wrong shape or size, and restaurants prepare generous portions that few customers can finish.\n\nFortunately, practical solutions exist. Households could save money as well as food by planning meals for the week, writing a shopping list and freezing leftovers. Schools can support this by teaching children how to cook and store food properly. As for businesses, governments could require large supermarkets to donate unsold products to charities instead of destroying them, and they could introduce simpler date labels that make clear when food is actually unsafe. Shops might also sell imperfect vegetables at a lower price, while restaurants could offer smaller portions and encourage customers to take home what they do not eat.\n\nIn conclusion, food is wasted because consumers buy without planning and companies put appearance and profit first. Better education at home and at school, together with clear rules for supermarkets, would ensure that far more of what we produce is actually eaten.',
    keyVocab: [
      { word: 'end up in', pos: 'phr.v', vi: 'finally be in a place, often without wanting to', context: 'Huge quantities of food end up in the bin.' },
      { word: 'leftovers', pos: 'n.pl', vi: 'food that remains after a meal', context: 'Freezing leftovers saves both money and food.' },
      { word: 'generous portion', pos: 'n.phr', vi: 'a large amount of food for one person', context: 'Restaurants prepare generous portions that few can finish.' },
      { word: 'donate unsold products', pos: 'v.phr', vi: 'give goods that were not bought to people who need them', context: 'Supermarkets could donate unsold products to charities.' },
    ],
  }),
  task2({
    id: 'w-adv-03',
    mockSet: 10,
    category: 'advantages',
    categoryLabel: 'Positive / Negative',
    title: 'Mass Tourism in Wild Places',
    prompt:
      'Mountain areas and wildlife parks that few people used to visit are now receiving large numbers of tourists.\n\nDo you think this is a positive or a negative development?',
    sampleBand7:
      'Places that were once visited only by scientists or serious climbers, such as high mountain valleys and distant wildlife parks, now welcome thousands of holidaymakers every year. Although tourism can bring money to these regions, I consider the trend mainly negative because the damage it causes is often permanent.\n\nIt is true that visitors can benefit remote areas. Local people, who may have few other ways of earning a living, find jobs as guides, drivers and hotel staff. Entrance fees can pay for rangers who protect animals from illegal hunting, and tourists who have seen rare wildlife with their own eyes are more likely to support its protection. In some cases, a forest is saved from being cut down precisely because it is worth more to the tourist industry than its timber.\n\nHowever, these benefits depend on small numbers and strict control, and both tend to disappear as a destination becomes popular. Roads, hotels and car parks have to be built, which destroys the very landscape that people have come to see. Rubbish is left on mountain paths, water supplies are put under pressure, and animals change their feeding or breeding habits when they are constantly disturbed by vehicles and cameras. Unlike a city, a fragile natural area may need decades to recover, and some species may never return. In addition, much of the profit often goes to large travel companies from outside the region rather than to local families.\n\nIn conclusion, while carefully managed tourism can support conservation and create jobs, the rapid growth in visitor numbers does more harm than good. Unless governments limit how many people may enter these areas, the places that tourists admire will gradually be lost.',
    keyVocab: [
      { word: 'earn a living', pos: 'v.phr', vi: 'make the money you need to live', context: 'Local people have few other ways of earning a living.' },
      { word: 'fragile', pos: 'adj', vi: 'easily damaged', context: 'A fragile natural area may need decades to recover.' },
      { word: 'do more harm than good', pos: 'v.phr', vi: 'cause more problems than benefits', context: 'The growth in visitor numbers does more harm than good.' },
      { word: 'conservation', pos: 'n', vi: 'the protection of nature', context: 'Carefully managed tourism can support conservation.' },
    ],
  }),
  task2({
    id: 'w-twopart-03',
    mockSet: 12,
    category: 'two_part',
    categoryLabel: 'Two-Part Question',
    title: 'Becoming Parents Later in Life',
    prompt:
      'In many countries, people are having their first child at an older age than in the past.\n\nWhat are the reasons for this? What effects does it have on families and society?',
    sampleBand7:
      'A few generations ago, many couples became parents in their early twenties, but today a large number wait until their thirties or later. The main causes are economic pressure and changing personal goals, and the consequences are mixed for families and challenging for society as a whole.\n\nTwo factors largely explain this shift. The first is money. Young adults spend longer in education, and they often start their careers with student debts and temporary contracts. As housing is expensive in most large cities, many couples feel that they cannot raise a child until they have a secure income and a suitable home. The second factor is a change in priorities. Women in particular now have far greater opportunities to build a career, and both men and women want to travel or develop professionally before they take on the responsibilities of family life.\n\nThe effects of this trend can be seen at two levels. Within the family, older parents are frequently more patient and financially stable, which can give a child a secure start in life. On the other hand, they may have less energy, and grandparents may be too old to help with childcare. For society, the impact is more worrying. People who start later usually have fewer children, so the population gradually ages. Over time, there are fewer workers to pay the taxes that support pensions and hospitals, and some schools have to close because of a lack of pupils.\n\nIn conclusion, people are delaying parenthood because of the cost of living and their desire for personal and professional development. Although children may benefit from more mature parents, an ageing population is a serious consequence that governments will need to prepare for.',
    keyVocab: [
      { word: 'delay parenthood', pos: 'v.phr', vi: 'wait longer before having children', context: 'Many couples delay parenthood because of the cost of living.' },
      { word: 'raise a child', pos: 'v.phr', vi: 'look after a child until he or she is an adult', context: 'They cannot raise a child until they have a secure income.' },
      { word: 'take on responsibilities', pos: 'v.phr', vi: 'accept duties', context: 'They want to travel before they take on family responsibilities.' },
      { word: 'an ageing population', pos: 'n.phr', vi: 'a society in which the share of older people is growing', context: 'An ageing population means fewer workers paying taxes.' },
    ],
  }),
];

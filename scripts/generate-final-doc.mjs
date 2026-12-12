import fs from 'fs';
import path from 'path';
import {
  AlignmentType,
  Bookmark,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageNumber,
  PageReference,
  Paragraph,
  PositionalTab,
  PositionalTabAlignment,
  PositionalTabLeader,
  PositionalTabRelativeTo,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';

// ==============================================================================
// STOCKBANTAY REFERENCE PORTFOLIO STYLE TOKENS
// Clean black-and-white academic typography in Century Gothic + Consolas
// ==============================================================================
const BLACK = '000000';
const INK = '111111';
const MUTED = '4B5563';
const LIGHT_RULE = '9CA3AF';
const CODE_BG = 'FAFAFA';
const HEADER_FILL = 'F3F4F6';
const WHITE = 'FFFFFF';

const FONT_MAIN = 'Century Gothic';
const FONT_MONO = 'Consolas';

const ASSETS_DIR = path.resolve(process.cwd(), 'public', 'assets', 'aistudio');
const OUTPUT_PATH = path.resolve(
  process.cwd(),
  'public',
  'assets',
  'Team_Doy_Campus_Meal_Guide_Documentation_1-16.docx'
);

function text(value, opts = {}) {
  return new TextRun({
    text: String(value),
    font: opts.mono ? FONT_MONO : FONT_MAIN,
    size: opts.size ?? 21, // 10.5pt
    bold: opts.bold ?? false,
    italics: opts.italics ?? false,
    color: opts.color ?? INK,
    underline: opts.underline,
  });
}

function p(children, opts = {}) {
  const runs =
    typeof children === 'string'
      ? [text(children, opts.run || {})]
      : Array.isArray(children)
      ? children
      : [children];

  return new Paragraph({
    alignment: opts.align ?? AlignmentType.LEFT,
    spacing: {
      before: opts.before ?? 60,
      after: opts.after ?? 120,
      line: opts.line ?? 288, // 1.2x comfortable academic spacing
    },
    keepNext: opts.keepNext ?? false,
    keepLines: opts.keepLines ?? false,
    pageBreakBefore: opts.pageBreakBefore ?? false,
    border: opts.border,
    shading: opts.shading,
    indent: opts.indent,
    bullet: opts.bullet,
    children: runs,
  });
}

function bullet(labelOrText, bodyText = null) {
  if (bodyText !== null) {
    return [
      p([text(labelOrText, { bold: true, size: 21, color: BLACK })], {
        bullet: { level: 0 },
        before: 80,
        after: 30,
        keepNext: true,
      }),
      p(bodyText, { before: 0, after: 100 }),
    ];
  }
  return [p(labelOrText, { bullet: { level: 0 }, before: 40, after: 80 })];
}

function spacer(pts = 100) {
  return p('', { before: 0, after: pts, line: 240 });
}

// Standalone Chapter Divider Page (matches StockBantay pp. 3, 5, 8, 12, 16, 28, ...)
function chapterDivider(bookmarkId, numLabel, titleText) {
  return [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      pageBreakBefore: true,
      keepNext: true,
      spacing: { before: 360, after: 60 },
      children: [
        new Bookmark({
          id: bookmarkId,
          children: [text(numLabel, { bold: true, size: 96, color: BLACK })], // 48pt bold
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 0, after: 200 },
      children: [text(titleText, { bold: true, size: 60, color: BLACK })], // 30pt bold
    }),
  ];
}

function sectionSubHeading(title, opts = {}) {
  const children = opts.bookmarkId
    ? [
        new Bookmark({
          id: opts.bookmarkId,
          children: [text(title, { bold: true, size: 25, color: BLACK })],
        }),
      ]
    : [text(title, { bold: true, size: 25, color: BLACK })];

  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    pageBreakBefore: opts.pageBreakBefore ?? false,
    keepNext: true,
    spacing: { before: opts.pageBreakBefore ? 0 : 200, after: 90 },
    children,
  });
}

function subSubHeading(title) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    keepNext: true,
    spacing: { before: 140, after: 60 },
    children: [text(title, { bold: true, size: 22, color: BLACK })],
  });
}

function tableTitle(caption) {
  return p([text(caption, { bold: true, size: 21, color: BLACK })], {
    align: AlignmentType.CENTER,
    before: 140,
    after: 70,
    keepNext: true,
  });
}

function figureCaption(caption) {
  return p([text(caption, { bold: true, size: 21, color: BLACK })], {
    align: AlignmentType.CENTER,
    before: 80,
    after: 180,
  });
}

// StockBantay-style clean white tables with crisp black 0.75pt borders
function makeTable(headers, rows, columnWidths = null, options = {}) {
  const fontSize = options.fontSize || 19; // 9.5pt
  const monoCols = new Set(options.monoCols || []);
  const boldFirstCol = options.boldFirstCol ?? false;
  const boldHeader = options.boldHeader ?? true;
  const headerShade = options.shadeHeader ? HEADER_FILL : WHITE;

  const tableRows = [
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: headers.map((h, idx) =>
        new TableCell({
          width: columnWidths
            ? { size: columnWidths[idx], type: WidthType.PERCENTAGE }
            : undefined,
          shading: { type: ShadingType.CLEAR, fill: headerShade },
          margins: { top: 100, bottom: 100, left: 110, right: 110 },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
            bottom: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
            left: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
            right: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
          },
          children: [
            p([text(h, { bold: boldHeader, size: fontSize, color: BLACK })], {
              before: 0,
              after: 0,
              line: 240,
            }),
          ],
        })
      ),
    }),
    ...rows.map((row) =>
      new TableRow({
        cantSplit: true,
        children: row.map((cellVal, cIdx) => {
          const isMono = monoCols.has(cIdx);
          const isBold = boldFirstCol && cIdx === 0;
          const paragraphs = Array.isArray(cellVal)
            ? cellVal.map((line) =>
                p([text(line, { size: fontSize, mono: isMono, bold: isBold, color: INK })], {
                  before: 10,
                  after: 25,
                  line: 240,
                })
              )
            : [
                p(
                  [
                    text(cellVal ?? '', {
                      size: fontSize,
                      mono: isMono,
                      bold: isBold,
                      color: INK,
                    }),
                  ],
                  { before: 0, after: 0, line: 240 }
                ),
              ];

          return new TableCell({
            width: columnWidths
              ? { size: columnWidths[cIdx], type: WidthType.PERCENTAGE }
              : undefined,
            shading: { type: ShadingType.CLEAR, fill: WHITE },
            margins: { top: 90, bottom: 90, left: 110, right: 110 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              bottom: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              left: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              right: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
            },
            children: paragraphs,
          });
        }),
      })
    ),
  ];

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: tableRows,
  });
}

// Monospace bordered code / SQL / YAML box (matches StockBantay Fig 6 & Fig 7)
function codeBox(codeText) {
  const lines = codeText.replace(/\r\n/g, '\n').split('\n');
  const paragraphs = lines.map((line) =>
    new Paragraph({
      spacing: { before: 0, after: 0, line: 220 },
      children: [
        new TextRun({
          text: line.length ? line : ' ',
          font: FONT_MONO,
          size: 16, // 8pt crisp monospace
          color: BLACK,
        }),
      ],
    })
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { type: ShadingType.CLEAR, fill: CODE_BG },
            margins: { top: 120, bottom: 120, left: 140, right: 140 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              bottom: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              left: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              right: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
            },
            children: paragraphs,
          }),
        ],
      }),
    ],
  });
}

function interviewLine(speaker, speech) {
  return p(
    [
      text(`${speaker}: `, { bold: true, size: 21, color: BLACK }),
      text(speech, { size: 21, color: INK }),
    ],
    { before: 50, after: 90, line: 276 }
  );
}

function embeddedScreenshot(fileName, maxWidth = 480) {
  const fullPath = path.join(ASSETS_DIR, fileName);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing screenshot file: ${fullPath}`);
  }
  const buf = fs.readFileSync(fullPath);
  const wOrig = buf.readUInt32BE(16);
  const hOrig = buf.readUInt32BE(20);
  const scale = maxWidth / wOrig;
  let width = Math.round(wOrig * scale);
  let height = Math.round(hOrig * scale);
  // Clamp height to fit safely within printable page height (~660pt)
  const maxHeight = 560;
  if (height > maxHeight) {
    const hScale = maxHeight / height;
    width = Math.round(width * hScale);
    height = maxHeight;
  }

  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 100, after: 80 },
    keepNext: true,
    children: [
      new ImageRun({
        data: buf,
        type: 'png',
        transformation: { width, height },
      }),
    ],
  });
}

function tocEntry(label, bookmarkId, opts = {}) {
  const indent = opts.sub ? { left: 480 } : undefined;
  const bold = opts.bold ?? true;
  return new Paragraph({
    indent,
    spacing: { before: opts.sub ? 30 : 60, after: opts.sub ? 30 : 60, line: 260 },
    children: [
      text(label, { bold, size: opts.sub ? 20 : 21, color: BLACK }),
      new PositionalTab({
        alignment: PositionalTabAlignment.RIGHT,
        relativeTo: PositionalTabRelativeTo.MARGIN,
        leader: PositionalTabLeader.DOT,
      }),
      new PageReference(bookmarkId),
    ],
  });
}

// ==============================================================================
// PAGE 1: COVER PAGE (StockBantay Format + Campus Meal Guide / Team Doy Content)
// ==============================================================================
const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: WHITE };
const NO_CELL_BORDERS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
};

const coverChildren = [
  // Official SSU Header Block
  p([text('Republic of the Philippines', { size: 20, color: INK })], {
    align: AlignmentType.CENTER,
    before: 0,
    after: 20,
  }),
  p([text('Sorsogon State University', { bold: true, size: 22, color: BLACK })], {
    align: AlignmentType.CENTER,
    before: 0,
    after: 20,
  }),
  p(
    [
      text('COLLEGE OF INFORMATION AND COMMUNICATIONS TECHNOLOGY', {
        bold: true,
        size: 20,
        color: BLACK,
      }),
    ],
    { align: AlignmentType.CENTER, before: 0, after: 20 }
  ),
  p([text('Bulan Campus', { bold: true, size: 21, color: BLACK })], {
    align: AlignmentType.CENTER,
    before: 0,
    after: 20,
  }),
  p([text('Zone 8, Bulan, Sorsogon', { italics: true, size: 19, color: INK })], {
    align: AlignmentType.CENTER,
    before: 0,
    after: 20,
  }),
  p(
    [
      text('Tel. No.: (056) 311-98-00; Email Address: cict@sorsu.edu.ph', {
        size: 18,
        color: INK,
      }),
    ],
    {
      align: AlignmentType.CENTER,
      before: 0,
      after: 180,
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 14, color: BLACK, space: 10 },
      },
    }
  ),

  spacer(1200),

  // Center Portfolio Title
  p([text('STARTUP DOCUMENTATION PORTFOLIO', { bold: true, size: 32, color: BLACK })], {
    align: AlignmentType.CENTER,
    before: 80,
    after: 120,
  }),
  p([text('CAMPUS MEAL GUIDE', { bold: true, size: 68, color: BLACK })], {
    align: AlignmentType.CENTER,
    before: 40,
    after: 240,
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 8, color: LIGHT_RULE, space: 14 },
    },
  }),
  p(
    [
      text('IDEA  •  CUSTOMER DISCOVERY  •  VALIDATION  •  ARCHITECTURE', {
        size: 20,
        color: MUTED,
      }),
    ],
    {
      align: AlignmentType.CENTER,
      before: 80,
      after: 80,
    }
  ),
  p(
    [
      text('“Affordable and Nutritious Meals for Students with Dietary Restrictions”', {
        italics: true,
        size: 20,
        color: INK,
      }),
    ],
    {
      align: AlignmentType.CENTER,
      before: 0,
      after: 80,
    }
  ),

  spacer(1400),

  // Bottom Two-Column Submitted By / Submitted To
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: NO_BORDER,
      bottom: NO_BORDER,
      left: NO_BORDER,
      right: NO_BORDER,
      insideHorizontal: NO_BORDER,
      insideVertical: NO_BORDER,
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 58, type: WidthType.PERCENTAGE },
            borders: NO_CELL_BORDERS,
            children: [
              p([text('Submitted by:', { bold: true, size: 26, color: BLACK })], {
                before: 0,
                after: 60,
              }),
              p([text('Team Doy — BSIS 4-1', { bold: true, size: 22, color: BLACK })], {
                before: 0,
                after: 40,
              }),
              p([text('BENAVIDES, LOUISE JEAN ANGEL G.', { size: 21, color: INK })], {
                before: 0,
                after: 30,
              }),
              p([text('DAMIAR, MARJORIE S.', { size: 21, color: INK })], {
                before: 0,
                after: 30,
              }),
              p([text('GELILIO, DAVE ANGELO P.', { size: 21, color: INK })], {
                before: 0,
                after: 30,
              }),
              p([text('GOBOLE, JOHN CARL S.', { size: 21, color: INK })], {
                before: 0,
                after: 0,
              }),
            ],
          }),
          new TableCell({
            width: { size: 42, type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.BOTTOM,
            borders: NO_CELL_BORDERS,
            children: [
              p([text('Submitted to:', { bold: true, size: 26, color: BLACK })], {
                align: AlignmentType.LEFT,
                before: 0,
                after: 50,
              }),
              p([text('JOHN MARK GABRENTINA', { size: 22, color: INK })], {
                align: AlignmentType.LEFT,
                before: 0,
                after: 20,
              }),
              p([text('CC 106 Course Instructor', { size: 19, color: MUTED })], {
                align: AlignmentType.LEFT,
                before: 0,
                after: 0,
              }),
            ],
          }),
        ],
      }),
    ],
  }),
];

// ==============================================================================
// PAGE 2: TABLE OF CONTENTS (Matches StockBantay p. 2 numbering & dot leaders)
// ==============================================================================
const tocChildren = [
  p([text('TABLE OF CONTENTS', { bold: true, size: 28, color: BLACK })], {
    align: AlignmentType.CENTER,
    pageBreakBefore: true,
    before: 0,
    after: 240,
  }),
  tocEntry('1. The Idea', 'sec_1'),
  tocEntry('2. Interview Scripts', 'sec_2'),
  tocEntry('3. Javelin Validation Board', 'sec_3'),
  tocEntry('4. Lean Canvas', 'sec_4'),
  tocEntry('5. Architectural Views', 'sec_5'),
  tocEntry('5.1 C4 System Context Diagram', 'sec_5_1', { sub: true, bold: false }),
  tocEntry('5.2 C4 Container Diagram', 'sec_5_2', { sub: true, bold: false }),
  tocEntry('5.3 UML Use Case Diagram', 'sec_5_3', { sub: true, bold: false }),
  tocEntry('5.4 UML Activity Diagram', 'sec_5_4', { sub: true, bold: false }),
  tocEntry('5.5 UML Sequence Diagram', 'sec_5_5', { sub: true, bold: false }),
  tocEntry('5.6 UML Class Diagram', 'sec_5_6', { sub: true, bold: false }),
  tocEntry('5.7 UML State Machine Diagram', 'sec_5_7', { sub: true, bold: false }),
  tocEntry('5.8 UML Package Diagram', 'sec_5_8', { sub: true, bold: false }),
  tocEntry('5.9 UML Component Diagram', 'sec_5_9', { sub: true, bold: false }),
  tocEntry('5.10 UML Deployment Diagram', 'sec_5_10', { sub: true, bold: false }),
  tocEntry('5.11 ERD', 'sec_5_11', { sub: true, bold: false }),
  tocEntry('8. Architectural Design Patterns', 'sec_8'),
  tocEntry('9. APP UI Design', 'sec_9'),
  tocEntry('10. Tech Stack', 'sec_10'),
  tocEntry('11. Database Schema', 'sec_11'),
  tocEntry('12. API Endpoints', 'sec_12'),
  tocEntry('13. Testing Methods (Omitted)', 'sec_13'),
  tocEntry('14. CI/CD Pipeline', 'sec_14'),
  tocEntry('15. Proof of Deployment (Pending Deployment)', 'sec_15'),
  tocEntry('16. Appendices', 'sec_16'),
];

// ==============================================================================
// SECTION 1: THE IDEA
// ==============================================================================
const ideaChildren = [
  ...chapterDivider('sec_1', '1', 'The Idea'),
  p(
    'Campus Meal Guide (CMG) is a mobile-friendly, concierge-verified campus food directory developed for Sorsogon State University — Bulan Campus. The application enables health-conscious and budget-constrained students with dietary restrictions to browse affordable campus meals, filter listings by dietary category and maximum price in Philippine Pesos (₱), inspect verified ingredients, declared allergens, and safety notes, and report inaccurate stall information without creating a student account. Targeted users are SSU Bulan undergraduate students aged 18–25 living on or near campus on a daily food budget of ₱200–₱300 who have at least one self-identified dietary restriction (Vegetarian, Vegan, Gluten-Free, Lactose-Intolerant, Halal, or allergy-related) and currently cope by skipping meals, eating plain rice and egg, sticking to a single trusted stall, or overspending on unsuitable food.',
    { pageBreakBefore: true }
  ),
  p(
    'During team brainstorming in Activity 2, the four members of Team Doy each proposed a candidate problem and startup idea and evaluated all concepts against six structured screening criteria scored from 1 to 5, yielding a maximum possible score of 30 points. The six criteria were Problem Reality / Validity, Market Size, Willingness to Pay, Technical Feasibility, Team Passion, and Degree of Competition. The highest-scoring proposal — originally titled “Meal-Planning and Group-Buying App for Students” (addressing affordable and nutritious meals for students with dietary restrictions) — was submitted by Louise Jean Angel G. Benavides and achieved a total score of 27 out of 30, outperforming the remaining three candidate ideas submitted by the team.'
  ),
  p(
    'The team selected this concept because it struck an ideal balance across all six screening criteria. The problem is widespread and personally experienced by students on the Bulan campus, giving Team Doy strong intrinsic motivation to solve it. Its initial technical architecture is practical to deliver within a single semester, while its two-sided campus ecosystem — connecting students with nearby stalls and canteens — offered clear real-world value. Through subsequent customer discovery (Section 2) and Javelin experimentation (Section 3), the team refined the broad meal-planning concept into a lean, trust-first concierge directory focused on verified ingredient and dietary-safety transparency.'
  ),
];

// ==============================================================================
// SECTION 2: INTERVIEW SCRIPTS
// ==============================================================================
const interviewChildren = [
  ...chapterDivider('sec_2', '2', 'Interview Scripts'),
  p(
    'Customer discovery interviews were conducted on September 11, 2026 with five in-segment Sorsogon State University (Bulan Campus) students (recorded using initials J.M., P.M., J.E., J.G., and J.M. per ethical confidentiality guidelines). Before fielding the interview script, Team Doy audited all eight questions against Rob Fitzpatrick’s three Mom Test rules: (1) talk about their life rather than the team’s idea, (2) ask about specific past behaviors rather than future promises, and (3) talk less and listen more. All three rules passed without revision, ensuring unbiased qualitative evidence.',
    { pageBreakBefore: true }
  ),
  p(
    'The problem hypothesis tested was: health-conscious, budget-constrained SSU students with dietary restrictions experience recurring difficulty finding affordable, nutritious meals on campus on a ₱200–₱300 daily food budget, and cope by skipping meals, repeating a single “safe” option, or overspending on convenience snacks. Across the five execution log interviews, every participant confirmed specific past compromises — including spending ₱200 on an unsuitable meal out of hunger (J.M.), defaulting to rice and egg for lunch because it was the only safe affordable option (P.M.), eating exclusively at the Java ricean stall out of fear of getting sick (J.E.), skipping a Monday meal entirely because no affordable vegan option was found (J.G.), and buying cheap unhealthy snacks when nutritious choices exceeded budget. Below is the complete eight-question Mom Test transcript captured from the target segment.'
  ),

  interviewLine(
    'INTERVIEWER',
    'Think about the last time you were on campus and needed to get a meal but couldn’t find something that fit your dietary needs. What did you end up eating instead?'
  ),
  interviewLine(
    'STUDENT',
    'Noong isang linggo, gutom na gutom na ako pero pag-check ko sa canteen, puro may karne lahat, kahit yung gulay may hiwa ng tocino. Kumain na lang ako ng plain rice tapos pritong itlog na binili ko sa labas ng gate, kahit alam kong hindi sapat ’yon para sa gutom ko.'
  ),

  interviewLine(
    'INTERVIEWER',
    'When was the last time you bought something to eat on campus and later regretted it, either because it didn’t fit your diet, wasn’t filling, or cost too much? Tell me about that specific instance.'
  ),
  interviewLine(
    'STUDENT',
    'Mga dalawang linggo na ang nakalipas, bumili ako ng bagoong rice sa isang stall kasi mabilis lang at wala na akong time. Pero pagkatapos ko kainin, may hipon pala sa loob, sumakit ang tiyan ko dahil medyo sensitive ako sa seafood. Sayang pa yung ₱60 na ginastos ko dun.'
  ),

  interviewLine(
    'INTERVIEWER',
    'What did you eat for lunch yesterday? Walk me through how you decided what to get and where you got it.'
  ),
  interviewLine(
    'STUDENT',
    'Kahapon, ginisang gulay ang kinain ko, bandang javahan. Doon ako pumunta kasi sigurado akong walang karne dun, pero medyo mahal talaga, ₱90 na lang para sa konting serving. Kung mas malayo pa yung ibang stall na cheaper, wala na akong oras pumunta dahil may susunod pa akong klase.'
  ),

  interviewLine(
    'INTERVIEWER',
    'Think about a time in the last two weeks when you had to skip a meal or just snack instead of having a proper meal because nothing available worked for you. What happened? What did you do instead?'
  ),
  interviewLine(
    'STUDENT',
    'Oo, last week. Sunod-sunod yung klase ko kaya wala akong time bumili ng tanghalian na fit sa diet ko, kaya chips na lang binili ko sa 88 convenience store area kahit alam kong hindi ’yon sapat para sa gutom ko buong hapon.'
  ),

  interviewLine(
    'INTERVIEWER',
    'How much did you spend on food yesterday? And if you know, how much of that was for a meal you actually enjoyed versus one you just settled for?'
  ),
  interviewLine(
    'STUDENT',
    'Mga ₱180 lahat-lahat kahapon. Pero kung tutuusin, isa lang talaga doon ang na-enjoy ko, ’yung dinner ko sa dorm na sarili kong niluto. Yung lunch ko sa school, parang pang-survive lang para hindi ako magutom buong hapon.'
  ),

  interviewLine(
    'INTERVIEWER',
    'Think about the last time you went to a cafeteria, food court, or campus eatery and walked away without buying anything because there was nothing for you. Where was that, and what made you leave?'
  ),
  interviewLine(
    'STUDENT',
    'Minsan, pumunta ako sa Biglang-Liko pero puro fried chicken at porkchop lang ang options, wala talagang gulay o vegetarian dish. Umalis na lang ako at bumili na lang ng biscuit sa maliit na tindahan sa labas ng gate.'
  ),

  interviewLine(
    'INTERVIEWER',
    'When you’re trying to eat well on a budget, what’s your go-to strategy? Can you tell me about the last time you used that strategy. What did you do?'
  ),
  interviewLine(
    'STUDENT',
    'Madalas, nagbabaon na lang ako galing bahay o dorm. Katulad noong Lunes, nagbaon ako ng kanin at ginisang gulay kasi mas mura kaysa bumili sa labas — mga ₱40 lang ang gastos ko kumpara sa ₱90+ kung bibili pa ako sa campus.'
  ),

  interviewLine(
    'INTERVIEWER',
    'Think about the last week. How many times did you end up eating something that wasn’t what you really wanted because it was the only affordable option? What was the situation each time?'
  ),
  interviewLine(
    'STUDENT',
    'Mga tatlong beses siguro nitong nakaraang linggo. Isang beses, chips na lang kasi wala akong time; isang beses, puro kanin at itlog lang kasi ’yon lang ang mura at safe; at isang beses, nag-skip na lang ako ng lunch at naghintay matapos ang klase and sa dorm na nag-dinner.'
  ),

  p(
    'Synthesis: The qualitative responses confirm that students’ difficulties extend beyond price alone. Dietary safety, hidden meat or seafood ingredients (such as tocino strips in vegetable dishes or shrimp paste in bagoong rice), portion size, stall walking distance between consecutive classes, and lack of visible ingredient transparency drive students to skip lunch or settle for nutritionally poor snacks. These validated findings directly shaped Campus Meal Guide’s verification workflow.'
  ),
];

// ==============================================================================
// SECTION 3: JAVELIN VALIDATION BOARD
// ==============================================================================
const javelinChildren = [
  ...chapterDivider('sec_3', '3', 'Javelin Validation Board'),
  p(
    'The Javelin Experiment Board was utilized by Team Doy to test whether Sorsogon State University (Bulan Campus) students with dietary restrictions truly experience frequent, painful difficulty finding affordable and trustworthy meals on campus. Within the Javelin framework, a startup defines its target customer, frames the customer’s problem in their own words, outlines a provisional evidence-light solution, isolates the single riskiest assumption that could invalidate the venture, and runs a low-cost experiment with a predefined success threshold before investing in full engineering. Team Doy conducted Experiment 1 using a “Last Two Weeks” ranking card across 15 in-segment students. Each of the seven board components for Experiment 1 is detailed below.',
    { pageBreakBefore: true }
  ),
  ...bullet(
    'Customer',
    'Sorsogon State University undergraduate students, 18–25 years old, who live on or near campus, have at least one self-identified dietary restriction (vegan, vegetarian, gluten-free, lactose-intolerant, halal, or allergy-related), do not cook all their meals, and try to eat nutritiously on a food budget of ₱200–₱300 per day.'
  ),
  ...bullet(
    'Problem',
    'Expressed in the customer’s own words: “Noong Monday, hindi na lang ako kumain kasi wala akong makitang vegan option na abot sa budget ko.” (Translation: “Last Monday, I just didn’t eat because I couldn’t find a vegan option that fit my budget.”)'
  ),
  ...bullet(
    'Solution',
    'Provisional, evidence-light solution — not the final commercial product: a simple campus meal guide that shows affordable meal options from nearby vendors and cafeteria stalls, filtered by dietary restriction and price.'
  ),
  ...bullet(
    'Riskiest Assumption',
    'The dietary-and-budget problem happens often enough and is painful enough to rank above competing daily student problems such as lack of time, taste preference, or general budget tightness.'
  ),
  ...bullet(
    'Method and Success Criterion',
    'Test: “Last Two Weeks” ranking card curated from 15 in-segment students. Strong Signal: at least 10 out of 15 students rank the dietary + budget problem #1 or #2 AND report that it happened at least twice in the last two weeks (skipped meal, overspent budget, or ate the same limited safe option again).'
  ),
  ...bullet(
    'Result and Decision',
    'Result: 10 out of 15 students met the threshold. Decision: PERSEVERE — the empirical evidence strongly supports continuing to solve this problem.'
  ),
  ...bullet(
    'Learning',
    'What surprised Team Doy was that the problem is not only about price. Several interviewees reported that they can sometimes find meals within their budget, but they do not trust that a dish is genuinely safe for their dietary restriction. Therefore, rather than testing price discovery alone, the team pivoted to test whether clear, verified ingredient and dietary-safety information changes what students actually choose to buy.'
  ),

  spacer(100),
  makeTable(
    ['Javelin Board Stage', 'Experiment 1 — Team Doy (Version 1)'],
    [
      [
        'Customer',
        'SSU Bulan undergraduates (18–25), living on/near campus, >= 1 dietary restriction (vegan, vegetarian, gluten-free, lactose-intolerant, halal, allergy), not cooking all meals, ₱200–₱300/day budget.',
      ],
      [
        'Problem',
        '“Noong Monday, hindi na lang ako kumain kasi wala akong makitang vegan option na abot sa budget ko.”',
      ],
      [
        'Solution (Provisional)',
        'Simple campus meal guide showing affordable options from nearby vendors and cafeteria stalls filtered by dietary restriction and maximum price.',
      ],
      [
        'Riskiest Assumption',
        'Problem occurs frequently and severely enough to rank #1 or #2 above competing issues (time, taste, general budget).',
      ],
      [
        'Method & Success Criterion',
        '“Last Two Weeks” ranking card across 15 in-segment students. Strong signal: >= 10 of 15 rank problem #1/#2 AND experienced >= 2 incidents in past two weeks.',
      ],
      [
        'Result & Decision',
        '10 out of 15 met threshold. Decision: PERSEVERE.',
      ],
      [
        'Learning',
        'The barrier is trust as much as price: students fear hidden meat, shrimp, or cross-contact. Pivoted to test clear, verified ingredient and safety disclosure.',
      ],
    ],
    [28, 72],
    { boldFirstCol: true, shadeHeader: true, fontSize: 18 }
  ),
  figureCaption('FIGURE 1. JAVELIN VALIDATION BOARD'),
];

// ==============================================================================
// SECTION 4: LEAN CANVAS
// ==============================================================================
const leanCanvasChildren = [
  ...chapterDivider('sec_4', '4', 'Lean Canvas'),
  p(
    'The Lean Canvas summarizes Team Doy’s validated business model on a single structured page, capturing the customer segments, root problems, proposed solution, unique value proposition, distribution channels, key validation metrics, cost structure, unfair advantage, and future revenue hypotheses. Because commercial revenue models remain unvalidated during the initial semester pilot, the immediate priority of the Campus Meal Guide MVP is proving student trust and purchase influence before introducing monetization.',
    { pageBreakBefore: true }
  ),
  ...bullet(
    'Problem',
    'Sorsogon State University students with dietary restrictions living on or near campus on ₱200–₱300/day struggle to find affordable meals they can trust. Top three problems: (1) affordable restriction-safe meals are difficult to discover; (2) ingredient and dietary-safety information is unclear or untrusted; (3) consequences include skipped meals, overspending, or repeating the same limited option.'
  ),
  ...bullet(
    'Existing Alternatives',
    'Asking vendors or stall staff verbally if food is safe; trial-and-error purchasing; cooking meals in the dorm or at home; repeating one familiar “safe” meal (such as rice and egg or Java rice); skipping lunch; or buying convenience store snacks.'
  ),
  ...bullet(
    'Solution',
    'A simple, mobile-friendly campus meal guide and verified food directory showing affordable options from nearby campus stalls and canteens, filtered by dietary restriction and maximum price, with verified ingredient lists, declared allergens, safety notes, and an admin-verified badge.'
  ),
  ...bullet(
    'Key Metrics',
    'Validation metrics: percentage of in-segment students ranking the problem #1/#2 and recent incident frequency. Product metrics: number of verified vendors and meals, number of searches/filters by restriction and price, number of students changing or confirming a meal purchase due to clear dietary-safety info (“I Chose This”), and repeat usage. Outcome metrics: skipped meals avoided, budget adherence, and student trust rating.'
  ),
  ...bullet(
    'Unique Value Proposition',
    'Affordable campus meals you can actually trust for your dietary restriction — see price, verified ingredients, declared allergens, and dietary safety information before you buy.'
  ),
  ...bullet(
    'Unfair Advantage',
    'Current advantage: an SSU Bulan student team with direct personal access to in-segment classmates, dormitory networks, student organizations, and local campus vendors. Long-term defensible moat: a proprietary verified local vendor dietary-safety database built through ongoing campus audits.'
  ),
  ...bullet(
    'Channels',
    'Student organizations, dormitory and class group chats, campus Facebook groups, QR posters placed at cafeteria and vendor stalls, on-campus tabling and intercepts, student referrals, and direct vendor partnerships.'
  ),
  ...bullet(
    'Customer Segments',
    'Sorsogon State University (Bulan Campus) undergraduate students aged 18–25 living on or near campus with at least one self-identified dietary restriction (Vegetarian, Vegan, Gluten-Free, Lactose-Intolerant, Halal, or allergy-related) who do not cook all their meals and manage a ₱200–₱300/day food budget.'
  ),
  ...bullet(
    'Early Adopters',
    'In-segment students who recently skipped a meal, overspent, or repeated a limited option in the past two weeks due to dietary restrictions, along with dorm residents and student-organization leaders.'
  ),
  ...bullet(
    'Cost Structure',
    'Customer discovery interviews and incentives; meal guide design, printing, and QR signage; web application and database hosting; in-person vendor data collection and verification; and ongoing team data maintenance.'
  ),
  ...bullet(
    'Revenue Streams',
    'Not yet validated in the MVP. Post-validation options include keeping the directory free for students while exploring vendor featured listings/subscriptions, per-redemption commissions, or university and student-organization sponsorships/grants.'
  ),

  // Classic 5-column Lean Canvas Grid (matches StockBantay p. 15)
  p([text('TEAM: DOY  |  PROJECT: CAMPUS MEAL GUIDE  |  VERSION: 1', { bold: true, size: 17, color: BLACK })], {
    align: AlignmentType.RIGHT,
    pageBreakBefore: true,
    before: 0,
    after: 60,
    keepNext: true,
  }),
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      // Top Row (5 columns across; Problem/Existing, Solution/Key Metrics, UVP, Unfair/Channels, Segments/Early Adopters)
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: 20, type: WidthType.PERCENTAGE },
            margins: { top: 80, bottom: 80, left: 80, right: 80 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              bottom: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              left: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              right: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
            },
            children: [
              p([text('PROBLEM', { bold: true, size: 16, color: BLACK })], { before: 0, after: 40 }),
              p([text('1. Affordable restriction-safe options are hard to find.', { size: 15 })], { before: 0, after: 30, line: 220 }),
              p([text('2. Ingredient & safety info is unclear or untrusted.', { size: 15 })], { before: 0, after: 30, line: 220 }),
              p([text('3. Leads to skipped meals, overspending, or repeating unsafe/limited food.', { size: 15 })], { before: 0, after: 60, line: 220 }),
              p([text('EXISTING ALTERNATIVES', { bold: true, size: 15, color: BLACK })], { before: 40, after: 30 }),
              p([text('Asking vendors; trial-and-error; dorm cooking; rice & egg; skipping meals; convenience snacks.', { size: 15 })], { before: 0, after: 0, line: 220 }),
            ],
          }),
          new TableCell({
            width: { size: 20, type: WidthType.PERCENTAGE },
            margins: { top: 80, bottom: 80, left: 80, right: 80 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              bottom: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              left: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              right: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
            },
            children: [
              p([text('SOLUTION', { bold: true, size: 16, color: BLACK })], { before: 0, after: 40 }),
              p([text('Mobile-friendly campus meal directory filtered by diet and max price, displaying verified ingredients, allergens, and safety notes.', { size: 15 })], { before: 0, after: 70, line: 220 }),
              p([text('KEY METRICS', { bold: true, size: 15, color: BLACK })], { before: 40, after: 30 }),
              p([text('Verified stalls/meals; restriction & price filter usage; “I Chose This” purchase signals; repeat visits; reports resolved.', { size: 15 })], { before: 0, after: 0, line: 220 }),
            ],
          }),
          new TableCell({
            width: { size: 20, type: WidthType.PERCENTAGE },
            margins: { top: 80, bottom: 80, left: 80, right: 80 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              bottom: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              left: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              right: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
            },
            children: [
              p([text('UNIQUE VALUE PROPOSITION', { bold: true, size: 16, color: BLACK })], { before: 0, after: 40 }),
              p([text('Affordable campus meals you can actually trust for your dietary restriction — see price, verified ingredients, and dietary safety information before you buy.', { size: 16 })], { before: 0, after: 0, line: 230 }),
            ],
          }),
          new TableCell({
            width: { size: 20, type: WidthType.PERCENTAGE },
            margins: { top: 80, bottom: 80, left: 80, right: 80 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              bottom: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              left: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              right: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
            },
            children: [
              p([text('UNFAIR ADVANTAGE', { bold: true, size: 16, color: BLACK })], { before: 0, after: 40 }),
              p([text('Direct SSU student team access to dorm/org networks and campus stalls; long-term moat in proprietary verified local dietary-safety database.', { size: 15 })], { before: 0, after: 70, line: 220 }),
              p([text('CHANNELS', { bold: true, size: 15, color: BLACK })], { before: 40, after: 30 }),
              p([text('Student orgs, class/dorm GCs, campus FB groups, stall QR posters, campus intercepts, vendor partnerships.', { size: 15 })], { before: 0, after: 0, line: 220 }),
            ],
          }),
          new TableCell({
            width: { size: 20, type: WidthType.PERCENTAGE },
            margins: { top: 80, bottom: 80, left: 80, right: 80 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              bottom: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              left: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              right: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
            },
            children: [
              p([text('CUSTOMER SEGMENTS', { bold: true, size: 16, color: BLACK })], { before: 0, after: 40 }),
              p([text('SSU Bulan undergraduates (18–25) on ₱200–₱300/day with Vegetarian, Vegan, Gluten-Free, Lactose-Free, Halal, or Allergy needs.', { size: 15 })], { before: 0, after: 60, line: 220 }),
              p([text('EARLY ADOPTERS', { bold: true, size: 15, color: BLACK })], { before: 40, after: 30 }),
              p([text('In-segment students who skipped/overspent recently; dorm residents & org leaders.', { size: 15 })], { before: 0, after: 0, line: 220 }),
            ],
          }),
        ],
      }),
    ],
  }),
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            margins: { top: 80, bottom: 80, left: 90, right: 90 },
            borders: {
              top: NO_BORDER,
              bottom: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              left: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              right: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
            },
            children: [
              p([text('COST STRUCTURE', { bold: true, size: 16, color: BLACK })], { before: 0, after: 30 }),
              p([text('Customer discovery interviews; guide design, printing & QR signage; web/database hosting; vendor data verification; ongoing catalog maintenance.', { size: 15 })], { before: 0, after: 0, line: 220 }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            margins: { top: 80, bottom: 80, left: 90, right: 90 },
            borders: {
              top: NO_BORDER,
              bottom: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              left: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
              right: { style: BorderStyle.SINGLE, size: 6, color: BLACK },
            },
            children: [
              p([text('REVENUE STREAMS', { bold: true, size: 16, color: BLACK })], { before: 0, after: 30 }),
              p([text('Not yet validated. Potential post-validation options: free for students; vendor featured listings/subscriptions; redemption commission; university/org grants.', { size: 15 })], { before: 0, after: 0, line: 220 }),
            ],
          }),
        ],
      }),
    ],
  }),
  figureCaption('FIGURE 2. LEAN CANVAS'),
];

// ==============================================================================
// SECTION 5: ARCHITECTURAL VIEWS (5.1 - 5.11 matching StockBantay pp. 16-27)
// ==============================================================================
const archViewsChildren = [
  ...chapterDivider('sec_5', '5', 'Architectural Views'),
  p(
    'The eleven architectural views below specify the structure, boundaries, data model, state transitions, and deployment topology of the Campus Meal Guide MVP. Built as a concierge-style web directory around nine core features (M1–M9: browse meals, filter by dietary restriction, filter by maximum price, inspect verified ingredients/allergens/safety notes, submit accountless error reports, verifier sign-in, manage listings, verify/flag listings, and record anonymous “I Chose This” signals), the midterm blueprints planned a Next.js + PostgreSQL stack with Google Identity for admin login. The implemented full-stack system preserves every architectural boundary and domain rule while realizing them through a React 19 + Vite SPA, an Express REST API, a local-first SQLite repository synchronized with Supabase PostgreSQL, and allowlisted email/password verifier authentication.',
    { pageBreakBefore: true }
  ),

  sectionSubHeading('5.1 C4 System Context Diagram', { bookmarkId: 'sec_5_1' }),
  p(
    'The C4 System Context view defines the system boundaries of Campus Meal Guide and its interactions with two human actors and one external identity/cloud boundary. On the public side, a Student (Guest) with a dietary restriction accesses the guide without creating an account or signing in to discover affordable meals around SSU Bulan, inspect verified ingredients and safety notes, submit error reports, and tap “I Chose This.” On the administrative side, an Admin (Verifier) — an authorized Team Doy member who inspects campus food stalls in person — authenticates to create, edit, verify, flag, or archive listings and resolve student reports. Vendors act strictly as offline data sources in the MVP and have no self-service portal. Externally, the system interfaces with Supabase PostgreSQL for persistent cloud storage and an authentication boundary for verifier sign-in.'
  ),

  sectionSubHeading('5.2 C4 Container Diagram', { bookmarkId: 'sec_5_2' }),
  p(
    'The C4 Container view zooms inside the Campus Meal Guide software boundary to show three primary runtime containers communicating over HTTPS/HTTP JSON and SQL. First, the Browser Single-Page Application (React 19 + Vite + Tailwind CSS) renders student views (Home, Browse Meals, About, Meal Detail Modal, Report Modal) and the gated Admin Portal. Second, the Web & REST API Server (Node.js + Express in server.js) serves static/Vite frontend assets, handles /api/* public and /api/admin/* endpoints, enforces the VERIFIED visibility gate, validates inputs, hashes/verifies credentials, and executes status transitions. Third, the Persistence Layer combines local embedded SQLite (.data/campus_meal_guide.db) for synchronous low-latency reads/writes with managed cloud PostgreSQL (Supabase) over pooled TCP SQL or HTTPS REST.'
  ),

  sectionSubHeading('5.3 UML Use Case Diagram', { bookmarkId: 'sec_5_3' }),
  p(
    'The UML Use Case view separates guest capabilities from restricted administrative actions across nine primary use cases. Guest Students perform five unauthenticated use cases: (1) Browse Meals, (2) Filter Meals by dietary restriction and maximum price, (3) View Meal Details (ingredients, declared allergens, safety notice, and verification metadata), (4) Record Meal Choice (“I Chose This” / Undo), and (5) Report Meal Issue (generating a reference tracking code). Authorized Admins perform four protected use cases that include authentication: (6) Sign In as Verifier, (7) Manage Meal Listings and Campus Stalls (create, edit, archive, reopen, delete, upload photo), (8) Verify or Flag Meal Listings, and (9) Review Student Reports.'
  ),

  sectionSubHeading('5.4 UML Activity Diagram', { bookmarkId: 'sec_5_4' }),
  p(
    'The UML Activity view models the end-to-end operational workflow across three swimlanes: Admin, Campus Meal Guide System, and Student. An Admin inspects a vendor stall on campus, gathers price, ingredients, allergens, and safety notes, and enters a new listing in DRAFT status. Once verification prerequisites are satisfied, the Admin triggers verification, transitioning the meal to VERIFIED and publishing it to the public directory. A Student then opens the guide, sets dietary and price filters, views matching meals, and either taps “I Chose This” (recording an anonymous choice event) or submits a report if information appears inaccurate. Submitting a report generates a tracking code and places the issue in the Admin review queue, where the Admin inspects the stall again and either resolves/updates the listing or flags it (FLAGGED), immediately hiding it from students until corrected.'
  ),

  sectionSubHeading('5.5 UML Sequence Diagram', { bookmarkId: 'sec_5_5' }),
  p(
    'The UML Sequence view traces two critical security and data-integrity flows step by step: Administrator Sign-In and DRAFT-to-VERIFIED Meal Verification. During sign-in, the Admin enters credentials in the Verifier Sign In modal, which posts to /api/admin/auth/login. The Express API checks IP+email rate limits, verifies the email against the server allowlist (403 Forbidden if unlisted), validates the password hash via scrypt/bcryptjs (401 Unauthorized on mismatch), and issues a signed 12-hour HMAC-SHA256 Bearer token. During verification, clicking Verify sends POST /api/admin/meals/:id/verify with the Bearer token; the server validates the token (401 if missing/expired), queries current meal status, checks canTransitionStatus() and validateVerificationPrerequisites() (400 if not DRAFT/FLAGGED or missing ingredients/price/vendor), updates status to VERIFIED with verified_by_admin_id and verified_at, logs an immutable audit entry, triggers background Supabase sync, and returns 200 OK.'
  ),

  sectionSubHeading('5.6 UML Class Diagram', { bookmarkId: 'sec_5_6' }),
  p(
    'The UML Class view defines the core domain entities, their attributes, multiplicities, and enumerations. Admin (id, email, displayName, passwordHash, role) verifies zero-to-many Meals and reviews zero-to-many MealReports. Vendor / Stall (id, name, location, description, contactPhone) sells zero-to-many Meals. Meal (id, name, description, price, imageUrl, status, verificationNotes, safetyNotes, verifiedAt, isSampleSeed, createdAt, updatedAt, archivedAt) associates with one-to-many Ingredients, zero-to-many Allergens, zero-to-many DietaryRestrictions, zero-to-many MealChoices (id, mealId, dedupToken, createdAt), and zero-to-many MealReports (id, referenceCode, category, description, optionalContact, status, adminNotes, submittedAt, resolvedAt). Two enumerations govern lifecycle states: MealStatus (DRAFT, VERIFIED, FLAGGED, ARCHIVED) and ReportStatus (PENDING, UNDER_REVIEW, RESOLVED, DISMISSED).'
  ),

  sectionSubHeading('5.7 UML State Machine Diagram', { bookmarkId: 'sec_5_7' }),
  p(
    'The UML State Machine view governs the lifecycle of every Meal entity through four states implemented in src/db/state-machine.js. A newly created listing always starts in DRAFT and is invisible to students. When the verifier confirms ingredients, price, vendor, and dietary suitability, it transitions to VERIFIED and appears publicly. From VERIFIED, a listing can transition to FLAGGED (withdrawing it immediately from public search if an allergen/ingredient discrepancy is reported) or ARCHIVED. From FLAGGED, an admin either re-verifies it back to VERIFIED after correction or archives it to ARCHIVED. An ARCHIVED listing cannot jump directly to VERIFIED; it must first be reopened into DRAFT so safety prerequisites are explicitly re-checked.'
  ),

  sectionSubHeading('5.8 UML Package Diagram', { bookmarkId: 'sec_5_8' }),
  p(
    'The UML Package view organizes the codebase under src/ into cleanly decoupled dependency layers. Under src/components/, React views (HomePage, BrowseMealsPage, AboutPage, AdminPage, Navbar, Footer) and modals (MealDetailModal, ReportModal, AdminMealFormModal, AdminReportModal) communicate via HTTP JSON through src/utils/safeFetchJson.js. On the backend, server.js mounts src/api/routes-public.js and src/api/routes-admin.js together with src/api/auth.js. Route controllers depend downward on domain logic in src/db/state-machine.js and persistence modules in src/db/database.js, src/db/seed.js, src/db/supabase.js, and src/db/supabase-sync.js, preventing circular imports and isolating SQL logic from UI code.'
  ),

  sectionSubHeading('5.9 UML Component Diagram', { bookmarkId: 'sec_5_9' }),
  p(
    'The UML Component view breaks the Backend API container into cohesive functional modules and data adapters. The Public Catalog & Feedback component serves meal directory filtering, choice deduplication/undo, and report submission over /api/*. The Protected Admin & Verification component enforces Bearer token authentication, state-machine validation, multipart-safe image upload verification, and audit logging over /api/admin/*. Both components read and write synchronously through the SQLite Data Access component (better-sqlite3), while the Cloud Synchronization Adapter (supabase-sync.js) mirrors mutations asynchronously to Supabase PostgreSQL and restores cloud records on server startup.'
  ),

  sectionSubHeading('5.10 UML Deployment Diagram', { bookmarkId: 'sec_5_10' }),
  p(
    'The UML Deployment view maps software artifacts onto runtime execution nodes. Student and Admin web browsers on mobile phones or desktop computers connect over HTTPS (or HTTP on localhost:3000 during development) to the Node.js Application Server executing server.js, which serves both the compiled Vite React bundle (dist/) and Express REST endpoints alongside uploaded meal images in .data/uploads/. The Application Server connects locally to the embedded SQLite database (.data/campus_meal_guide.db) and communicates externally over SSL/TCP (port 5432/6543 via pg pool) and HTTPS REST to the Supabase PostgreSQL Database Host. Live production deployment is pending and left blank in Section 15.'
  ),

  sectionSubHeading('5.11 ERD', { bookmarkId: 'sec_5_11' }),
  p(
    'The Entity-Relationship Diagram (ERD) defines twelve normalized relational tables connected via foreign keys with cascading deletes where appropriate. Core entity tables are admins, vendors, meals, ingredients, allergens, dietary_restrictions, meal_reports, meal_choices, and admin_audit_logs. Three many-to-many junction tables — meal_ingredients (PK: meal_id, ingredient_id), meal_allergens (PK: meal_id, allergen_id), and meal_dietary_restrictions (PK: meal_id, dietary_id) — allow any meal to declare multiple verified ingredients, priority allergens, and dietary classifications without denormalized string lists. Sensitive fields such as admins.password_hash (salted scrypt/bcrypt hash only) and meal_reports.optional_contact are excluded from public API projections.'
  ),
];

// ==============================================================================
// SECTION 8: ARCHITECTURAL DESIGN PATTERNS (Matches StockBantay pp. 28-31)
// ==============================================================================
const designPatternsChildren = [
  ...chapterDivider('sec_8', '8', 'Architectural Design Patterns'),
  p(
    'This section describes the concrete architectural and software design patterns implemented in Campus Meal Guide. Each pattern traces directly to the Architectural Views in Section 5 and explains how the working system applies it in code today as well as how production deployment extends it. Table 1 at the end of the section summarizes all patterns side by side.',
    { pageBreakBefore: true }
  ),

  sectionSubHeading('8.1 Client–Server over HTTPS and JSON'),
  p(
    'The C4 Container Diagram (5.2) separates the Browser SPA, the Express REST API Server, and the Database. In the implemented system, React components under src/components/ communicate with server.js over /api/* using JSON payloads via safeFetchJson.js, while local development runs on localhost:3000 and cloud hosting terminates TLS over HTTPS. Separating client rendering from server routes allows UI pages to evolve without altering verification rules or SQL queries.'
  ),

  sectionSubHeading('8.2 Layered Architecture'),
  p(
    'The Package Diagram (5.8) divides source code into presentation (src/components/), API control and security (src/api/), domain state rules (src/db/state-machine.js), and data persistence (src/db/database.js, src/db/supabase-sync.js). Presentation components never issue SQL queries or store secrets, and route handlers delegate state validation and data hydration to shared database helpers such as getMealDetails().'
  ),

  sectionSubHeading('8.3 Local-First Repository & Dual-Database Mirroring'),
  p(
    'The Component Diagram (5.9) separates data access from business logic. Reads and writes execute synchronously against embedded SQLite via better-sqlite3 for instant response times on campus mobile connections, while triggerBackgroundSupabaseSync() mirrors mutations asynchronously to Supabase PostgreSQL. Crucially, on server startup, restoreFromSupabaseToLocal() pulls remote Supabase records into local SQLite before any background sync runs, and routine syncs omit destructive remote pruning unless an admin explicitly triggers seed reset — guaranteeing that container restarts never erase admin-added menus.'
  ),

  sectionSubHeading('8.4 Role-Based Access Control and Token-Based Authentication'),
  p(
    'The Use Case Diagram (5.3) and Sequence Diagram (5.5) isolate guest browsing from protected verifier mutations. In src/api/auth.js, access to /api/admin/* is restricted to the allowlisted system verifier (PRIMARY_ADMIN_EMAIL). Successful sign-in via POST /api/admin/auth/login returns a 12-hour HMAC-SHA256 signed Bearer token stored strictly in React memory (never persisted to localStorage). Protected routes enforce authMiddleware, returning 401 Unauthorized for missing/expired tokens, 403 Forbidden for non-allowlisted emails, and revoking tokens server-side on logout.'
  ),

  sectionSubHeading('8.5 Finite State Machine (FSM) and Public Visibility Gate'),
  p(
    'The State Machine Diagram (5.7) enforces four lifecycle states — DRAFT, VERIFIED, FLAGGED, and ARCHIVED — inside src/db/state-machine.js. Every status transition calls canTransitionStatus(current, target), and transitioning to VERIFIED requires validateVerificationPrerequisites() (non-empty name, non-negative price, valid vendor, >= 1 ingredient, dietary review, and verifier admin ID). Simultaneously, every public query in routes-public.js hard-codes WHERE m.status = \'VERIFIED\' so unverified or flagged meals can never leak to students.'
  ),

  sectionSubHeading('8.6 Single-Page App with Reactive State Synchronization'),
  p(
    'The React root in src/App.jsx manages tab navigation (Home, Browse, About, Admin), active modals (MealDetailModal, ReportModal, Sign-In), and shared student choice state (chosenMealIds and mealChoiceCounts) in reactive state. When a student taps “I Chose This” or “Chosen · Undo” inside a card or modal, state synchronizes immediately across Home, Browse Meals, and Meal Detail views without reloading the page.'
  ),

  sectionSubHeading('8.7 Immutable Administrative Audit Trail & Session Deduplication'),
  p(
    'Every administrative mutation — CREATE_MEAL, UPDATE_MEAL, VERIFY_MEAL, FLAG_MEAL, ARCHIVE_MEAL, REOPEN_MEAL, DELETE_MEAL, CREATE_VENDOR, UPDATE_VENDOR, DELETE_VENDOR, UPDATE_REPORT, RESOLVE_REPORT, and UPLOAD_MEAL_PHOTO — calls logAdminAction() to append an immutable JSON audit record to admin_audit_logs attributed to the signed-in verifier email. On the guest side, an anonymous cmg_student_token stored in localStorage deduplicates “I Chose This” counts per browser session while supporting Undo without requiring student accounts.'
  ),

  sectionSubHeading('8.8 Security Patterns in the MVP'),
  p(
    'Passwords are hashed with per-user 16-byte random salts using crypto.scryptSync (and verified in constant time alongside bcrypt hashes via crypto.timingSafeEqual). Authentication endpoints enforce IP-plus-email rate limiting (20 attempts per 5 minutes), while public choice and report endpoints enforce per-IP rate limits (30/min and 10/min). Meal image uploads verify binary magic bytes (JPEG, PNG, WebP, GIF up to 5 MB) with path-traversal confinement into .data/uploads/, and all SQL queries use strict parameterization with LIKE-wildcard escaping.'
  ),

  tableTitle('TABLE 1. DESIGN PATTERNS AT A GLANCE'),
  makeTable(
    ['Pattern', 'Midterm source', 'In the MVP', 'Target / Production design'],
    [
      [
        'Client–Server over HTTPS and JSON',
        '5.2',
        'React SPA calls Express /api/* over HTTP on localhost:3000 with JSON.',
        'Same API contract served behind managed HTTPS TLS.',
      ],
      [
        'Layered Architecture',
        '5.8',
        'src/components/ (UI), src/api/ (REST + auth), src/db/ (state machine + SQL).',
        'Preserved modular layers with horizontal API scaling.',
      ],
      [
        'Repository & Dual-DB Mirror',
        '5.8, 5.9',
        'Synchronous SQLite (better-sqlite3) + background Supabase sync & startup restore.',
        'Managed Supabase PostgreSQL as primary source of truth with RLS.',
      ],
      [
        'Allowlist RBAC & HMAC Bearer Auth',
        '5.3, 5.5, 5.6',
        'Server allowlist + scrypt/bcrypt + 12h HMAC-SHA256 Bearer token in memory.',
        'Optional multi-verifier RBAC or Google OIDC with allowlist.',
      ],
      [
        'Finite State Machine & Visibility Gate',
        '5.4, 5.7',
        'DRAFT/VERIFIED/FLAGGED/ARCHIVED FSM + strict WHERE status = \'VERIFIED\'.',
        'Same FSM enforced at both REST API and PostgreSQL RLS layers.',
      ],
      [
        'Reactive SPA State Sync',
        '5.2',
        'Root React state synchronizes tabs, modals, and “I Chose This” counts.',
        'Same SPA architecture with optional service worker caching.',
      ],
      [
        'Immutable Audit & Session Dedup',
        '5.6, 5.11',
        'admin_audit_logs for verifier traceability; tok_* deduplication for choices.',
        'Archived audit logs exported to cold compliance storage.',
      ],
      [
        'Upload Magic-Byte & Rate Limiting',
        '5.5, 5.10',
        'Magic-byte inspection for 5 MB images; IP rate limiting; parameterized SQL.',
        'Managed object storage (Supabase Storage) + WAF rate limits.',
      ],
    ],
    [24, 12, 34, 30],
    { boldFirstCol: true, fontSize: 17 }
  ),
];

// ==============================================================================
// SECTION 9: APP UI DESIGN (Matches StockBantay pp. 32-36 + Embedded Screenshots)
// ==============================================================================
const uiDesignChildren = [
  ...chapterDivider('sec_9', '9', 'APP UI Design'),
  p(
    'The Lean Canvas value proposition is to give SSU Bulan students affordable campus meals they can actually trust for their dietary restrictions before buying. For this reason, the Home screen opens immediately into the student directory experience — pairing an instant keyword search bar and six one-tap dietary chips with a live grid of newly verified campus meals (“Popular Verified Student Choices”), ensuring every meal added and verified by an administrator appears prominently on Home as well as Browse Meals.',
    { pageBreakBefore: true }
  ),

  sectionSubHeading('9.1 Design Approach'),
  p(
    'The visual design uses a warm, high-contrast academic palette in Tailwind CSS: Primary Trust Green (#047857, hover #065F46, soft tint #EAF7F0 achieving >= 5.48:1 contrast with white text), warm neutral stone canvas (#F8F9F8), crisp white card surfaces (#FFFFFF), amber allergen alert banners (#FEF3C7 / #78350F), and accessible crimson report actions (#B91C1C). Typography pairs Plus Jakarta Sans for readable 16px descriptions with JetBrains Mono for reference codes (RPT-2026-XXXX) and audit logs. All interactive buttons, filter chips, and toggles enforce WCAG 2.2 AA minimum 44x44 pixel touch targets, with a sticky desktop navbar and a thumb-friendly fixed mobile bottom navigation bar.'
  ),

  sectionSubHeading('9.2 Use Cases and Their Screens'),
  p(
    'Every use case from the UML Use Case Diagram (5.3) maps to dedicated screens and modals in the live React application. Table 2 links each use case to its screens, authorized role, and matching workflow step in the Activity Diagram (5.4).'
  ),

  tableTitle('TABLE 2. USE CASES AND SCREENS'),
  makeTable(
    ['Use case (5.3)', 'Screen / Modal', 'Who', 'Activity step (5.4)'],
    [
      ['Browse Meals', 'HomePage, BrowseMealsPage, MealCard', 'Student (Guest)', 'Open the guide & view verified listings'],
      ['Filter Meals', 'Home Quick Chips, BrowseMealsPage Filter Bar (Diet, Max Price, Sort, Search)', 'Student (Guest)', 'Set diet and maximum price filters'],
      ['View Meal Details', 'MealDetailModal (Ingredients, Allergens, Safety Notes, Audit Date)', 'Student (Guest)', 'Open meal details & verify diet suitability'],
      ['Record Meal Choice', 'MealCard & MealDetailModal (“I Chose This (N)” / “Chosen · Undo”)', 'Student (Guest)', 'Tap “I Chose This” / update anonymous count'],
      ['Report Meal Issue', 'ReportModal (6 categories, description, optional contact, RPT code)', 'Student (Guest)', 'Submit report -> status PENDING'],
      ['Sign In as Verifier', 'SSU Verifier Sign In Modal (App.jsx) with first-run Setup detection', 'Admin (Verifier)', 'Authenticate allowlisted verifier session'],
      ['Manage Meal Listings & Stalls', 'AdminPage (Meal Listings tab), AdminMealFormModal (with Safety Notes & Photo Upload)', 'Admin (Verifier)', 'Collect stall details & enter/edit DRAFT listing'],
      ['Verify / Flag / Archive Meals', 'AdminPage Action Controls (Verify, Flag, Archive, Reopen, Delete)', 'Admin (Verifier)', 'Confirm vendor details & publish VERIFIED or FLAGGED'],
      ['Review Student Reports', 'AdminPage (Student Reports tab), AdminReportModal, Audit Trail tab', 'Admin (Verifier)', 'Review report, update status, optional Auto-Flag'],
    ],
    [22, 36, 16, 26],
    { boldFirstCol: true, fontSize: 17 }
  ),

  spacer(80),
  sectionSubHeading('9.3 Built Screens and UI Components'),
  p(
    'Each interface screen and modal was implemented as modular React components under src/components/. Table 3 lists every built component and its exact functionality in the live application.'
  ),

  tableTitle('TABLE 3. BUILT SCREENS AND MODALS'),
  makeTable(
    ['Component File', 'Screen / Modal', 'Implemented Features'],
    [
      ['Navbar.jsx & Footer.jsx', 'Global Navigation & Footer', 'Desktop header, 3/4-tab mobile bottom nav, displays signed-in verifier email, quick jump links, and medical disclaimer.'],
      ['HomePage.jsx & VerificationExplainer.jsx', 'Home Page', 'Hero search bar + “Find Your Meal” CTA, 6 Quick Dietary Access chips, newest verified meals grid (limit=50), 3-step verification guide.'],
      ['BrowseMealsPage.jsx & MealCard.jsx', 'SSU Bulan Meal Directory', 'Multi-select dietary filters, ₱ max-price presets (Any, <= ₱35, <= ₱50, <= ₱75, <= ₱100), 5 sort modes, paginated 3-column MealCards.'],
      ['MealDetailModal.jsx', 'Meal Detail Modal', '4:3 photo banner, ingredients grid, amber Declared Allergens alert, Audit & Verification Record (Verification Notes + dedicated Safety Notice), “I Chose This / Undo” & Report buttons.'],
      ['ReportModal.jsx', 'Report Inaccurate Info Modal', '6 issue categories, 8–1000 char description validation, optional contact, instant RPT-2026-XXXX confirmation view.'],
      ['AboutPage.jsx', 'About & Verification Page', 'Team Doy problem discovery story, MVP boundaries, 4-point stall inspection checklist, and flagging policy.'],
      ['App.jsx (Sign-In Modal)', 'SSU Verifier Sign In Modal', 'Centered 440px dialog, uppercase labels, 44px password reveal toggle, first-run owner setup handling, inline alert banner.'],
      ['AdminPage.jsx, AdminMealFormModal.jsx, AdminReportModal.jsx', 'Admin & Verifier Dashboard', '4 tabs: Overview (7 KPIs + 2 Recharts bar charts), Meal Listings (Add/Edit with dedicated Safety Notes, 8 Allergen checkboxes, Photo upload, inline Stall creator), Student Reports triage, and Audit Trail.'],
    ],
    [24, 24, 52],
    { boldFirstCol: true, fontSize: 17 }
  ),

  spacer(80),
  sectionSubHeading('9.4 User Flow'),
  p(
    'A typical student session starts on the Home screen, where the student taps a Quick Dietary chip (such as Vegan or Halal) or searches by keyword to open Browse Meals, optionally narrows results by maximum price (for example, <= ₱50), and selects a MealCard to inspect verified ingredients, declared allergens, and Safety Notes in the Meal Detail Modal. If the meal fits their diet, they tap “I Chose This” (or “Chosen · Undo” to reverse an accidental tap); if they notice an error at a stall, they click “Report” to receive an RPT-2026-XXXX confirmation code. For an authorized verifier, a session starts at Verifier Sign In, opens the Admin Dashboard Overview, proceeds to Meal Listings to add or edit a dish (including dedicated Safety Notes and Verification Notes) or click Verify, and concludes with reviewing Student Reports and signing out.'
  ),

  sectionSubHeading('9.5 Screenshots', { pageBreakBefore: true }),
  p(
    'The figures below capture the implemented Campus Meal Guide screens across both the public student experience and the restricted SSU Bulan Admin & Verifier Portal.'
  ),

  embeddedScreenshot('image_c49c5067.png', 400),
  figureCaption('FIGURE 3. STUDENT HOME SCREEN AND VERIFICATION OVERVIEW'),

  embeddedScreenshot('image_a26de1af.png', 430),
  figureCaption('FIGURE 4. BROWSE MEALS DIRECTORY AND MEAL DETAIL MODAL'),

  embeddedScreenshot('image_12d7eeb6.png', 360),
  figureCaption('FIGURE 5. ACCOUNTLESS STUDENT REPORT MODAL'),

  embeddedScreenshot('image_c6eae899.png', 460),
  figureCaption('FIGURE 6. ADMIN DASHBOARD OVERVIEW AND ANALYTICS CHARTS'),

  embeddedScreenshot('image_da44a7b4.png', 480),
  figureCaption('FIGURE 7. ADMIN MEAL LISTINGS TABLE AND STATUS WORKFLOW'),

  embeddedScreenshot('image_2e791c14.png', 490),
  figureCaption('FIGURE 8. STUDENT REPORTS TRIAGE, REVIEW MODAL, AND AUDIT TRAIL'),
];

// ==============================================================================
// SECTION 10: TECH STACK (Matches StockBantay pp. 37-39)
// ==============================================================================
const techStackChildren = [
  ...chapterDivider('sec_10', '10', 'Tech Stack'),
  p(
    'While the midterm Container Diagram (5.2) initially assumed Next.js, Google Identity, and a standalone PostgreSQL server, the implemented Campus Meal Guide MVP uses a unified Node.js + Express + Vite + React 19 architecture backed by local-first SQLite and managed Supabase PostgreSQL synchronization. Table 4 compares the midterm plan, the built MVP stack verified against package.json, and the production cloud target.',
    { pageBreakBefore: true }
  ),

  tableTitle('TABLE 4. PLANNED, BUILT, AND PRODUCTION TECH STACK'),
  makeTable(
    ['Layer', 'Planned in Section 5', 'Built in the MVP (package.json)', 'Production / Cloud Target'],
    [
      ['Web Application (UI)', 'Next.js and React (5.2)', 'React 19.0.1 + React DOM 19.0.1 bundled with Vite 8.3.0', 'Same React SPA served from Express dist/ bundle'],
      ['Styling & Icons', 'Tailwind CSS (implied)', 'Tailwind CSS 4.3.3 (@tailwindcss/vite), Lucide React 0.546.0, Motion 12.23.24', 'Same'],
      ['Data Visualization', 'None stated', 'Recharts 3.10.1 (Dietary Distribution & Top Chosen Meals)', 'Same'],
      ['API Application', 'Next.js Route Handlers (5.2)', 'Node.js (ESM) + Express 4.21.2 (server.js, routes-public.js, routes-admin.js)', 'Same Express REST API on managed Node host'],
      ['Local Database', 'None stated', 'SQLite via better-sqlite3 13.0.3 (.data/campus_meal_guide.db)', 'Local cache / embedded fallback if cloud unavailable'],
      ['Cloud Database', 'PostgreSQL (5.2, 5.11)', 'Supabase PostgreSQL (@supabase/supabase-js 2.118.0 + pg 8.23.1) with RLS', 'Primary managed Supabase PostgreSQL instance'],
      ['Security & Auth', 'Google Identity OIDC (5.5)', 'scrypt + bcryptjs 3.0.3 + HMAC-SHA256 Bearer tokens + server allowlist', 'Optional Google OIDC layered onto allowlist'],
      ['Media Uploads', 'None stated', 'Local disk storage (.data/uploads) with magic-byte verification (5 MB max)', 'Supabase Storage bucket or persistent volume'],
      ['Version Control & CI', 'None stated', 'Git, GitHub, npm run build / lint / node --test', 'GitHub Actions automated CI + Render / Cloud Run CD'],
    ],
    [18, 22, 34, 26],
    { boldFirstCol: true, fontSize: 17 }
  ),

  spacer(80),
  sectionSubHeading('10.1 Why the Stack Differs'),
  p(
    'Adopting React 19 + Vite inside a single Node.js + Express process (server.js) eliminated framework coupling and allowed the team to run both the SPA frontend and REST API on a single port (3000) with zero external daemon dependencies during development. Using embedded SQLite as the synchronous repository while mirroring and restoring against Supabase PostgreSQL ensures instant response times in local testing while guaranteeing cloud persistence across container restarts — preserving all eleven architectural contracts from Section 5.'
  ),

  sectionSubHeading('10.2 Hosting and Tools'),
  p(
    'During development, server.js mounts Vite in middleware mode (NODE_ENV !== "production") and serves optimized static files from dist/ in production mode. User-uploaded dish photos are validated by binary signature and served cleanly at /assets/uploads/. Because ephemeral container filesystems can reset between deployments, server.js executes restoreFromSupabaseToLocal() on startup whenever Supabase environment variables are configured, automatically restoring all admin-added meals, stalls, choices, reports, and audit records into SQLite.'
  ),
];

// ==============================================================================
// SECTION 11: DATABASE SCHEMA (Matches StockBantay pp. 40-44)
// ==============================================================================
const SUPABASE_SCHEMA_SQL = `-- Campus Meal Guide — PostgreSQL / Supabase Schema (docs/supabase_setup.sql)
CREATE TYPE meal_status AS ENUM ('DRAFT', 'VERIFIED', 'FLAGGED', 'ARCHIVED');
CREATE TYPE report_status AS ENUM ('PENDING', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED');

CREATE TABLE public.admins (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    google_subject_id TEXT UNIQUE,
    email TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    password_hash TEXT,
    role TEXT NOT NULL DEFAULT 'verifier',
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE public.vendors (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name TEXT NOT NULL,
    location TEXT NOT NULL,
    description TEXT,
    contact_phone TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE public.meals (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    vendor_id TEXT NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    image_url TEXT,
    status meal_status NOT NULL DEFAULT 'DRAFT',
    verification_notes TEXT,
    verified_by_admin_id TEXT REFERENCES public.admins(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ,
    safety_notes TEXT,
    is_sample_seed SMALLINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    archived_at TIMESTAMPTZ
);

CREATE TABLE public.ingredients (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name TEXT UNIQUE NOT NULL
);

CREATE TABLE public.meal_ingredients (
    meal_id TEXT NOT NULL REFERENCES public.meals(id) ON DELETE CASCADE,
    ingredient_id TEXT NOT NULL REFERENCES public.ingredients(id) ON DELETE CASCADE,
    is_key_ingredient SMALLINT DEFAULT 0,
    PRIMARY KEY (meal_id, ingredient_id)
);

CREATE TABLE public.allergens (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name TEXT UNIQUE NOT NULL,
    description TEXT
);

CREATE TABLE public.meal_allergens (
    meal_id TEXT NOT NULL REFERENCES public.meals(id) ON DELETE CASCADE,
    allergen_id TEXT NOT NULL REFERENCES public.allergens(id) ON DELETE CASCADE,
    severity TEXT DEFAULT 'CONTAINS',
    PRIMARY KEY (meal_id, allergen_id)
);

CREATE TABLE public.dietary_restrictions (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name TEXT UNIQUE NOT NULL,
    description TEXT
);

CREATE TABLE public.meal_dietary_restrictions (
    meal_id TEXT NOT NULL REFERENCES public.meals(id) ON DELETE CASCADE,
    dietary_id TEXT NOT NULL REFERENCES public.dietary_restrictions(id) ON DELETE CASCADE,
    verified_by_admin_id TEXT REFERENCES public.admins(id) ON DELETE SET NULL,
    review_notes TEXT,
    is_verified SMALLINT NOT NULL DEFAULT 1,
    PRIMARY KEY (meal_id, dietary_id)
);

CREATE TABLE public.meal_reports (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    reference_code TEXT UNIQUE NOT NULL,
    meal_id TEXT NOT NULL REFERENCES public.meals(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    optional_contact TEXT,
    status report_status NOT NULL DEFAULT 'PENDING',
    admin_notes TEXT,
    resolved_by_admin_id TEXT REFERENCES public.admins(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    submitted_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE public.meal_choices (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    meal_id TEXT NOT NULL REFERENCES public.meals(id) ON DELETE CASCADE,
    dedup_token TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE public.admin_audit_logs (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    admin_id TEXT NOT NULL,
    admin_email TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    change_details JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);`;

const databaseSchemaChildren = [
  ...chapterDivider('sec_11', '11', 'Database Schema'),
  p(
    'The schema of record for Campus Meal Guide extends the midterm ERD (5.11) into twelve normalized relational tables and two enumerations implemented identically across embedded SQLite (src/db/database.js) and Supabase PostgreSQL (docs/supabase_setup.sql). Row Level Security (RLS) policies in Supabase additionally enforce public read access only where status = \'VERIFIED\'.',
    { pageBreakBefore: true }
  ),

  sectionSubHeading('11.1 SQL Schema'),
  codeBox(SUPABASE_SCHEMA_SQL),
  figureCaption('FIGURE 9. POSTGRESQL / SUPABASE SCHEMA (docs/supabase_setup.sql)'),

  sectionSubHeading('11.2 Relationships and Verification Rules'),
  p(
    'Every meal belongs to one campus stall (vendors.id) via ON DELETE CASCADE and optionally references the verifying administrator (admins.id) via ON DELETE SET NULL. Three composite-key junction tables (meal_ingredients, meal_allergens, meal_dietary_restrictions) eliminate comma-separated text lists and enable exact SQL EXISTS filtering by dietary restriction. The is_sample_seed flag (0 for verifier-created campus menus, 1 for initial demonstration records) distinguishes real pilot listings from seed records without affecting public visibility. A meal can enter VERIFIED status only after passing canTransitionStatus() and validateVerificationPrerequisites(), and any verified meal flagged via student report review immediately transitions to FLAGGED, withdrawing it from public queries.'
  ),

  sectionSubHeading('11.3 How SQLite and Supabase Store the Same Model'),
  p(
    'Table 5 maps each logical ERD entity across the synchronous SQLite repository (camelCase column names) and the Supabase PostgreSQL cloud mirror (snake_case column names synchronized by src/db/supabase-sync.js).'
  ),

  tableTitle('TABLE 5. ERD TABLES AND DUAL-DATABASE IMPLEMENTATION'),
  makeTable(
    ['Table Name', 'SQLite (src/db/database.js)', 'Supabase PostgreSQL (docs/supabase_setup.sql)', 'Sync & Retention Behavior'],
    [
      ['admins', 'id, email, displayName, passwordHash, role, createdAt, updatedAt', 'id, google_subject_id, email, display_name, password_hash, role, created_at, updated_at', 'Single allowlisted owner; legacy plaintext hashes scrubbed.'],
      ['vendors', 'id, name, location, description, contactPhone, createdAt, updatedAt', 'id, name, location, description, contact_phone, created_at, updated_at', 'Upserted & restored on startup; delete blocked if meals linked.'],
      ['meals', 'id, vendorId, name, description, price, imageUrl, status, verificationNotes, safetyNotes, isSampleSeed, verifiedAt, archivedAt', 'Same columns in snake_case + meal_status ENUM + CHECK(price >= 0)', 'Restored on startup via restoreFromSupabaseToLocal(); never pruned unless admin runs seed-reset.'],
      ['ingredients / meal_ingredients', 'ingredients(id, name); meal_ingredients(mealId, ingredientId, isKeyIngredient)', 'public.ingredients + public.meal_ingredients', 'Deduplicated by lowercase ingredient name across syncs.'],
      ['allergens / meal_allergens', 'allergens(id, name, description); meal_allergens(mealId, allergenId, severity)', 'public.allergens + public.meal_allergens', '8 standard priority allergens seeded; CONTAINS severity.'],
      ['dietary_restrictions / meal_dietary_restrictions', 'dietary_restrictions + meal_dietary_restrictions(..., isVerified)', 'public.dietary_restrictions + public.meal_dietary_restrictions', '6 strict classifications (Halal, Vegan, Vegetarian, Gluten-Free, Lactose-Free, Nut-Free).'],
      ['meal_reports', 'id, referenceCode, mealId, category, description, optionalContact, status, adminNotes, resolvedByAdminId, resolvedAt, submittedAt', 'Same columns + report_status ENUM', 'Public INSERT allowed; admin PATCH updates status & optional auto-flag.'],
      ['meal_choices', 'id, mealId, dedupToken, createdAt', 'public.meal_choices(id, meal_id, dedup_token, created_at)', 'Anonymous tok_* deduplication; supports POST choose & DELETE unchoose.'],
      ['admin_audit_logs', 'id, adminId, adminEmail, action, entityType, entityId, changeDetails, createdAt', 'Same columns with JSONB change_details', 'Immutable traceability log pushed and restored with meals.'],
    ],
    [18, 28, 28, 26],
    { boldFirstCol: true, monoCols: [0], fontSize: 16 }
  ),

  spacer(80),
  sectionSubHeading('11.4 Differences Between Midterm Diagrams and Implemented Schema'),
  p(
    'In the midterm Class Diagram (5.6) and draft ERD (5.11), several attributes were intentionally streamlined or refined during full-stack implementation to support real campus operations. First, the midterm ReportStatus enumeration defined three states (OPEN, RESOLVED, DISMISSED); the implemented schema formalizes a four-state triage workflow (PENDING, UNDER_REVIEW, RESOLVED, DISMISSED) so verifiers can distinguish brand-new student flags from reports actively being checked at a stall. Second, the meals table adds dedicated safety_notes (displayed explicitly in MealDetailModal and editable in AdminMealFormModal), verification_notes, and is_sample_seed (0 vs 1) to separate live vendor entries from sample data. Third, meal_choices replaces raw session hashes with a non-PII browser deduplication token (dedup_token) enabling both “I Chose This” and “Undo” actions without student login. Finally, admin_audit_logs was added as a twelfth table to give SSU Bulan verifiers a tamper-evident change history. The SQL schema in Figure 9 is therefore the authoritative schema of record.'
  ),
];

// ==============================================================================
// SECTION 12: API ENDPOINTS (Matches StockBantay pp. 45-47)
// ==============================================================================
const apiEndpointsChildren = [
  ...chapterDivider('sec_12', '12', 'API Endpoints'),
  p(
    'Every endpoint in the Campus Meal Guide REST API accepts and returns JSON (except binary image upload and static upload serving). Public directory and feedback endpoints are mounted under /api (src/api/routes-public.js), while all administrative endpoints are mounted under /api/admin (src/api/routes-admin.js) and require the header Authorization: Bearer <token> once authenticated. Each endpoint traces back to the Use Case Diagram (5.3) and State Machine (5.7).',
    { pageBreakBefore: true }
  ),

  sectionSubHeading('12.1 Endpoint List'),
  p(
    'Table 6 documents all 25 implemented REST routes across public student operations, verifier authentication, listing lifecycle management, report resolution, and Supabase synchronization.'
  ),

  tableTitle('TABLE 6. API ENDPOINTS'),
  makeTable(
    ['Method', 'Endpoint', 'Who', 'Use case (5.3)', 'Body and result'],
    [
      ['GET', '/api/meals', 'Public', 'Browse & Filter Meals', 'Query: search, dietary, maxPrice, sort, page, limit. 200 with paginated VERIFIED meals only. 400 on invalid types.'],
      ['GET', '/api/meals/:id', 'Public', 'View Meal Details', '200 with full ingredients, allergens, dietary tags, safetyNotes, verificationNotes. 404 if non-VERIFIED or missing.'],
      ['GET', '/api/choices', 'Public', 'Record Meal Choice', 'Query/Header: token / X-Student-Token. 200 with chosenMealIds[] for active browser session.'],
      ['POST', '/api/meals/:id/choices', 'Public', 'Record Meal Choice', 'Body/Header: dedupToken / X-Student-Token. 201 (or 200 if already recorded) with updated choiceCount. 429 rate-limited (30/min).'],
      ['DELETE', '/api/meals/:id/choices', 'Public', 'Unchoose Meal', 'Query/Header/Body: token. Removes matching session choice on VERIFIED meal; 200 with updated choiceCount.'],
      ['POST', '/api/meals/:id/reports', 'Public', 'Report Meal Issue', 'Body: category, description (8–1000 chars), optionalContact. 201 with generated RPT-2026-XXXX code. 429 limit (10/min).'],
      ['GET', '/api/dietary-restrictions', 'Public', 'Filter Meals', '200 with supported dietary classifications.'],
      ['GET', '/api/allergens', 'Public', 'View Meal Details', '200 with priority allergen definitions.'],
      ['GET', '/api/vendors', 'Public', 'Browse Meals', '200 with campus stalls and locations.'],
      ['GET', '/api/system/deployment-info', 'Public', 'Deployment Metadata', '200 with active persistence mode (supabase_pool / supabase_api / local_sqlite_fallback).'],
      ['GET', '/api/admin/auth/status', 'Public', 'Sign In (First Run)', '200 with { requiresSetup, envPasscodeConfigured } (never exposes secrets).'],
      ['POST', '/api/admin/auth/setup', 'Allowlisted Owner', 'Sign In (First Run)', 'Body: email, password (>=8 chars). One-time owner password claim; 201 with HMAC Bearer token.'],
      ['POST', '/api/admin/auth/login', 'Allowlisted Owner', 'Sign In as Verifier', 'Body: email, password. 200 with HMAC Bearer token; 401 wrong password; 403 unlisted email; 429 after 20 tries/5m.'],
      ['GET', '/api/admin/auth/me', 'Admin', 'Sign In as Verifier', 'Validates Bearer token; 200 with { authenticated, user }.'],
      ['POST', '/api/admin/auth/logout', 'Admin', 'Sign Out', 'Revokes token jti in server revocation set; 200 { success: true }.'],
      ['GET', '/api/admin/dashboard', 'Admin', 'View Analytics', '200 with 7 KPI metrics + Recharts dietaryDistribution & topChosenMeals.'],
      ['GET / POST / PATCH / DELETE', '/api/admin/vendors (/:id)', 'Admin', 'Manage Stalls', 'CRUD for campus stalls; 409 on duplicate stall name; 400 DELETE if meals still linked.'],
      ['GET', '/api/admin/meals (/:id)', 'Admin', 'Manage Meal Listings', 'Query: status, search, vendorId. 200 with all statuses (DRAFT, VERIFIED, FLAGGED, ARCHIVED).'],
      ['POST', '/api/admin/uploads/meal-photo', 'Admin', 'Manage Meal Listings', 'Raw image body (<= 5 MB); validates magic bytes (JPG/PNG/WebP/GIF); 201 with /assets/uploads/* URL; 413 if > 5 MB.'],
      ['POST / PATCH', '/api/admin/meals (/:id)', 'Admin', 'Manage Meal Listings', 'Creates DRAFT meal or updates fields (name, price, vendorId, ingredients, allergens, dietary, safetyNotes, verificationNotes).'],
      ['POST', '/api/admin/meals/:id/verify', 'Admin', 'Verify Meal Listing', 'Body: optional notes. Checks FSM & prerequisites; sets status=VERIFIED & logs audit; 400 if incomplete.'],
      ['POST', '/api/admin/meals/:id/flag', 'Admin', 'Flag Meal Listing', 'Body: reason (required). Sets status=FLAGGED and immediately hides from public directory.'],
      ['POST / POST / DELETE', '/api/admin/meals/:id/archive | reopen | delete', 'Admin', 'Lifecycle & Cleanup', 'Transitions VERIFIED/FLAGGED -> ARCHIVED, ARCHIVED -> DRAFT, or permanently deletes listing.'],
      ['GET / PATCH', '/api/admin/reports (/:id)', 'Admin', 'Review Reports', 'Lists reports or updates status/adminNotes; optional flagMeal=true auto-flags target meal.'],
      ['GET / POST', '/api/admin/audit-logs | seed-reset | supabase-status | supabase-sync', 'Admin', 'Audit & Cloud Sync', 'Fetches 100 latest audit logs, resets sample seed, checks Supabase, or triggers manual sync.'],
    ],
    [13, 25, 12, 16, 34],
    { boldFirstCol: true, monoCols: [1], fontSize: 16 }
  ),

  spacer(80),
  sectionSubHeading('12.2 Status Codes'),
  p(
    'The API uses nine HTTP status codes consistently across controllers: 200 OK for successful reads and updates, 201 Created for new meals, stalls, uploads, reports, choices, and initial setup, 400 Bad Request for malformed IDs, invalid state transitions, or incomplete verification prerequisites, 401 Unauthorized for missing/expired tokens or wrong passwords, 403 Forbidden for non-allowlisted emails, 404 Not Found when a resource does not exist or a non-VERIFIED meal is requested publicly, 409 Conflict for duplicate vendor names, 413 Payload Too Large when uploads exceed 5 MB, 429 Too Many Requests when IP rate limits trigger, and 500 Internal Server Error for unhandled server exceptions (without stack-trace leakage).'
  ),
];

// ==============================================================================
// SECTION 13: TESTING METHODS (Omitted per user instruction)
// ==============================================================================
const testingChildren = [
  ...chapterDivider('sec_13', '13', 'Testing Methods'),
  p(
    'Section 13 (Testing Methods) is intentionally omitted from this documentation package per project instructions.',
    { pageBreakBefore: true, italics: true, run: { italics: true, color: MUTED } }
  ),
];

// ==============================================================================
// SECTION 14: CI/CD PIPELINE (Matches StockBantay pp. 56-59)
// ==============================================================================
const CI_WORKFLOW_YAML = `name: Campus Meal Guide CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  build-and-verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: 'npm'
      - name: Install dependencies
        run: npm ci
      - name: Check server syntax
        run: node --check server.js
      - name: Run lint check
        run: npm run lint
      - name: Build production frontend bundle
        run: npm run build`;

const cicdChildren = [
  ...chapterDivider('sec_14', '14', 'CI/CD Pipeline'),
  p(
    'The Deployment Diagram (5.10) defines a Node.js Application Server hosting the Express REST API and compiled Vite React bundle while connecting to Supabase PostgreSQL. A clean Continuous Integration and Continuous Delivery (CI/CD) workflow ensures every commit pushed to the repository is verified before serving students on campus.',
    { pageBreakBefore: true }
  ),

  sectionSubHeading('14.1 Pipeline Stages'),
  p(
    'Table 7 summarizes the four pipeline stages connecting source control, automated build checks, production bundling, and runtime startup.'
  ),

  tableTitle('TABLE 7. CI/CD STAGES'),
  makeTable(
    ['Stage', 'Tool / Command', 'What happens'],
    [
      ['Source Control', 'Git & GitHub', 'Code changes are committed to feature branches and merged into main via pull request.'],
      ['Continuous Integration', 'GitHub Actions / npm scripts', 'Installs locked dependencies (npm ci), verifies Node syntax (node --check server.js), and runs npm run lint.'],
      ['Production Build', 'Vite (npm run build)', 'Compiles React 19 + Tailwind CSS 4 frontend assets into dist/ for static Express serving.'],
      ['Runtime & DB Sync', 'Node.js (npm start -> node server.js)', 'Initializes SQLite, restores persistent data from Supabase via restoreFromSupabaseToLocal(), and serves port 3000.'],
    ],
    [22, 28, 50],
    { boldFirstCol: true, fontSize: 18 }
  ),

  spacer(80),
  sectionSubHeading('14.2 Workflow File'),
  p(
    'The workflow template in Figure 10 (for .github/workflows/ci.yml) automates syntax validation, linting, and production Vite compilation on every push and pull request targeting main (note that test execution is omitted per Section 13 exclusions).'
  ),

  codeBox(CI_WORKFLOW_YAML),
  figureCaption('FIGURE 10. GITHUB ACTIONS WORKFLOW TEMPLATE (ci.yml)'),

  sectionSubHeading('14.3 Hosting Settings and Environment Configuration'),
  p(
    'In production hosting, the Build Command runs npm install && npm run build, and the Start Command executes npm start (node server.js with NODE_ENV=production) on port 3000. Sensitive credentials and database keys are never committed to Git; instead, they are injected via environment variables documented in .env.example: DATABASE_URL, SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, ADMIN_ALLOWED_EMAIL, ADMIN_ACCESS_PASSCODE, ADMIN_SESSION_SECRET, and APP_URL.'
  ),
  p(
    'To prevent data loss across container restarts on ephemeral cloud hosts, Supabase PostgreSQL is provisioned once using docs/supabase_setup.sql. Whenever server.js boots, it runs restoreFromSupabaseToLocal() before background syncing so all admin-created meals, stalls, choices, reports, and audit logs survive restarts intact.'
  ),
];

// ==============================================================================
// SECTION 15: PROOF OF DEPLOYMENT (Left blank as instructed)
// ==============================================================================
const deploymentProofChildren = [
  ...chapterDivider('sec_15', '15', 'Proof of Deployment'),
  p(
    'This section is reserved for post-deployment verification once Campus Meal Guide is published to its live production host. At the time of documentation submission, live cloud deployment is pending and therefore intentionally left blank.',
    { pageBreakBefore: true }
  ),
  spacer(80),
  sectionSubHeading('15.1 Live Deployment'),
  p([text('Live URL: ', { bold: true, size: 21 }), text('____________________________________________________', { size: 21 })], {
    before: 60,
    after: 120,
  }),
  p([text('Deployment Date: ', { bold: true, size: 21 }), text('_____________________________________________', { size: 21 })], {
    before: 40,
    after: 160,
  }),
  sectionSubHeading('15.2 Evidence'),
  makeTable(
    ['Deployment Evidence Placeholder (To Be Completed Upon Live Release)'],
    [
      [
        [
          '',
          '',
          '',
          '[Insert hosting dashboard build log screenshot, live browser verification screenshots, and final deployment confirmation here once deployed.]',
          '',
          '',
          '',
        ],
      ],
    ],
    [100],
    { fontSize: 19 }
  ),
];

// ==============================================================================
// SECTION 16: APPENDICES (Matches StockBantay pp. 64-70)
// ==============================================================================
function memberCvBlock(fullName, roleLabel) {
  return [
    p([text(fullName.toUpperCase(), { bold: true, size: 26, color: BLACK })], {
      pageBreakBefore: true,
      before: 0,
      after: 30,
    }),
    p([text(`Role in Team Doy: ${roleLabel}`, { italics: true, size: 20, color: MUTED })], {
      before: 0,
      after: 140,
    }),

    p([text('PERSONAL DETAILS', { bold: true, size: 22, color: BLACK })], {
      before: 80,
      after: 60,
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: LIGHT_RULE, space: 4 } },
    }),
    p(`Name: ${fullName}`, { before: 40, after: 30 }),
    p('Date of birth: [Insert date of birth]', { before: 0, after: 30 }),
    p('Age: [Insert age]', { before: 0, after: 30 }),
    p('Gender: [Insert gender]', { before: 0, after: 30 }),
    p('Language: Filipino, English', { before: 0, after: 30 }),
    p('Current city & country: Bulan, Sorsogon, Philippines', { before: 0, after: 100 }),

    p([text('SUMMARY', { bold: true, size: 22, color: BLACK })], {
      before: 80,
      after: 60,
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: LIGHT_RULE, space: 4 } },
    }),
    p(
      `[Insert 3–4 sentence personal summary highlighting ${fullName}’s contributions to Team Doy’s Campus Meal Guide project as ${roleLabel}.]`,
      { before: 40, after: 100 }
    ),

    p([text('EDUCATION & PROFESSION', { bold: true, size: 22, color: BLACK })], {
      before: 80,
      after: 60,
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: LIGHT_RULE, space: 4 } },
    }),
    p('Highest degree: 4th Year College (BS Information Systems — Block 4-1)', { before: 40, after: 30 }),
    p('University / College: Sorsogon State University — Bulan Campus (CICT)', { before: 0, after: 30 }),
    p('Expected graduation year: [Insert graduation year]', { before: 0, after: 30 }),
    p('Current occupation: Student', { before: 0, after: 100 }),

    p([text('CONTACT INFORMATION', { bold: true, size: 22, color: BLACK })], {
      before: 80,
      after: 60,
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: LIGHT_RULE, space: 4 } },
    }),
    p('Address: [Insert barangay/municipality address]', { before: 40, after: 30 }),
    p('Phone: [Insert mobile number]', { before: 0, after: 30 }),
    p('Email: [Insert institutional or personal email]', { before: 0, after: 60 }),
  ];
}

const appendicesChildren = [
  ...chapterDivider('sec_16', '16', 'Appendices'),
  p(
    'The appendices contain the curriculum vitae profiles and GitHub profile directory of each member of Team Doy (BSIS 4-1), followed by the references used in building and documenting Campus Meal Guide.',
    { pageBreakBefore: true }
  ),

  sectionSubHeading('Appendix A. Group Members CV'),
  p('Table 8 lists the members of Team Doy, followed by individual CV profile sheets for completion prior to hardbound submission.'),
  tableTitle('TABLE 8. GROUP MEMBERS'),
  makeTable(
    ['Member', 'Role / Project Contribution'],
    [
      ['Benavides, Louise Jean Angel G.', '[Insert Role — Original Idea Proponent / Team Member]'],
      ['Damiar, Marjorie S.', '[Insert Role — Team Member]'],
      ['Gelilio, Dave Angelo P.', '[Insert Role — Team Member]'],
      ['Gobole, John Carl S.', '[Insert Role — Team Member]'],
    ],
    [45, 55],
    { boldFirstCol: true, fontSize: 19 }
  ),

  ...memberCvBlock('Benavides, Louise Jean Angel G.', 'Original Concept Proponent / Team Member'),
  ...memberCvBlock('Damiar, Marjorie S.', 'Team Member'),
  ...memberCvBlock('Gelilio, Dave Angelo P.', 'Team Member'),
  ...memberCvBlock('Gobole, John Carl S.', 'Team Member'),

  sectionSubHeading('Appendix B. Group Member GitHub Profiles', { pageBreakBefore: true }),
  tableTitle('TABLE 9. GITHUB PROFILES'),
  makeTable(
    ['Member', 'GitHub Profile Link'],
    [
      ['Benavides, Louise Jean Angel G.', '[Insert GitHub profile URL]'],
      ['Damiar, Marjorie S.', '[Insert GitHub profile URL]'],
      ['Gelilio, Dave Angelo P.', '[Insert GitHub profile URL]'],
      ['Gobole, John Carl S.', '[Insert GitHub profile URL]'],
    ],
    [42, 58],
    { boldFirstCol: true, fontSize: 19 }
  ),

  spacer(120),
  sectionSubHeading('Appendix C. References'),
  ...[
    'Fitzpatrick, R. (2013). The Mom Test: How to talk to customers & learn if your business is a good idea when everyone is lying to you.',
    'Javelin. Experiment Board. https://www.javelin.com',
    'Maurya, A. (2012). Running Lean: Iterate from Plan A to a Plan That Works (2nd ed.). O’Reilly Media. (Lean Canvas)',
    'Brown, S. The C4 model for visualising software architecture. https://c4model.com',
    'W3C. (2023). Web Content Accessibility Guidelines (WCAG) 2.2 (W3C Recommendation). https://www.w3.org/TR/WCAG22/',
    'React. React 19 Documentation. https://react.dev',
    'Vite. Next Generation Frontend Tooling Documentation. https://vite.dev',
    'Tailwind CSS. Tailwind CSS v4 Documentation. https://tailwindcss.com/docs',
    'Express. Express.js Web Framework Documentation. https://expressjs.com',
    'SQLite & better-sqlite3 Documentation. https://github.com/WiseLibs/better-sqlite3',
    'Supabase. PostgreSQL & Row Level Security Documentation. https://supabase.com/docs',
    'GitHub. GitHub Actions Documentation. https://docs.github.com/actions',
  ].map((ref, idx) =>
    p(`${idx + 1}. ${ref}`, {
      before: 30,
      after: 50,
      indent: { left: 360, hanging: 360 },
    })
  ),
];

// ==============================================================================
// ASSEMBLE & WRITE DOCUMENT
// ==============================================================================
const doc = new Document({
  creator: 'Team Doy — BSIS 4-1, Sorsogon State University (Bulan Campus)',
  title: 'Campus Meal Guide — Startup Documentation Portfolio',
  description:
    'CC 106 Final Project Portfolio (Sections 1–16) for Campus Meal Guide by Team Doy, formatted to the SSU Bulan Startup Documentation Portfolio standard.',
  features: {
    updateFields: true,
  },
  styles: {
    default: {
      document: {
        run: {
          font: FONT_MAIN,
          size: 21,
          color: INK,
        },
      },
    },
  },
  sections: [
    {
      properties: {
        titlePage: true,
        page: {
          size: { width: 12240, height: 15840 }, // US Letter 8.5 x 11
          margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 },
        },
      },
      headers: {
        first: new Header({ children: [] }),
        default: new Header({ children: [] }),
      },
      footers: {
        first: new Footer({ children: [] }),
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                text('Page ', { size: 20, color: BLACK }),
                new TextRun({
                  children: [PageNumber.CURRENT],
                  font: FONT_MAIN,
                  size: 20,
                  color: BLACK,
                }),
              ],
            }),
          ],
        }),
      },
      children: [
        ...coverChildren,
        ...tocChildren,
        ...ideaChildren,
        ...interviewChildren,
        ...javelinChildren,
        ...leanCanvasChildren,
        ...archViewsChildren,
        ...designPatternsChildren,
        ...uiDesignChildren,
        ...techStackChildren,
        ...databaseSchemaChildren,
        ...apiEndpointsChildren,
        ...testingChildren,
        ...cicdChildren,
        ...deploymentProofChildren,
        ...appendicesChildren,
      ],
    },
  ],
});

const buffer = await Packer.toBuffer(doc);
fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
fs.writeFileSync(OUTPUT_PATH, buffer);
console.log(`Generated ${OUTPUT_PATH} (${buffer.length} bytes)`);

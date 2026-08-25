import type { Program, ProgramOption } from '../../src/core/types.js';
import { attr, list, pattern, req, union } from './helpers.js';
import { CATALOG_YEAR, S, src } from './sources.js';

const YEARS = ['2024-2025', CATALOG_YEAR];

const NV = (url: string, label: string) => src(url, label, 'needs-verification');

/* ------------------------------------------------------------ CS options */

const csSpecialization = (
  id: string,
  name: string,
  description: string,
  topics: string[],
  courses: string[],
): ProgramOption => ({
  id,
  name,
  kind: 'specialization',
  description,
  topics,
  requirement: req.choose(
    `cs.spec.${id}`,
    `${name} specialization`,
    'specialization',
    NV(
      `https://bulletins.iu.edu/iub/sice/2025-2026/undergraduate/degree-programs/bs-computer-science/${id}.shtml`,
      `IU Bulletin — B.S. Computer Science, ${name} specialization`,
    ),
    4,
    list(...courses),
    12,
    {
      minGrade: 'C-',
      notes:
        'Course list is a structural placeholder built from real IU course codes. The bulletin page for this specialization has not been parsed — verify before registering.',
    },
  ),
});

const CS_SPECIALIZATIONS: ProgramOption[] = [
  csSpecialization(
    'artificial-intelligence',
    'Artificial Intelligence',
    'Machine learning, reasoning, robotics and cognitive modelling.',
    ['artificial intelligence', 'machine learning', 'robotics', 'data science'],
    ['CSCI-B 351', 'CSCI-B 355', 'CSCI-B 365', 'CSCI-B 490', 'COGS-Q 351', 'CSCI-B 403'],
  ),
  csSpecialization(
    'foundations',
    'Foundations',
    'Theory of computation, algorithms, logic and verification.',
    ['theory', 'algorithms', 'logic', 'mathematics'],
    ['CSCI-B 401', 'CSCI-B 403', 'CSCI-P 415', 'CSCI-C 241', 'MATH-M 391', 'MATH-M 413'],
  ),
  csSpecialization(
    'systems',
    'Systems',
    'Operating systems, architecture, networks and distributed systems.',
    ['systems', 'operating systems', 'networks', 'distributed systems'],
    ['CSCI-P 436', 'CSCI-P 434', 'CSCI-P 438', 'CSCI-B 438', 'CSCI-P 442', 'CSCI-C 291'],
  ),
  csSpecialization(
    'software-engineering',
    'Software Engineering',
    'Building and maintaining large software systems in teams.',
    ['software engineering', 'web', 'teamwork', 'design'],
    ['CSCI-P 465', 'CSCI-P 466', 'CSCI-C 322', 'CSCI-B 461', 'CSCI-P 415', 'INFO-I 300'],
  ),
  csSpecialization(
    'programming-languages',
    'Programming Languages',
    'Language design, semantics, compilers and verification.',
    ['programming languages', 'compilers', 'semantics', 'theory'],
    ['CSCI-C 311', 'CSCI-P 423', 'CSCI-P 415', 'CSCI-B 401', 'CSCI-C 291', 'CSCI-B 403'],
  ),
];

/* --------------------------------------------------- B.S. Computer Science */

const BS_CS: Program = {
  id: 'bs-computer-science',
  name: 'B.S. in Computer Science',
  degree: 'BS',
  school: 'Luddy School of Informatics, Computing, and Engineering',
  catalogYears: YEARS,
  totalCredits: 120,
  minCumulativeGpa: 2.0,
  upperDivisionCredits: 30,
  optionRequired: true,
  optionLabel: 'specialization',
  options: CS_SPECIALIZATIONS,
  sources: [S.csIndex, S.csBasic, S.csMajor, S.csSpecializations, S.luddyHandbook],
  requirements: [
    req.all('cs.core', 'Computer Science core', 'major', S.csMajor, [
      req.choose(
        'cs.core.intro',
        'Introduction to Computer Science',
        'major',
        S.csMajor,
        1,
        list('CSCI-C 211', 'CSCI-C 200'),
        4,
        { minGrade: 'C-', notes: 'CSCI-C 211, or CSCI-C 200 Introduction to Computers and Programming.' },
      ),
      req.course('cs.core.c212', 'CSCI-C 212 Introduction to Software Systems', 'major', S.csMajor, 'CSCI-C 212', {
        minGrade: 'C-',
      }),
      req.course('cs.core.c241', 'CSCI-C 241 Discrete Structures for Computer Science', 'major', S.csMajor, 'CSCI-C 241', {
        minGrade: 'C-',
      }),
      req.course('cs.core.c343', 'CSCI-C 343 Data Structures', 'major', S.csMajor, 'CSCI-C 343', {
        minGrade: 'C-',
      }),
      req.course('cs.core.y395', 'CSCI-Y 395 Career Development for Computer Science Majors', 'major', S.csMajor, 'CSCI-Y 395'),
    ]),
    req.all('cs.math', 'Mathematics', 'major', S.csMajor, [
      req.choose('cs.math.calc1', 'MATH-M 211 Calculus I (or equivalent proficiency)', 'major', S.csMajor, 1, list('MATH-M 211'), 4),
      req.choose(
        'cs.math.electives',
        'Two additional approved mathematics courses',
        'major',
        S.csMajor,
        2,
        union(
          list('MATH-M 212', 'MATH-T 336', 'MATH-T 403', 'ECON-E 370'),
          pattern({ subjects: ['MATH'], prefixes: ['M'], minNumber: 300, maxNumber: 499 }),
        ),
        6,
        {
          notes:
            'Bulletin list: MATH-M 212, M 213, any MATH-M 300/400-level course, MATH-T 336, MATH-T 403, ECON-E 370, or LAMP-L 316. M 213 and LAMP-L 316 are not yet in the course table.',
        },
      ),
    ]),
    req.credits(
      'cs.electives',
      'Computer Science electives',
      'major',
      NV(S.csMajor.url, 'IU Bulletin — B.S. Computer Science major elective block'),
      15,
      pattern({ subjects: ['CSCI'], prefixes: ['B', 'C', 'H', 'P'], minNumber: 200 }),
      {
        minGrade: 'C-',
        notes:
          'PLACEHOLDER SIZE. The bulletin describes a 45-credit major made up of core, electives and specialization, with at least 26 of those credits at the 300–400 level. The split between "electives" and the rest has not been parsed, so 15 credits is the modelled remainder.',
      },
    ),
    req.credits(
      'cs.major.upper',
      'At least 26 credit hours of the major at the 300–400 level',
      'cs-upper',
      S.csMajor,
      26,
      pattern({ subjects: ['CSCI'], minNumber: 300, maxNumber: 499 }),
      { notes: 'Overlay constraint — these credits also count in the blocks above.' },
    ),
    req.credits(
      'degree.upper',
      'At least 30 credit hours at the 300–400 (junior–senior) level',
      'upper-division',
      S.csBasic,
      30,
      pattern({ minNumber: 300, maxNumber: 499 }),
      { notes: 'Degree-wide overlay constraint; satisfied by courses counted elsewhere.' },
    ),
  ],
};

/* ------------------------------------------------------ B.S. in Informatics */

const infoCognate = (
  id: string,
  name: string,
  topics: string[],
  requirement: ProgramOption['requirement'],
  description: string,
): ProgramOption => ({ id, name, kind: 'cognate', description, topics, requirement });

const BS_INFO: Program = {
  id: 'bs-informatics',
  name: 'B.S. in Informatics',
  degree: 'BS',
  school: 'Luddy School of Informatics, Computing, and Engineering',
  catalogYears: YEARS,
  totalCredits: 120,
  minCumulativeGpa: 2.0,
  upperDivisionCredits: 30,
  optionRequired: true,
  optionLabel: 'cognate',
  sources: [S.infoBasic, S.infoCognates, S.luddyHandbook],
  options: [
    infoCognate(
      'cognitive-science',
      'Cognitive Science',
      ['cognitive science', 'artificial intelligence', 'psychology', 'philosophy'],
      req.all(
        'info.cognate.cogs',
        'Cognitive Science cognate',
        'cognate',
        src(
          'https://bulletins.iu.edu/iub/sice/2025-2026/undergraduate/degree-programs/bs-informatics/cognate-cognitive-science.shtml',
          'IU Bulletin — B.S. Informatics, Cognitive Science cognate',
          'search-corroborated',
          'required courses including COGS-Q 240, COGS-Q 260, COGS-Q 320, and COGS-Q 370, plus one elective from options like COGS-Q 301, COGS-Q 351, or COGS-Q 360',
        ),
        [
          req.course('info.cognate.cogs.q240', 'COGS-Q 240', 'cognate', S.infoCognates, 'COGS-Q 240'),
          req.course('info.cognate.cogs.q260', 'COGS-Q 260', 'cognate', S.infoCognates, 'COGS-Q 260'),
          req.course('info.cognate.cogs.q320', 'COGS-Q 320', 'cognate', S.infoCognates, 'COGS-Q 320'),
          req.course('info.cognate.cogs.q370', 'COGS-Q 370', 'cognate', S.infoCognates, 'COGS-Q 370'),
          req.choose(
            'info.cognate.cogs.elective',
            'One cognitive science elective',
            'cognate',
            S.infoCognates,
            1,
            list('COGS-Q 301', 'COGS-Q 351'),
            3,
            { notes: 'Bulletin also lists COGS-Q 360, which is not yet in the course table.' },
          ),
        ],
      ),
      'Mind, computation and intelligent behaviour.',
    ),
    infoCognate(
      'business',
      'Business',
      ['business', 'management', 'finance', 'marketing'],
      req.choose(
        'info.cognate.business',
        'Business cognate',
        'cognate',
        NV(
          'https://bulletins.iu.edu/iub/sice/2025-2026/undergraduate/degree-programs/bs-informatics/cognate-business.shtml',
          'IU Bulletin — B.S. Informatics, Business cognate',
        ),
        4,
        list('BUS-A 200', 'BUS-K 201', 'BUS-L 201', 'BUS-M 300', 'BUS-F 300', 'BUS-Z 302', 'BUS-P 300'),
        12,
        { notes: 'Structural placeholder — course list not parsed from the bulletin.' },
      ),
      'Applying informatics inside organisations.',
    ),
    infoCognate(
      'human-computer-interaction',
      'Human-Computer Interaction/Design',
      ['design', 'ux', 'human computer interaction', 'prototyping'],
      req.choose(
        'info.cognate.hci',
        'Human-Computer Interaction/Design cognate',
        'cognate',
        NV(
          'https://bulletins.iu.edu/iub/sice/2025-2026/undergraduate/degree-programs/bs-informatics/cognate-human-computer-interaction-design.shtml',
          'IU Bulletin — B.S. Informatics, HCI/Design cognate',
        ),
        4,
        list('INFO-I 300', 'INFO-I 441', 'INFO-I 400', 'INFO-I 399', 'THTR-T 100', 'PSY-P 101'),
        12,
        { notes: 'Structural placeholder — course list not parsed from the bulletin.' },
      ),
      'How people actually use the systems we build.',
    ),
    infoCognate(
      'computer-science',
      'Computer Science',
      ['programming', 'algorithms', 'systems'],
      req.choose(
        'info.cognate.cs',
        'Computer Science cognate',
        'cognate',
        NV(
          'https://bulletins.iu.edu/iub/sice/2025-2026/undergraduate/degree-programs/bs-informatics/cognate-computer-science.shtml',
          'IU Bulletin — B.S. Informatics, Computer Science cognate',
        ),
        4,
        list('CSCI-C 212', 'CSCI-C 241', 'CSCI-C 343', 'CSCI-B 403', 'CSCI-B 461', 'CSCI-P 436'),
        12,
        { notes: 'Structural placeholder — course list not parsed from the bulletin.' },
      ),
      'A deeper computing core alongside informatics.',
    ),
  ],
  requirements: [
    req.all(
      'info.core',
      'Informatics core',
      'major',
      src(
        S.infoBasic.url,
        'IU Bulletin — B.S. Informatics core courses',
        'needs-verification',
      ),
      [
        req.course('info.core.i101', 'INFO-I 101 Introduction to Informatics', 'major', S.infoBasic, 'INFO-I 101', { minGrade: 'C-' }),
        req.course('info.core.i123', 'INFO-I 123 Data Fluency', 'major', S.infoBasic, 'INFO-I 123', { minGrade: 'C-' }),
        req.course('info.core.i201', 'INFO-I 201 Mathematical Foundations of Informatics', 'major', S.infoBasic, 'INFO-I 201', { minGrade: 'C-' }),
        req.course('info.core.i210', 'INFO-I 210 Information Infrastructure I', 'major', S.infoBasic, 'INFO-I 210', { minGrade: 'C-' }),
        req.course('info.core.i211', 'INFO-I 211 Information Infrastructure II', 'major', S.infoBasic, 'INFO-I 211', { minGrade: 'C-' }),
        req.course('info.core.i300', 'INFO-I 300 Human-Computer Interaction', 'major', S.infoBasic, 'INFO-I 300', { minGrade: 'C-' }),
        req.course('info.core.i308', 'INFO-I 308 Information Representation', 'major', S.infoBasic, 'INFO-I 308', { minGrade: 'C-' }),
        req.course('info.core.i494', 'INFO-I 494 Design and Development of an Information System I', 'major', S.infoBasic, 'INFO-I 494'),
        req.course('info.core.i495', 'INFO-I 495 Design and Development of an Information System II', 'major', S.infoBasic, 'INFO-I 495'),
      ],
      {
        notes:
          'Search results from the bulletin list these as core courses, but the page has not been parsed end-to-end. Verify the exact set and any alternatives.',
      },
    ),
    req.credits(
      'info.electives',
      'Informatics electives at the 300–400 level',
      'major',
      NV(S.infoBasic.url, 'IU Bulletin — B.S. Informatics elective block'),
      9,
      pattern({ subjects: ['INFO'], minNumber: 300, maxNumber: 499 }),
      { notes: 'Structural placeholder — credit count not parsed from the bulletin.' },
    ),
    req.credits(
      'degree.upper',
      'At least 30 credit hours at the 300–400 (junior–senior) level',
      'upper-division',
      S.infoBasic,
      30,
      pattern({ minNumber: 300, maxNumber: 499 }),
    ),
  ],
};

/* ----------------------------------------------------- B.S. in Data Science */

const BS_DS: Program = {
  id: 'bs-data-science',
  name: 'B.S. in Data Science',
  degree: 'BS',
  school: 'Luddy School of Informatics, Computing, and Engineering',
  catalogYears: YEARS,
  totalCredits: 120,
  minCumulativeGpa: 2.0,
  upperDivisionCredits: 30,
  optionRequired: false,
  optionLabel: 'specialization',
  options: [],
  sources: [S.dsBasic],
  requirements: [
    req.all(
      'ds.core',
      'Data Science core',
      'major',
      NV(S.dsBasic.url, 'IU Bulletin — B.S. Data Science core'),
      [
        req.choose('ds.core.intro', 'Introductory programming', 'major', S.dsBasic, 1, list('CSCI-C 211', 'CSCI-C 200'), 4),
        req.course('ds.core.c212', 'CSCI-C 212 Introduction to Software Systems', 'major', S.dsBasic, 'CSCI-C 212'),
        req.course('ds.core.c343', 'CSCI-C 343 Data Structures', 'major', S.dsBasic, 'CSCI-C 343'),
        req.course('ds.core.b365', 'CSCI-B 365 Introduction to Data Analysis and Mining', 'major', S.dsBasic, 'CSCI-B 365'),
        req.course('ds.core.b461', 'CSCI-B 461 Database Concepts', 'major', S.dsBasic, 'CSCI-B 461'),
        req.course('ds.core.i123', 'INFO-I 123 Data Fluency', 'major', S.dsBasic, 'INFO-I 123'),
      ],
      {
        notes:
          'PLACEHOLDER. The bulletin describes "core courses, data science electives, math and science foundations courses and specialization area courses" but the course tables have not been parsed. Every course here is a real IU course, but this is NOT a confirmed requirement set.',
      },
    ),
    req.all(
      'ds.math',
      'Mathematics and statistics foundations',
      'major',
      NV(S.dsBasic.url, 'IU Bulletin — B.S. Data Science math and science foundations'),
      [
        req.course('ds.math.m211', 'MATH-M 211 Calculus I', 'major', S.dsBasic, 'MATH-M 211'),
        req.course('ds.math.m212', 'MATH-M 212 Calculus II', 'major', S.dsBasic, 'MATH-M 212'),
        req.choose('ds.math.linalg', 'Linear algebra', 'major', S.dsBasic, 1, list('MATH-M 301', 'MATH-M 303'), 3),
        req.course('ds.math.stat', 'STAT-S 350 Introduction to Statistical Inference', 'major', S.dsBasic, 'STAT-S 350'),
      ],
      { notes: 'PLACEHOLDER — see the note on the core block.' },
    ),
    req.credits(
      'ds.electives',
      'Data science electives',
      'major',
      NV(S.dsBasic.url, 'IU Bulletin — B.S. Data Science electives'),
      12,
      list('CSCI-B 351', 'CSCI-B 403', 'CSCI-B 481', 'INFO-I 421', 'INFO-I 427', 'STAT-S 352', 'STAT-S 431', 'MATH-M 365', 'MATH-M 371'),
      { notes: 'PLACEHOLDER — see the note on the core block.' },
    ),
    req.credits(
      'degree.upper',
      'At least 30 credit hours at the 300–400 (junior–senior) level',
      'upper-division',
      S.dsBasic,
      30,
      pattern({ minNumber: 300, maxNumber: 499 }),
    ),
  ],
};

/* ------------------------------------------------- B.A. in Computer Science */

const BA_CS: Program = {
  id: 'ba-computer-science',
  name: 'B.A. in Computer Science',
  degree: 'BA',
  school: 'College of Arts and Sciences',
  catalogYears: YEARS,
  totalCredits: 120,
  minCumulativeGpa: 2.0,
  upperDivisionCredits: 30,
  optionRequired: false,
  options: [],
  sources: [S.collegeBaCs],
  requirements: [
    req.all('bacs.core', 'Computer Science core', 'major', NV(S.collegeBaCs.url, 'College Bulletin — B.A. Computer Science core'), [
      req.choose('bacs.core.intro', 'Introduction to Computer Science', 'major', S.collegeBaCs, 1, list('CSCI-C 211', 'CSCI-C 200'), 4),
      req.course('bacs.core.c212', 'CSCI-C 212 Introduction to Software Systems', 'major', S.collegeBaCs, 'CSCI-C 212'),
      req.course('bacs.core.c241', 'CSCI-C 241 Discrete Structures', 'major', S.collegeBaCs, 'CSCI-C 241'),
      req.course('bacs.core.c343', 'CSCI-C 343 Data Structures', 'major', S.collegeBaCs, 'CSCI-C 343'),
    ]),
    req.credits(
      'bacs.electives',
      'Computer Science electives at the 300–400 level',
      'major',
      NV(S.collegeBaCs.url, 'College Bulletin — B.A. Computer Science electives'),
      15,
      pattern({ subjects: ['CSCI'], minNumber: 300, maxNumber: 499 }),
      { notes: 'Structural placeholder — credit count not parsed from the College bulletin.' },
    ),
    req.choose(
      'bacs.math',
      'Mathematics',
      'major',
      NV(S.collegeBaCs.url, 'College Bulletin — B.A. Computer Science mathematics'),
      2,
      union(list('MATH-M 211', 'MATH-M 212'), pattern({ subjects: ['MATH'], minNumber: 300, maxNumber: 499 })),
      8,
    ),
    req.credits(
      'bacs.case',
      'College of Arts and Sciences (CASE) breadth requirements',
      'case',
      NV(
        'https://bulletin.college.indiana.edu/general-requirements/index.html',
        'College of Arts and Sciences — CASE degree requirements',
      ),
      18,
      union(attr('GENED:AH'), attr('GENED:SH'), attr('GENED:NM')),
      {
        notes:
          'NOT MODELLED FAITHFULLY. The College CASE structure (A&H, S&H, N&M, intensive writing, foreign language, diversity) is represented here only as an 18-credit breadth block so plans are not silently short. Do not rely on this block.',
      },
    ),
    req.credits(
      'degree.upper',
      'At least 30 credit hours at the 300–400 (junior–senior) level',
      'upper-division',
      NV(S.collegeBaCs.url, 'College Bulletin — upper division requirement'),
      30,
      pattern({ minNumber: 300, maxNumber: 499 }),
    ),
  ],
};

export const PROGRAMS: Program[] = [BS_CS, BS_INFO, BS_DS, BA_CS];

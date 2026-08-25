import type { Minor } from '../../src/core/types.js';
import { list, pattern, req, union } from './helpers.js';
import { S, src } from './sources.js';

const NV = (url: string, label: string) => src(url, label, 'needs-verification');

const PLACEHOLDER =
  'Structural placeholder built from real IU course codes. The requirement page has not been parsed — run `npm run data:refresh` and verify with your advisor.';

export const MINORS: Minor[] = [
  {
    id: 'minor-computer-science',
    name: 'Minor in Computer Science',
    school: 'Luddy School of Informatics, Computing, and Engineering',
    credits: 15,
    topics: ['programming', 'algorithms', 'systems'],
    sources: [S.csMinor, S.luddyMinors],
    requirement: req.all('minor.cs', 'Minor in Computer Science', 'minor:cs', S.csMinor, [
      req.choose('minor.cs.intro', 'Introductory programming', 'minor:cs', S.csMinor, 1, list('CSCI-C 211', 'CSCI-C 200'), 4),
      req.course('minor.cs.c212', 'CSCI-C 212 Introduction to Software Systems', 'minor:cs', S.csMinor, 'CSCI-C 212'),
      req.course('minor.cs.c241', 'CSCI-C 241 Discrete Structures', 'minor:cs', S.csMinor, 'CSCI-C 241'),
      req.credits(
        'minor.cs.upper',
        'Additional CSCI credit hours at the 300–400 level',
        'minor:cs',
        NV(S.csMinor.url, 'IU Computer Science — minor elective credits'),
        6,
        pattern({ subjects: ['CSCI'], minNumber: 300, maxNumber: 499 }),
        { notes: PLACEHOLDER },
      ),
    ]),
  },
  {
    id: 'minor-mathematics',
    name: 'Minor in Mathematics',
    school: 'College of Arts and Sciences',
    credits: 15,
    topics: ['mathematics', 'proofs', 'analysis'],
    sources: [S.collegeMathMinor],
    requirement: req.all('minor.math', 'Minor in Mathematics', 'minor:math', S.collegeMathMinor, [
      req.course('minor.math.m211', 'MATH-M 211 Calculus I', 'minor:math', S.collegeMathMinor, 'MATH-M 211'),
      req.course('minor.math.m212', 'MATH-M 212 Calculus II', 'minor:math', S.collegeMathMinor, 'MATH-M 212'),
      req.choose(
        'minor.math.upper',
        'Three additional mathematics courses at the 300–400 level',
        'minor:math',
        S.collegeMathMinor,
        3,
        pattern({ subjects: ['MATH'], minNumber: 300, maxNumber: 499 }),
        9,
        { notes: PLACEHOLDER },
      ),
    ]),
  },
  {
    id: 'minor-informatics',
    name: 'Minor in Informatics',
    school: 'Luddy School of Informatics, Computing, and Engineering',
    credits: 15,
    topics: ['informatics', 'design', 'data'],
    sources: [S.luddyMinors],
    requirement: req.all('minor.info', 'Minor in Informatics', 'minor:info', S.luddyMinors, [
      req.course('minor.info.i101', 'INFO-I 101 Introduction to Informatics', 'minor:info', S.luddyMinors, 'INFO-I 101'),
      req.course('minor.info.i210', 'INFO-I 210 Information Infrastructure I', 'minor:info', S.luddyMinors, 'INFO-I 210'),
      req.choose(
        'minor.info.electives',
        'Three additional informatics courses',
        'minor:info',
        S.luddyMinors,
        3,
        pattern({ subjects: ['INFO'], minNumber: 200, maxNumber: 499 }),
        9,
        { notes: PLACEHOLDER },
      ),
    ]),
  },
  {
    id: 'minor-data-science',
    name: 'Minor in Data Science',
    school: 'Luddy School of Informatics, Computing, and Engineering',
    credits: 15,
    topics: ['data science', 'statistics', 'machine learning'],
    sources: [S.luddyMinors],
    requirement: req.all('minor.ds', 'Minor in Data Science', 'minor:ds', S.luddyMinors, [
      req.course('minor.ds.i123', 'INFO-I 123 Data Fluency', 'minor:ds', S.luddyMinors, 'INFO-I 123'),
      req.choose('minor.ds.prog', 'Introductory programming', 'minor:ds', S.luddyMinors, 1, list('CSCI-C 200', 'CSCI-C 211', 'COGS-Q 260'), 3),
      req.choose('minor.ds.stat', 'Statistics', 'minor:ds', S.luddyMinors, 1, list('STAT-S 350', 'STAT-S 300', 'MATH-M 365', 'ECON-E 370'), 3),
      req.choose(
        'minor.ds.electives',
        'Two data-focused electives',
        'minor:ds',
        S.luddyMinors,
        2,
        list('CSCI-B 365', 'CSCI-B 461', 'INFO-I 421', 'INFO-I 427', 'STAT-S 352', 'STAT-S 431'),
        6,
        { notes: PLACEHOLDER },
      ),
    ]),
  },
  {
    id: 'minor-business',
    name: 'Minor in Business (Kelley)',
    school: 'Kelley School of Business',
    credits: 15,
    topics: ['business', 'management', 'finance'],
    sources: [
      NV('https://kelley.iu.edu/programs/undergrad/academics/minors/index.html', 'Kelley School of Business — undergraduate minors'),
    ],
    requirement: req.choose(
      'minor.business',
      'Minor in Business',
      'minor:business',
      NV('https://kelley.iu.edu/programs/undergrad/academics/minors/index.html', 'Kelley School of Business — undergraduate minors'),
      5,
      union(list('BUS-A 200', 'BUS-K 201', 'BUS-L 201', 'BUS-F 300', 'BUS-M 300', 'BUS-P 300', 'BUS-Z 302', 'BUS-X 100'), list('ECON-E 201')),
      15,
      { notes: PLACEHOLDER },
    ),
  },
];

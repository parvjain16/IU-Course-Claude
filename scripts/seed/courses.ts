import type { Course, SourceRef, TermSeason } from '../../src/core/types.js';
import { parsePrereq } from '../../src/core/prereq-parse.js';
import { S } from './sources.js';

/**
 * Compact authoring format for the seed course table.
 * [id, title, credits, terms, prereq, topics, workloadIndex, attributes?, note?]
 *
 * terms: F = Fall, S = Spring, U = Summer (typical offering pattern).
 * prereq uses the DSL in src/core/prereq-parse.ts.
 */
type Row = [
  string,
  string,
  number,
  string,
  string,
  string,
  number,
  string?,
  string?,
];

/**
 * "Credit given for only one of..." groups. IU states these in the bulletin
 * course descriptions; encoding them keeps the planner from scheduling an
 * intro course a student has already surpassed.
 */
const EXCLUSION_GROUPS: string[][] = [
  ['CSCI-C 200', 'CSCI-C 211', 'CSCI-A 201', 'INFO-I 210', 'COGS-Q 260'],
  ['CSCI-A 110', 'CSCI-C 200', 'CSCI-C 211'],
  ['MATH-M 119', 'MATH-M 211'],
  ['MATH-M 301', 'MATH-M 303'],
  ['STAT-S 300', 'STAT-S 301', 'STAT-S 303', 'ECON-E 370'],
  ['ENG-W 131', 'ENG-W 170'],
  ['CSCI-B 438', 'CSCI-P 438'],
  ['MATH-M 365', 'STAT-S 350'],
  ['PSY-P 101', 'PSY-P 155'],
  ['HIST-H 105', 'HIST-H 106'],
  ['PHYS-P 201', 'PHYS-P 221'],
  ['CSCI-A 202', 'CSCI-C 212'],
];

function exclusionsFor(id: string): string[] {
  const out = new Set<string>();
  for (const group of EXCLUSION_GROUPS) {
    if (group.includes(id)) group.forEach((other) => other !== id && out.add(other));
  }
  return [...out].sort();
}

function expand(rows: Row[], source: SourceRef): Course[] {
  return rows.map(([id, title, credits, terms, prereq, topics, workloadIndex, attrs, note]) => {
    const match = /^([A-Z]{2,5})-([A-Z])\s?(\d{3})$/.exec(id);
    if (!match) throw new Error(`Malformed course id: ${id}`);
    const typicalTerms: TermSeason[] = [];
    if (terms.includes('F')) typicalTerms.push('Fall');
    if (terms.includes('S')) typicalTerms.push('Spring');
    if (terms.includes('U')) typicalTerms.push('Summer');
    return {
      id,
      subject: match[1],
      catalogNumber: `${match[2]} ${match[3]}`,
      number: Number(match[3]),
      title,
      credits,
      description: note,
      prereq: parsePrereq(prereq),
      coreq: { op: 'none' },
      typicalTerms,
      attributes: attrs ? attrs.split(',').map((a) => a.trim()).filter(Boolean) : [],
      excludes: exclusionsFor(id),
      topics: topics.split(',').map((t) => t.trim()).filter(Boolean),
      workloadIndex,
      source,
    };
  });
}

/* -------------------------------------------------------- computer science */

const CSCI: Row[] = [
  ['CSCI-A 110', 'Introduction to Computers and Computing', 3, 'FSU', '', 'computing literacy,productivity', 2, 'GENED:NM'],
  ['CSCI-A 201', 'Introduction to Programming I', 4, 'FSU', '', 'programming,python,scripting', 3],
  ['CSCI-A 202', 'Introduction to Programming II', 3, 'FS', 'CSCI-A 201', 'programming,web,applications', 3],
  ['CSCI-A 290', 'Tools for Computing', 1, 'FS', '', 'tools,unix,version control', 2, '', 'Variable topic. The bulletin caps CSCI-A 290 at 3 total credit hours toward the major.'],
  ['CSCI-A 338', 'Network Technologies and Administration', 3, 'F', 'CSCI-A 202 | CSCI-C 212', 'networks,systems administration,security', 3],
  ['CSCI-A 348', 'Mastering the World Wide Web', 3, 'S', 'CSCI-A 202 | CSCI-C 212', 'web,front end,javascript', 3],
  ['CSCI-C 200', 'Introduction to Computers and Programming', 4, 'FSU', '', 'programming,python,problem solving', 3],
  ['CSCI-C 211', 'Introduction to Computer Science', 4, 'FSU', '', 'programming,functional programming,recursion', 4],
  ['CSCI-C 212', 'Introduction to Software Systems', 4, 'FSU', 'CSCI-C 200 | CSCI-C 211', 'java,software design,object oriented', 4],
  ['CSCI-C 241', 'Discrete Structures for Computer Science', 3, 'FSU', '', 'discrete mathematics,logic,proofs,theory', 4],
  ['CSCI-C 291', 'System Programming with C and Unix', 3, 'FS', 'CSCI-C 212', 'systems,c,unix,memory', 3],
  ['CSCI-C 311', 'Programming Languages', 4, 'F', 'CSCI-C 212 & CSCI-C 241', 'programming languages,interpreters,semantics', 4],
  ['CSCI-C 322', 'Object-Oriented Software Methods', 3, 'S', 'CSCI-C 212', 'software engineering,design patterns,object oriented', 3],
  ['CSCI-C 335', 'Computer Structures', 4, 'FS', 'CSCI-C 212 & CSCI-C 241', 'computer architecture,assembly,systems', 4],
  ['CSCI-C 343', 'Data Structures', 4, 'FSU', 'CSCI-C 212 & CSCI-C 241', 'data structures,algorithms,java', 4],
  ['CSCI-B 351', 'Introduction to Artificial Intelligence', 3, 'F', 'CSCI-C 343', 'artificial intelligence,machine learning,search', 4],
  ['CSCI-B 355', 'Autonomous Robotics', 3, 'S', 'CSCI-C 343', 'robotics,artificial intelligence,embedded', 4],
  ['CSCI-B 365', 'Introduction to Data Analysis and Mining', 3, 'FS', 'CSCI-C 343 | INFO-I 211', 'data science,data mining,machine learning,statistics', 3],
  ['CSCI-B 401', 'Fundamentals of Computing Theory', 3, 'S', 'CSCI-C 241 & CSCI-C 343', 'theory,automata,computability', 4],
  ['CSCI-B 403', 'Introduction to Algorithm Design and Analysis', 3, 'FS', 'CSCI-C 241 & CSCI-C 343 & MATH-M 212', 'algorithms,complexity,theory', 5],
  ['CSCI-B 438', 'Fundamentals of Computer Networks', 3, 'F', 'CSCI-C 343', 'networks,protocols,systems', 3],
  ['CSCI-B 461', 'Database Concepts', 3, 'FS', 'CSCI-C 343', 'databases,sql,data modeling', 3],
  ['CSCI-B 481', 'Interactive Graphics', 3, 'F', 'CSCI-C 343 & (MATH-M 301 | MATH-M 303)', 'graphics,rendering,linear algebra', 4],
  ['CSCI-B 490', 'Seminar in Computer Science', 3, 'FS', 'CSCI-C 343', 'special topics,research', 3],
  ['CSCI-P 415', 'Introduction to Verification', 3, 'S', 'CSCI-C 241 & CSCI-C 343', 'formal methods,verification,logic', 4],
  ['CSCI-P 423', 'Compilers', 3, 'S', 'CSCI-C 311 | CSCI-C 343', 'compilers,programming languages,systems', 5],
  ['CSCI-P 434', 'Distributed Systems', 3, 'S', 'CSCI-P 436', 'distributed systems,cloud,systems', 4],
  ['CSCI-P 436', 'Introduction to Operating Systems', 3, 'FS', 'CSCI-C 291 & CSCI-C 343', 'operating systems,concurrency,systems', 4],
  ['CSCI-P 438', 'Introduction to Computer Networks', 3, 'S', 'CSCI-C 343', 'networks,protocols,distributed systems', 3],
  ['CSCI-P 442', 'Digital Systems', 4, 'F', 'CSCI-C 335', 'hardware,digital logic,architecture', 4],
  ['CSCI-P 465', 'Software Engineering for Information Systems I', 3, 'F', 'CSCI-C 343', 'software engineering,teamwork,web', 3, '', 'The bulletin lists the prerequisite as CSCI-A 310 or C 343; only the C 343 branch is modelled here.'],
  ['CSCI-P 466', 'Software Engineering for Information Systems II', 3, 'S', 'CSCI-P 465', 'software engineering,capstone,teamwork', 3],
  ['CSCI-Y 390', 'Undergraduate Independent Study', 3, 'FS', '@consent of instructor', 'research,independent study', 2],
  ['CSCI-Y 395', 'Career Development for Computer Science Majors', 1, 'FS', '', 'career,professional development,internship', 1],
  ['CSCI-Y 399', 'Project in Professional Practice', 3, 'FSU', 'standing:Junior', 'internship,professional practice,career', 2],
];

/* -------------------------------------------------------------- informatics */

const INFO: Row[] = [
  ['INFO-I 101', 'Introduction to Informatics', 4, 'FS', '', 'informatics,technology and society,programming', 3],
  ['INFO-I 123', 'Data Fluency', 3, 'FS', '', 'data science,spreadsheets,visualization', 2],
  ['INFO-I 201', 'Mathematical Foundations of Informatics', 4, 'FS', 'MATH-M 118 | MATH-M 211', 'discrete mathematics,logic,informatics', 3],
  ['INFO-I 202', 'Social Informatics', 3, 'FS', 'INFO-I 101', 'technology and society,ethics,policy', 2],
  ['INFO-I 210', 'Information Infrastructure I', 4, 'FS', 'INFO-I 101', 'programming,python,informatics', 3],
  ['INFO-I 211', 'Information Infrastructure II', 4, 'FS', 'INFO-I 210', 'programming,java,data structures', 4],
  ['INFO-I 300', 'Human-Computer Interaction', 3, 'FS', 'INFO-I 101', 'human computer interaction,design,ux', 3],
  ['INFO-I 303', 'Organizational Informatics', 3, 'FS', 'INFO-I 101', 'organizations,business,information systems', 2],
  ['INFO-I 308', 'Information Representation', 3, 'FS', 'INFO-I 201 & INFO-I 211', 'databases,data modeling,xml', 3],
  ['INFO-I 320', 'Distributed Systems and Collaborative Computing', 3, 'F', 'INFO-I 211', 'distributed systems,web services,cloud', 3],
  ['INFO-I 356', 'Globalization, Where We Fit In', 3, 'S', 'INFO-I 101', 'globalization,policy,technology and society', 2],
  ['INFO-I 399', 'Current Topics in Informatics', 3, 'FS', 'INFO-I 101', 'special topics,informatics', 3],
  ['INFO-I 400', 'Topics in Informatics', 3, 'FS', 'standing:Junior', 'special topics,informatics', 3],
  ['INFO-I 421', 'Applications of Data Mining', 3, 'S', 'INFO-I 308', 'data mining,machine learning,data science', 4],
  ['INFO-I 427', 'Search Informatics', 3, 'F', 'INFO-I 211', 'search,information retrieval,web', 3],
  ['INFO-I 430', 'Security for Networked Systems', 3, 'F', 'INFO-I 211', 'security,networks,cybersecurity', 4],
  ['INFO-I 433', 'Systems and Protocol Security and Information Assurance', 3, 'S', 'INFO-I 430', 'security,cybersecurity,protocols', 4],
  ['INFO-I 441', 'Interaction Design Practice', 3, 'S', 'INFO-I 300', 'design,ux,prototyping,human computer interaction', 3],
  ['INFO-I 453', 'Computer and Information Ethics', 3, 'FS', 'standing:Junior', 'ethics,policy,technology and society', 2],
  ['INFO-I 491', 'Capstone Internship in Informatics', 3, 'FSU', 'standing:Junior', 'internship,career,professional practice', 2],
  ['INFO-I 494', 'Design and Development of an Information System I', 3, 'F', 'INFO-I 308', 'capstone,software engineering,teamwork', 4],
  ['INFO-I 495', 'Design and Development of an Information System II', 3, 'S', 'INFO-I 494', 'capstone,software engineering,teamwork', 4],
];

/* ------------------------------------------------------- math and statistics */

const MATH: Row[] = [
  ['MATH-M 118', 'Finite Mathematics', 3, 'FSU', '', 'mathematics,probability,linear programming', 2, 'GENED:MM,GENED:NM'],
  ['MATH-M 119', 'Brief Survey of Calculus I', 3, 'FSU', '', 'mathematics,calculus', 3, 'GENED:MM,GENED:NM'],
  ['MATH-M 211', 'Calculus I', 4, 'FSU', '', 'mathematics,calculus', 4, 'GENED:MM,GENED:NM'],
  ['MATH-M 212', 'Calculus II', 4, 'FSU', 'MATH-M 211', 'mathematics,calculus,series', 4, 'GENED:NM'],
  ['MATH-M 301', 'Linear Algebra and Applications', 3, 'FS', 'MATH-M 212', 'mathematics,linear algebra,matrices', 3],
  ['MATH-M 303', 'Linear Algebra for Undergraduates', 3, 'FS', 'MATH-M 212', 'mathematics,linear algebra,proofs', 3],
  ['MATH-M 311', 'Calculus III', 4, 'FS', 'MATH-M 212', 'mathematics,multivariable calculus', 4],
  ['MATH-M 343', 'Introduction to Differential Equations with Applications I', 3, 'FS', 'MATH-M 212', 'mathematics,differential equations,modeling', 4],
  ['MATH-M 365', 'Introduction to Probability and Statistics', 3, 'FS', 'MATH-M 212', 'mathematics,probability,statistics', 3],
  ['MATH-M 371', 'Elementary Computational Methods', 3, 'F', 'MATH-M 212', 'numerical methods,scientific computing,mathematics', 3],
  ['MATH-M 391', 'Foundations of the Number Systems', 3, 'FS', 'MATH-M 212', 'mathematics,proofs,number theory', 3],
  ['MATH-M 413', 'Introduction to Analysis I', 3, 'F', 'MATH-M 301 | MATH-M 303', 'mathematics,analysis,proofs', 4],
  ['MATH-M 447', 'Mathematical Models and Applications I', 3, 'F', 'MATH-M 301 | MATH-M 303', 'mathematics,modeling,applied mathematics', 3],
  ['MATH-T 336', 'Topics in Euclidean Geometry', 3, 'S', 'MATH-M 212', 'mathematics,geometry,teaching', 3],
  ['MATH-T 403', 'Modern Algebra for Secondary Teachers', 3, 'F', 'MATH-M 301 | MATH-M 303', 'mathematics,algebra,teaching', 3],
];

const STAT: Row[] = [
  ['STAT-S 300', 'Introduction to Applied Statistical Methods', 3, 'FS', 'MATH-M 118 | MATH-M 119 | MATH-M 211', 'statistics,data analysis', 3, 'GENED:NM'],
  ['STAT-S 301', 'Applied Statistical Methods for Business', 3, 'FS', 'MATH-M 118 | MATH-M 119', 'statistics,business analytics,data analysis', 3],
  ['STAT-S 303', 'Applied Statistical Methods for the Life Sciences', 3, 'FS', 'MATH-M 118 | MATH-M 119', 'statistics,life sciences,data analysis', 3],
  ['STAT-S 350', 'Introduction to Statistical Inference', 4, 'FS', 'MATH-M 212', 'statistics,inference,probability', 4],
  ['STAT-S 352', 'Data Modeling and Inference', 3, 'S', 'STAT-S 350', 'statistics,regression,data science', 4],
  ['STAT-S 431', 'Applied Linear Models I', 3, 'F', 'STAT-S 350', 'statistics,regression,machine learning', 4],
];

/* --------------------------------------------------- economics and cognitive */

const ECON: Row[] = [
  ['ECON-E 201', 'Introduction to Microeconomics', 3, 'FSU', '', 'economics,markets,social science', 3, 'GENED:SH'],
  ['ECON-E 202', 'Introduction to Macroeconomics', 3, 'FSU', '', 'economics,policy,social science', 3, 'GENED:SH'],
  ['ECON-E 321', 'Intermediate Microeconomic Theory', 3, 'FS', 'ECON-E 201 & (MATH-M 119 | MATH-M 211)', 'economics,theory,optimization', 4],
  ['ECON-E 322', 'Intermediate Macroeconomic Theory', 3, 'FS', 'ECON-E 202 & (MATH-M 119 | MATH-M 211)', 'economics,theory,policy', 4],
  ['ECON-E 370', 'Statistical Analysis for Business and Economics', 3, 'FS', 'MATH-M 118 | MATH-M 119 | MATH-M 211', 'statistics,economics,data analysis', 3],
];

const COGS: Row[] = [
  ['COGS-Q 240', 'Philosophical Foundations of the Cognitive and Information Sciences', 3, 'F', '', 'cognitive science,philosophy,mind', 3],
  ['COGS-Q 260', 'Programming for the Cognitive and Information Sciences', 3, 'FS', '', 'programming,cognitive science,python', 3],
  ['COGS-Q 301', 'Brain and Cognition', 3, 'S', '', 'neuroscience,cognitive science,psychology', 3],
  ['COGS-Q 320', 'Computation in the Cognitive and Information Sciences', 3, 'F', 'COGS-Q 260', 'cognitive science,computation,modeling', 3],
  ['COGS-Q 351', 'Introduction to Artificial Intelligence and Computer Simulation', 3, 'F', 'COGS-Q 260', 'artificial intelligence,cognitive science,simulation', 4],
  ['COGS-Q 370', 'Experiments and Models in Cognition', 3, 'S', 'COGS-Q 260', 'cognitive science,experiments,statistics', 4],
];

/* ------------------------------------------------------------------ business */

const BUS: Row[] = [
  ['BUS-X 100', 'Introduction to Business', 3, 'FS', '', 'business,management,entrepreneurship', 2],
  ['BUS-A 200', 'Foundations of Accounting', 3, 'FS', '', 'accounting,business,finance', 3],
  ['BUS-K 201', 'The Computer in Business', 3, 'FS', '', 'business,spreadsheets,data analysis', 2],
  ['BUS-L 201', 'Legal Environment of Business', 3, 'FS', '', 'business,law,policy', 2],
  ['BUS-F 300', 'Introduction to Financial Management', 3, 'FS', 'BUS-A 200', 'finance,business,investment', 3],
  ['BUS-M 300', 'Introduction to Marketing', 3, 'FS', '', 'marketing,business,strategy', 3],
  ['BUS-P 300', 'Introduction to Operations Management', 3, 'FS', 'MATH-M 118 | MATH-M 119', 'operations,business,supply chain', 3],
  ['BUS-Z 302', 'Managing and Behaving in Organizations', 3, 'FS', '', 'management,organizations,leadership', 2],
];

/* --------------------------------------------------------- writing and gened */

const WRITING: Row[] = [
  ['ENG-W 131', 'Reading, Writing, and Inquiry I', 3, 'FSU', '', 'writing,composition,rhetoric', 3, 'GENED:EC'],
  ['ENG-W 170', 'Introduction to Argumentative Writing', 3, 'FS', '', 'writing,argument,composition', 3, 'GENED:EC'],
  ['ENG-W 231', 'Professional Writing Skills', 3, 'FS', 'ENG-W 131 | ENG-W 170', 'writing,professional communication,career', 2],
];

const ARTS: Row[] = [
  ['PHIL-P 100', 'Introduction to Philosophy', 3, 'FS', '', 'philosophy,ethics,humanities', 2, 'GENED:AH'],
  ['PHIL-P 105', 'Critical Thinking', 3, 'FS', '', 'philosophy,logic,reasoning', 2, 'GENED:AH'],
  ['PHIL-P 250', 'Introductory Symbolic Logic', 3, 'FS', '', 'logic,philosophy,proofs', 3, 'GENED:AH'],
  ['ENG-L 202', 'Literary Interpretation', 3, 'FS', '', 'literature,writing,humanities', 3, 'GENED:AH'],
  ['CMLT-C 110', 'Writing the World', 3, 'FS', '', 'literature,writing,world cultures', 2, 'GENED:AH'],
  ['HIST-H 105', 'American History I', 3, 'FS', '', 'history,humanities,united states', 2, 'GENED:AH'],
  ['HIST-H 106', 'American History II', 3, 'FS', '', 'history,humanities,united states', 2, 'GENED:AH'],
  ['CLAS-C 205', 'Classical Mythology', 3, 'FS', '', 'mythology,classics,humanities', 2, 'GENED:AH'],
  ['MUS-M 174', 'Music for the Listener', 3, 'FS', '', 'music,arts,humanities', 2, 'GENED:AH'],
  ['THTR-T 100', 'Introduction to Theatre', 3, 'FS', '', 'theatre,arts,performance', 2, 'GENED:AH'],
  ['FINA-A 101', 'Ancient and Medieval Art', 3, 'F', '', 'art history,arts,humanities', 2, 'GENED:AH'],
];

const SOCIAL: Row[] = [
  ['PSY-P 101', 'Introductory Psychology I', 3, 'FSU', '', 'psychology,social science,behavior', 3, 'GENED:SH'],
  ['PSY-P 155', 'Introduction to Psychological and Brain Sciences', 3, 'FS', '', 'psychology,neuroscience,social science', 3, 'GENED:SH'],
  ['SOC-S 100', 'Introduction to Sociology', 3, 'FSU', '', 'sociology,social science,society', 2, 'GENED:SH'],
  ['POLS-Y 103', 'Introduction to American Politics', 3, 'FS', '', 'political science,policy,government', 2, 'GENED:SH'],
  ['ANTH-A 105', 'Human Origins and Prehistory', 3, 'FS', '', 'anthropology,archaeology,social science', 2, 'GENED:SH'],
  ['GEOG-G 110', 'Introduction to Human Geography', 3, 'FS', '', 'geography,social science,globalization', 2, 'GENED:SH'],
];

const SCIENCE: Row[] = [
  ['BIOL-L 100', 'Humans and the Biological World', 5, 'FS', '', 'biology,life sciences,laboratory', 3, 'GENED:NM'],
  ['BIOL-L 112', 'Foundations of Biology: Biological Mechanisms', 3, 'FS', '', 'biology,life sciences,genetics', 4, 'GENED:NM'],
  ['CHEM-C 117', 'Principles of Chemistry and Biochemistry I', 5, 'FS', 'MATH-M 118 | MATH-M 119 | MATH-M 211', 'chemistry,laboratory,physical science', 4, 'GENED:NM'],
  ['PHYS-P 201', 'General Physics I', 5, 'FS', 'MATH-M 119 | MATH-M 211', 'physics,laboratory,mechanics', 4, 'GENED:NM'],
  ['PHYS-P 221', 'Physics I', 5, 'FS', 'MATH-M 211', 'physics,mechanics,laboratory,calculus', 5, 'GENED:NM'],
  ['AST-A 100', 'The Solar System', 3, 'FS', '', 'astronomy,physical science,space', 2, 'GENED:NM'],
  ['EAS-E 111', 'Physical Geology', 4, 'FS', '', 'geology,earth science,laboratory', 3, 'GENED:NM'],
];

const WORLD: Row[] = [
  ['SPAN-S 100', 'Elementary Spanish I', 4, 'FSU', '', 'spanish,world languages,culture', 3, 'GENED:WC'],
  ['SPAN-S 150', 'Elementary Spanish II', 4, 'FSU', 'SPAN-S 100', 'spanish,world languages,culture', 3, 'GENED:WC'],
  ['SPAN-S 200', 'Second-Year Spanish I', 3, 'FS', 'SPAN-S 150', 'spanish,world languages,culture', 3, 'GENED:WC'],
  ['SPAN-S 250', 'Second-Year Spanish II', 3, 'FS', 'SPAN-S 200', 'spanish,world languages,culture', 3, 'GENED:WC'],
  ['FRIT-F 100', 'Elementary French I', 4, 'FS', '', 'french,world languages,culture', 3, 'GENED:WC'],
  ['FRIT-F 150', 'Elementary French II', 4, 'FS', 'FRIT-F 100', 'french,world languages,culture', 3, 'GENED:WC'],
  ['GER-G 100', 'Beginning German I', 4, 'FS', '', 'german,world languages,culture', 3, 'GENED:WC'],
  ['GER-G 150', 'Beginning German II', 4, 'FS', 'GER-G 100', 'german,world languages,culture', 3, 'GENED:WC'],
  ['INTL-I 100', 'Introduction to International Studies', 3, 'FS', '', 'international studies,globalization,culture', 2, 'GENED:WC'],
];

export const COURSES: Course[] = [
  ...expand(CSCI, S.csCourses),
  ...expand(INFO, S.infoCourses),
  ...expand(MATH, S.mathCourses),
  ...expand(STAT, S.collegeCourses),
  ...expand(ECON, S.collegeCourses),
  ...expand(COGS, S.collegeCourses),
  ...expand(BUS, S.collegeCourses),
  ...expand(WRITING, S.collegeCourses),
  ...expand(ARTS, S.genEdCourses),
  ...expand(SOCIAL, S.genEdCourses),
  ...expand(SCIENCE, S.genEdCourses),
  ...expand(WORLD, S.genEdCourses),
].sort((a, b) => a.id.localeCompare(b.id));

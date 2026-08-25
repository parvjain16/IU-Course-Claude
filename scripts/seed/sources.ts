import type { SourceRef, Verification } from '../../src/core/types.js';

export const RETRIEVED = '2026-08-24';
export const CATALOG_YEAR = '2025-2026';

/**
 * Every URL below is a real, public IU page. `verification` records how the
 * encoded value was obtained:
 *
 *  - search-corroborated : the value appeared in indexed content served from
 *                          this page.
 *  - needs-verification  : structural placeholder shaped like the real rule so
 *                          the engine can run; NOT confirmed against the page.
 *
 * `npm run data:refresh` re-parses these pages directly and promotes entries to
 * `source-quoted`. See docs/DATA.md.
 */
export function src(
  url: string,
  label: string,
  verification: Verification,
  quote?: string,
): SourceRef {
  return { url, label, retrievedAt: RETRIEVED, catalogYear: CATALOG_YEAR, verification, quote };
}

export const S = {
  csIndex: src(
    'https://bulletins.iu.edu/iub/sice/2025-2026/undergraduate/degree-programs/bs-computer-science/index.shtml',
    'IU Bulletin — B.S. in Computer Science (Luddy), 2025-2026',
    'search-corroborated',
  ),
  csBasic: src(
    'https://bulletins.iu.edu/iub/sice/2025-2026/undergraduate/degree-programs/bs-computer-science/basic-degree-req.shtml',
    'IU Bulletin — B.S. Computer Science, Basic Degree Requirements',
    'search-corroborated',
    'Students must successfully complete a minimum of 120 credit hours... minimum cumulative grade point average of 2.0 (C)... a minimum of 30 credit hours in courses at the 300-400 (junior-senior) level.',
  ),
  csMajor: src(
    'https://bulletins.iu.edu/iub/sice/2025-2026/undergraduate/degree-programs/bs-computer-science/luddy-degree-major-req.shtml',
    'IU Bulletin — B.S. Computer Science, Luddy Degree and Major Requirements',
    'search-corroborated',
    'The major requirements for computer science include core courses, computer science electives, math courses and specialization area courses.',
  ),
  csSpecializations: src(
    'https://bulletins.iu.edu/iub/sice/2025-2026/undergraduate/degree-programs/bs-computer-science/specializations.shtml',
    'IU Bulletin — B.S. Computer Science, Specializations',
    'search-corroborated',
  ),
  csGenEd: src(
    'https://bulletins.iu.edu/iub/sice/2025-2026/undergraduate/degree-programs/bs-computer-science/common-gen-ed-req.shtml',
    'IU Bulletin — B.S. Computer Science, Common Ground General Education',
    'search-corroborated',
  ),
  csCourses: src(
    'https://bulletins.iu.edu/iub/sice/2025-2026/undergraduate/courses/computer-science.shtml',
    'IU Bulletin — Luddy undergraduate course descriptions, Computer Science',
    'search-corroborated',
  ),
  infoBasic: src(
    'https://bulletins.iu.edu/iub/sice/2025-2026/undergraduate/degree-programs/bs-informatics/basic-degree-req.shtml',
    'IU Bulletin — B.S. in Informatics, Basic Requirements',
    'search-corroborated',
  ),
  infoCognates: src(
    'https://bulletins.iu.edu/iub/sice/2025-2026/undergraduate/degree-programs/bs-informatics/cognates.shtml',
    'IU Bulletin — B.S. Informatics, Cognates',
    'search-corroborated',
    'Cognate area courses cannot also count as informatics core courses or informatics advanced/elective courses.',
  ),
  infoCourses: src(
    'https://bulletins.iu.edu/iub/sice/2025-2026/undergraduate/courses/informatics.shtml',
    'IU Bulletin — Luddy undergraduate course descriptions, Informatics',
    'needs-verification',
  ),
  dsBasic: src(
    'https://bulletins.iu.edu/iub/sice/2025-2026/undergraduate/degree-programs/bs-data-science/basic-deg-req.shtml',
    'IU Bulletin — B.S. in Data Science, Basic Degree Requirements',
    'search-corroborated',
    'Students must successfully complete a minimum of 120 credit hours for the Bachelor of Data Science degree.',
  ),
  genEd: src(
    'https://gened.indiana.edu/requirements/index.html',
    'IU Bloomington General Education (Common Ground) requirements',
    'search-corroborated',
    'Students must successfully complete at least two courses, for a total of at least 6 cr., from the list of GenEd-approved Arts and Humanities courses... at least two courses, for a total of at least 5 cr., from the list of GenEd-approved N&M courses.',
  ),
  genEdCourses: src(
    'https://gened.indiana.edu/approved-courses/index.html',
    'IU Bloomington GenEd approved course search',
    'needs-verification',
  ),
  collegeBaCs: src(
    'https://bulletin.college.indiana.edu/programs/4245/CSCIBA/?program=CSCIBA',
    'College of Arts and Sciences Bulletin — B.A. in Computer Science',
    'needs-verification',
  ),
  collegeMathMinor: src(
    'https://bulletin.college.indiana.edu/programs/index.html?bulletin_term=4245&program=mathmin',
    'College of Arts and Sciences Bulletin — Minor in Mathematics',
    'needs-verification',
  ),
  csMinor: src(
    'https://cs.indiana.edu/programs/minor-computer-science.html',
    'IU Department of Computer Science — Minor in Computer Science',
    'needs-verification',
  ),
  luddyMinors: src(
    'https://luddy.iu.edu/academics/undergraduate/minors-certificates.html',
    'Luddy School — Undergraduate Certificates and Minors',
    'needs-verification',
  ),
  luddyHandbook: src(
    'https://iu.pressbooks.pub/luddyhandbook/chapter/computer-science-degree-requirements/',
    'Luddy Undergraduate Student Handbook — Computer Science Degree Requirements',
    'search-corroborated',
  ),
  courseBrowser: src(
    'https://utilities.registrar.indiana.edu/course-browser/',
    'IU Office of the Registrar — Course Browser (Schedule of Classes)',
    'needs-verification',
  ),
  mathCourses: src(
    'https://bulletin.college.indiana.edu/curriculum/course-descriptions.html?course-filter-unit=MATH',
    'College of Arts and Sciences Bulletin — Mathematics course descriptions',
    'needs-verification',
  ),
  collegeCourses: src(
    'https://bulletin.college.indiana.edu/curriculum/course-descriptions.html',
    'College of Arts and Sciences Bulletin — course descriptions',
    'needs-verification',
  ),
} satisfies Record<string, SourceRef>;

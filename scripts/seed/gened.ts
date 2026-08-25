import type { GenEdSpec } from '../../src/core/types.js';
import { attr, req } from './helpers.js';
import { CATALOG_YEAR, S, src } from './sources.js';

const wcSource = src(
  'https://gened.indiana.edu/requirements/world-languages-cultures.html',
  'IU Bloomington GenEd — World Languages and Cultures requirement',
  'needs-verification',
);

/**
 * IU Bloomington General Education ("Common Ground").
 *
 * The Foundations and Breadth of Inquiry credit floors below are corroborated
 * by indexed content from gened.indiana.edu. The World Languages and Cultures
 * rule is a placeholder: IU allows either language proficiency through the
 * second semester OR a set of culture-studies courses, and that branch is not
 * yet encoded.
 */
export const GENED: GenEdSpec[] = [
  {
    id: 'iub-common-ground',
    name: 'IU Bloomington General Education (Common Ground)',
    catalogYear: CATALOG_YEAR,
    requirement: req.all('gened', 'General Education — Common Ground', 'gened', S.genEd, [
      req.all('gened.foundations', 'Foundations', 'gened', S.genEd, [
        req.choose(
          'gened.foundations.composition',
          'English Composition',
          'gened',
          S.genEd,
          1,
          attr('GENED:EC'),
          3,
          { tags: ['foundation'] },
        ),
        req.choose(
          'gened.foundations.math',
          'Mathematical Modeling',
          'gened',
          S.genEd,
          1,
          attr('GENED:MM'),
          3,
          { tags: ['foundation'] },
        ),
      ]),
      req.all('gened.breadth', 'Breadth of Inquiry', 'gened', S.genEd, [
        req.choose(
          'gened.breadth.ah',
          'Arts and Humanities',
          'gened',
          S.genEd,
          2,
          attr('GENED:AH'),
          6,
          { notes: 'At least two GenEd-approved A&H courses totalling at least 6 credit hours.' },
        ),
        req.choose(
          'gened.breadth.sh',
          'Social and Historical Studies',
          'gened',
          S.genEd,
          2,
          attr('GENED:SH'),
          6,
          { notes: 'At least two GenEd-approved S&H courses totalling at least 6 credit hours.' },
        ),
        req.choose(
          'gened.breadth.nm',
          'Natural and Mathematical Sciences',
          'gened',
          S.genEd,
          2,
          attr('GENED:NM'),
          5,
          { notes: 'At least two GenEd-approved N&M courses totalling at least 5 credit hours.' },
        ),
      ]),
      req.choose(
        'gened.world',
        'World Languages and Cultures',
        'gened',
        wcSource,
        2,
        attr('GENED:WC'),
        6,
        {
          notes:
            'PLACEHOLDER. IU satisfies this with world-language proficiency through the second semester OR an approved set of culture-studies courses. Only the course-count shape is modelled — verify before relying on it.',
        },
      ),
    ]),
    sources: [S.genEd, S.genEdCourses, wcSource],
  },
];

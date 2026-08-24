import type { Course, CourseSelector } from './types.js';

/** Does a single course match a selector? Pure, deterministic, data-only. */
export function matchesSelector(course: Course, selector: CourseSelector): boolean {
  switch (selector.kind) {
    case 'list':
      return selector.courses.includes(course.id);
    case 'attribute':
      return course.attributes.includes(selector.attribute);
    case 'union':
      return selector.of.some((s) => matchesSelector(course, s));
    case 'pattern': {
      if (selector.exclude?.includes(course.id)) return false;
      if (selector.subjects && !selector.subjects.includes(course.subject)) return false;
      if (selector.prefixes) {
        const prefix = course.catalogNumber.trim().charAt(0).toUpperCase();
        if (!selector.prefixes.map((p) => p.toUpperCase()).includes(prefix)) return false;
      }
      if (selector.minNumber !== undefined && course.number < selector.minNumber) return false;
      if (selector.maxNumber !== undefined && course.number > selector.maxNumber) return false;
      return true;
    }
    default:
      return false;
  }
}

export function coursesMatching(courses: Course[], selector: CourseSelector): Course[] {
  return courses.filter((c) => matchesSelector(c, selector));
}

/** Human-readable rendering of a selector, used in explanations and the UI. */
export function describeSelector(selector: CourseSelector): string {
  switch (selector.kind) {
    case 'list':
      return selector.courses.join(', ');
    case 'attribute':
      return `courses carrying the ${selector.attribute} attribute`;
    case 'union':
      return selector.of.map(describeSelector).join(' or ');
    case 'pattern': {
      const parts: string[] = [];
      if (selector.subjects) parts.push(selector.subjects.join('/'));
      if (selector.prefixes) parts.push(`${selector.prefixes.join(', ')} courses`);
      if (selector.minNumber !== undefined && selector.maxNumber !== undefined) {
        parts.push(`numbered ${selector.minNumber}–${selector.maxNumber}`);
      } else if (selector.minNumber !== undefined) {
        parts.push(`numbered ${selector.minNumber} or above`);
      } else if (selector.maxNumber !== undefined) {
        parts.push(`numbered ${selector.maxNumber} or below`);
      }
      return parts.join(' ') || 'any course';
    }
    default:
      return 'any course';
  }
}

import type { WebArchive, WebPerson } from './archive.generated';
import { followupSources } from './followupSources.ts';

export const questionStatus = {
  answered: { label: 'Answered', color: '#32664a' },
  evidence: { label: 'Evidence found', color: '#315f89' },
  open: { label: 'Open', color: '#78511b' },
  unresolved: { label: 'Unresolved', color: '#95415f' },
} as const;
export type QuestionStatus = keyof typeof questionStatus;
export type ResearchQuestion = {
  id: string;
  title: string;
  detail: string;
  status: QuestionStatus;
  sources: string[];
  related: string[];
  lookups?: ReturnType<typeof followupSources>;
};

const documented = new Set(['recorded', 'documented', 'transcription-supported']);
const uncertain = new Set(['disputed', 'approximate', 'uncertain', 'unresolved']);
const direct = new Set(['parent-child', 'sibling', 'spouse', 'former-spouse',
  'grandparent-grandchild', 'great-grandparent-great-grandchild']);

// Stable published links do not expose source wording or private questionnaire IDs in the URL.
function questionKey(prefix: string, value: string): string {
  let hash = 0x811c9dc5;
  for (const code of value) hash = Math.imul(hash ^ code.codePointAt(0)!, 0x01000193);
  return `${prefix}-${(hash >>> 0).toString(36)}`;
}

/** Project already-public evidence only; never import questionnaire or private progress ledgers. */
export function publicQuestions(row: WebPerson, archive: WebArchive): ResearchQuestion[] {
  if (!row.profile.search_allowed) return [];
  const id = row.person.id;
  const approved = new Set(archive.people.filter(person => person.profile.search_allowed).map(person => person.person.id));
  const registered = new Set(archive.sources.map(source => source.id));
  const sourcesFor = (sources: readonly string[]) => [...new Set(sources.filter(source => registered.has(source)))];
  const questions = new Map<string, ResearchQuestion>();
  const add = (question: ResearchQuestion) => { if (!questions.has(question.id)) questions.set(question.id, question); };
  const life = row.lifespan;
  if (life) {
    const sources = sourcesFor(life.sources);
    for (const [kind, year, range, estimated] of [
      ['birth', life.birth_year, life.birth_year_range, life.estimated_birth],
      ['death', life.death_year, life.death_year_range, life.estimated_death],
    ] as const) {
      if (!sources.length || (year == null && !range)) continue;
      const found = year == null || estimated;
      add({ id: kind, title: kind === 'birth' ? 'What year was this person born?' : 'What year did this person die?',
        detail: year == null ? `The published profile gives a range: ${range?.join('–')}.`
          : found ? `The published profile estimates ${year}.` : `The published profile records ${year}.`,
        status: found ? 'evidence' : 'answered', sources, related: [] });
    }
  }
  for (const event of row.events) {
    const sources = sourcesFor(event.sources ?? []);
    if (!sources.length || (!documented.has(event.status) && !uncertain.has(event.status))) continue;
    const details = (archive.timeline_details ?? []).filter(detail =>
      detail.person_id === id && detail.date === event.date && detail.claim === event.event && sources.includes(detail.source_id));
    const related = [...new Set(details.flatMap(detail => detail.related).filter(person => person !== id && approved.has(person)))];
    add({ id: questionKey('record', [event.date, event.event, ...sources].join('|')),
      title: `What does this record say? ${event.event}`, detail: event.date,
      status: uncertain.has(event.status) ? 'unresolved' : 'evidence', sources, related });
  }
  const relatives = archive.edges.filter(edge => (edge.a === id || edge.b === id) && direct.has(edge.kind)
    && documented.has(edge.status) && sourcesFor(edge.sources).length > 0 && approved.has(edge.a) && approved.has(edge.b));
  if (relatives.length) {
    add({ id: 'relationships', title: 'Which relatives are named in cited relationships?',
      detail: 'These links are recorded in the public archive; shared locations or surnames do not add relatives.',
      status: 'evidence', sources: sourcesFor(relatives.flatMap(edge => edge.sources)),
      related: [...new Set(relatives.map(edge => edge.a === id ? edge.b : edge.a).filter(person => person !== id))] });
  }
  for (const step of row.profile.next_steps ?? []) {
    add({ id: questionKey('open', step), title: step, detail: 'This is a published follow-up, not a finding.',
      status: 'open', sources: [], related: [], lookups: followupSources(id, step) });
  }
  return [...questions.values()];
}

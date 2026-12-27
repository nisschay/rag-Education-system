/**
 * Demo mode: sample courses that work with no account and no server.
 *
 * The suggested questions have answers written in advance. Any other question runs a real
 * keyword search over the sample files, because there is no AI model in the browser.
 */
import { DEMO_COURSES } from '@/lib/demo-data';

const STORAGE_KEY = 'rag-demo';
const COMMON_WORDS = new Set(
  'the and for are was does how what when where which who why with from this that can you explain tell about into its have has'.split(' '),
);

const load = () => JSON.parse(sessionStorage.getItem(STORAGE_KEY));
const save = (messages) => sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages));

export const isDemo = () => sessionStorage.getItem(STORAGE_KEY) !== null;
export const startDemo = () => isDemo() || save({});
export const stopDemo = () => sessionStorage.removeItem(STORAGE_KEY);

const findCourse = (id) => DEMO_COURSES.find((course) => course.id === Number(id));
const fileNames = (course) => [...new Set(course.passages.map(([file]) => file))];

export const demoQuestions = (id) => findCourse(id)?.answers.map(({ question }) => question) ?? [];

const describe = (course) => ({
  id: course.id,
  name: course.name,
  description: course.description,
  file_count: fileNames(course).length,
});

export async function demoRequest(method, path) {
  const [, , , id, resource] = path.split('/');
  if (!id) {
    return DEMO_COURSES.map(describe);
  }

  const course = findCourse(id);
  if (!course) {
    throw new Error('Course not found.');
  }
  if (resource === 'files') {
    return fileNames(course).map((name, index) => ({ id: index, name, status: 'ready' }));
  }
  if (resource === 'messages') {
    if (method === 'DELETE') {
      save({ ...load(), [id]: [] });
      return undefined;
    }
    return load()[id] ?? [];
  }
  return describe(course);
}

const stems = (text) =>
  new Set(
    (text.toLowerCase().match(/[a-z]{3,}/g) ?? [])
      .filter((word) => !COMMON_WORDS.has(word))
      .map((word) => word.replace(/(ies|es|s|ing|ed)$/, '')),
  );

function searchPassages(course, question) {
  const wanted = stems(question);
  return course.passages
    .map((passage) => ({ passage, score: [...stems(passage.join(' '))].filter((word) => wanted.has(word)).length }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ passage }) => passage);
}

function answerFor(course, question) {
  const prepared = course.answers.find((item) => item.question === question);
  if (prepared) {
    return [prepared.answer, prepared.sources.map((index) => course.passages[index])];
  }
  const passages = searchPassages(course, question);
  if (passages.length === 0) {
    return ['Nothing in the sample files matches that. Try one of the suggested questions, or ask about the topics in the files.', []];
  }
  const quotes = passages.map(([, , text], index) => `> ${text} [${index + 1}]`).join('\n\n');
  return [`The demo has no AI model to write an answer, so here are the passages it would work from:\n\n${quotes}`, passages];
}

export async function demoAsk(id, question, onText) {
  const [content, passages] = answerFor(findCourse(id), question);
  for (const piece of content.match(/\S+\s*/g)) {
    onText(piece);
    await new Promise((resolve) => setTimeout(resolve, 12));
  }

  const messages = load() ?? {};
  const history = messages[id] ?? [];
  const sources = passages.map(([file, label, text], index) => ({ number: index + 1, file, label, text }));
  const added = [
    { id: history.length + 1, role: 'user', content: question, sources: [] },
    { id: history.length + 2, role: 'assistant', content, sources },
  ];
  if (isDemo()) {
    save({ ...messages, [id]: [...history, ...added] });
  }
  return added;
}

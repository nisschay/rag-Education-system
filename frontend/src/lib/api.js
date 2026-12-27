import { demoAsk, demoRequest, isDemo } from '@/lib/demo';

// Without VITE_API_URL a build expects the API on its own address, as in docker-compose.
const API_URL = (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? 'http://localhost:8000' : '')).replace(/\/$/, '');
const SESSION_KEY = 'rag-session';

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export function loadSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
}

export function saveSession(session) {
  if (session) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } else {
    localStorage.removeItem(SESSION_KEY);
  }
}

let onSignedOut = () => {};

/** Called when the server no longer accepts the saved session. */
export function setSignedOutHandler(handler) {
  onSignedOut = handler;
}

async function send(method, path, { json, form } = {}) {
  const token = loadSession()?.token;
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(json && { 'Content-Type': 'application/json' }),
      },
      body: json ? JSON.stringify(json) : form,
    });
  } catch {
    throw new ApiError('Could not reach the server. It may be waking up, so try again in a minute.');
  }

  if (!response.ok) {
    const { detail } = await response.json().catch(() => ({}));
    if (response.status === 401 && token) {
      onSignedOut();
    }
    // Validation problems arrive as a list.
    const message = Array.isArray(detail) ? detail[0]?.msg?.replace(/^Value error, /, '') : detail;
    throw new ApiError(message || `The server could not complete this request (error ${response.status}).`, response.status);
  }
  return response;
}

async function request(method, path, options) {
  if (isDemo()) {
    return demoRequest(method, path);
  }
  const response = await send(method, path, options);
  return response.status === 204 ? undefined : response.json();
}

export const register = (name, email, password) =>
  request('POST', '/api/auth/register', { json: { name, email, password } });
export const login = (email, password) => request('POST', '/api/auth/login', { json: { email, password } });
export const googleLogin = (credential) => request('POST', '/api/auth/google', { json: { credential } });

export const getCourses = () => request('GET', '/api/courses');
export const getCourse = (id) => request('GET', `/api/courses/${id}`);
export const createCourse = (name, description) => request('POST', '/api/courses', { json: { name, description } });
export const deleteCourse = (id) => request('DELETE', `/api/courses/${id}`);

export const getFiles = (courseId) => request('GET', `/api/courses/${courseId}/files`);
export const deleteFile = (courseId, fileId) => request('DELETE', `/api/courses/${courseId}/files/${fileId}`);
export function uploadFiles(courseId, files) {
  const form = new FormData();
  files.forEach((file) => form.append('files', file));
  return request('POST', `/api/courses/${courseId}/files`, { form });
}

export const getMessages = (courseId) => request('GET', `/api/courses/${courseId}/messages`);
export const clearMessages = (courseId) => request('DELETE', `/api/courses/${courseId}/messages`);

/** Calls onText with each piece of the answer, and resolves to the two saved messages. */
export async function ask(courseId, question, onText) {
  if (isDemo()) {
    return demoAsk(courseId, question, onText);
  }

  const response = await send('POST', `/api/courses/${courseId}/messages`, { json: { question } });
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      // One network chunk can end in the middle of an event, so keep the unfinished part.
      const events = (buffer + value).split('\n\n');
      buffer = events.pop();
      for (const event of events) {
        const data = JSON.parse(event.slice('data: '.length));
        if (data.error) {
          throw new ApiError(data.error);
        }
        if (data.messages) {
          return data.messages;
        }
        onText(data.text);
      }
    }
  } catch (error) {
    throw error instanceof ApiError ? error : new ApiError('The connection dropped before the answer finished. Try again.');
  }
  throw new ApiError('The connection dropped before the answer finished. Try again.');
}

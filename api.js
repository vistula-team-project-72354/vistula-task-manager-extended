/* Task Manager Extended - Supabase REST access layer
 * Kateryna Kalyna, Vistula student ID 72354
 *
 * Exposes window.TaskData with the same interface as the shared api.js of the
 * team project, so any page in either repository can use it unchanged:
 *
 *   TaskData.categories()                 -> all categories, ordered by name
 *   TaskData.tasks(category, completed)   -> tasks, both filters optional
 *   TaskData.task(id)                     -> one task, freshly read
 *   TaskData.saveCategory(name)           -> created category
 *   TaskData.saveTask(fields, id)         -> created or updated task
 *   TaskData.deleteTask(id)               -> deleted task
 */
'use strict';

window.TaskData = (() => {
  const TIMEOUT = 20000;
  const PAGE_SIZE = 100;

  async function request(url, options = {}) {
    let response;
    try {
      response = await fetch(url, {
        ...options,
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUT)
      });
    } catch (error) {
      throw new Error(error.name === 'TimeoutError'
        ? 'The request timed out. Refresh the page before retrying a change.'
        : 'Cannot reach the database. Check your connection and the project URL in config.json.');
    }

    const value = response.status === 204 ? [] : await response.json().catch(() => null);

    if (!response.ok) {
      const hint = response.status === 401 || response.status === 403
        ? ' Check the publishable key and the row level security policies.'
        : response.status === 404
          ? ' Run database.sql in the Supabase SQL Editor first.'
          : '';
      throw new Error(`${value?.message || `Request failed (${response.status}).`}${hint}`);
    }
    if (value === null) throw new Error('The database returned an invalid response.');
    return value;
  }

  // config.json carries only public values: the project URL, the publishable
  // key and the two table names. No secret key is ever shipped to the browser.
  const config = request('./config.json').then((value) => {
    const url = String(value.supabaseUrl || '').replace(/\/$/, '');
    if (!/^https:\/\/[a-z\d-]+\.supabase\.co$/.test(url) ||
        !/^sb_publishable_[\w-]+$/.test(value.supabasePublishableKey || '') ||
        value.tableName !== 'extended_tasks' ||
        value.categoryTable !== 'extended_categories') {
      throw new Error('Configure the demonstration database in config.json.');
    }
    return { ...value, supabaseUrl: url };
  });

  async function data(resource, method, params, body) {
    const settings = await config;
    const table = resource === 'tasks' ? settings.tableName : settings.categoryTable;
    const url = new URL(`/rest/v1/${table}`, settings.supabaseUrl);
    url.search = new URLSearchParams(params);

    const headers = { apikey: settings.supabasePublishableKey };
    if (method !== 'GET') {
      headers['Content-Type'] = 'application/json';
      headers.Prefer = 'return=representation';
    }
    return request(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  }

  // Supabase caps a single response, so read every page until one is short.
  async function all(resource, params) {
    const rows = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const page = await data(resource, 'GET', { ...params, limit: PAGE_SIZE, offset });
      rows.push(...page);
      if (page.length < PAGE_SIZE) return rows;
    }
  }

  async function write(resource, method, id, fields) {
    const rows = await data(resource, method, id === null ? {} : { id: `eq.${id}` }, fields);
    if (rows.length !== 1) {
      throw new Error('The record changed or is no longer available. Refresh the page and retry.');
    }
    return rows[0];
  }

  return {
    categories: () => all('categories', { select: '*', order: 'name.asc,id.asc' }),

    tasks(category = '', completed = '') {
      // The embedded resource follows the category_id foreign key, so each task
      // arrives with its category name in task.categories.name.
      const query = { select: '*,categories:extended_categories(name)', order: 'id.desc' };
      if (category) query.category_id = `eq.${category}`;
      if (completed) query.completed = `eq.${completed}`;
      return all('tasks', query);
    },

    task: async (id) => (await data('tasks', 'GET', { select: '*', id: `eq.${id}` }))[0],

    saveCategory: (name) => write('categories', 'POST', null, { name }),
    saveTask: (fields, id = null) => write('tasks', id === null ? 'POST' : 'PATCH', id, fields),
    deleteTask: (id) => write('tasks', 'DELETE', id)
  };
})();

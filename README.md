# Task Manager Extended

Practical Assignment - Advanced Task Manager & Team Collaboration
Vistula University, Team Project IT

**Author:** Kateryna Kalyna
**Student ID:** 72354

A task manager built with plain HTML, CSS and JavaScript. It has no build step
and no framework: the pages are served as static files by GitHub Pages and talk
straight to the Supabase REST API from the browser.

## Live application

| | |
| --- | --- |
| Application | https://vistula-team-project-72354.github.io/vistula-task-manager-extended/ |
| Statistics page | https://vistula-team-project-72354.github.io/vistula-task-manager-extended/statistics.html |
| Repository | https://github.com/vistula-team-project-72354/vistula-task-manager-extended |
| Basic task manager (previous assignment) | https://github.com/vistula-team-project-72354/vistula-task-manager |

## Features

- List every task, newest first
- Create, edit and delete a task
- Toggle a task between **completed** and **incomplete**
- Create categories
- Assign a category to a task, and change it later
- Show the category name on every task in the list
- Filter by category and by status **at the same time**; both filters are sent
  to the REST API together, so they combine instead of replacing each other
- Everything is stored in Supabase, so the data survives a page reload

## Files

| File | Purpose |
| --- | --- |
| `index.html` | The task manager page |
| `app.js` | Page logic: forms, list rendering, filters |
| `api.js` | REST access layer, exposes `window.TaskData` |
| `statistics.html` | Statistics page, added by Rybka Denys (student 71661) |
| `statistics.js` | Statistics page logic, added by Rybka Denys |
| `style.css` | Styles, responsive down to a phone screen |
| `config.json` | Public Supabase project URL, publishable key and table names |
| `database.sql` | The SQL that creates the two tables and the RLS policies |
| `info.json` | `studentId`, `applicationName`, `version` |

`info.json`:

```json
{
  "studentId": "72354",
  "applicationName": "Task Manager Extended",
  "version": "1.0.0"
}
```

`config.json` holds only values that are safe in a public repository: the
project URL, the **publishable** (anonymous) key and the two table names. The
secret service role key is never used by this application and is not stored
anywhere in this repository.

## Database

The demonstration project is live and seeded: four categories, four tasks, and
`Reading` deliberately left with no tasks so the statistics page has a
zero-count category to show.


Two new tables, kept separate from the `tasks` table of the basic assignment so
both applications keep working. The full script is in
[`database.sql`](database.sql); run it once in the Supabase SQL Editor.

### `extended_categories` - the "one" side

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `bigint` | Primary key, generated always as identity |
| `name` | `text` | Required, unique, 1-80 characters. A second unique index on `lower(btrim(name))` stops `Work` and `work` both existing |

### `extended_tasks` - the "many" side

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `bigint` | Primary key, generated always as identity |
| `title` | `text` | Required, 1-160 characters |
| `description` | `text` | Optional, up to 2000 characters |
| `completed` | `boolean` | Required, defaults to `false` |
| `category_id` | `bigint` | **Required foreign key** to `extended_categories (id)`, `on update cascade on delete restrict`. Indexed |

### The one-to-many relationship

One category has many tasks; each task belongs to exactly one category.

```
extended_categories (1) ──< extended_tasks (many)
         id          ←──── category_id   NOT NULL REFERENCES extended_categories (id)
```

`category_id` is `NOT NULL`, so a task can never exist without a category, and
`on delete restrict` stops a category from being removed while tasks still
point at it. Because the foreign key is declared, PostgREST can return the
parent row inside the child row, which is what the application uses to show the
category name next to each task:

```
select=*,categories:extended_categories(name)
```

### Row Level Security

RLS is enabled on both tables. This is a **demonstration** database, so the
anonymous role is deliberately allowed to read and change the demonstration
data - use test data only, never real personal data. The grants are still kept
as narrow as the assignment allows:

| Table | `select` | `insert` | `update` | `delete` |
| --- | --- | --- | --- | --- |
| `extended_categories` | yes | yes (`name` only) | no | no |
| `extended_tasks` | yes | yes | yes | yes |

Categories can be created but never edited or deleted through the API, so no
task can lose the row its foreign key points at.

## REST API examples

`<PROJECT_URL>` is the `supabaseUrl` from `config.json` and `<PUBLISHABLE_KEY>`
is its `supabasePublishableKey`. Both are public values.

**All categories, ordered by name**

```http
GET <PROJECT_URL>/rest/v1/extended_categories?select=*&order=name.asc,id.asc
apikey: <PUBLISHABLE_KEY>
```

**All tasks with the name of their category**

```http
GET <PROJECT_URL>/rest/v1/extended_tasks?select=*,categories:extended_categories(name)&order=id.desc
apikey: <PUBLISHABLE_KEY>
```

**Both filters at once - incomplete tasks in category 2**

```http
GET <PROJECT_URL>/rest/v1/extended_tasks?select=*,categories:extended_categories(name)&category_id=eq.2&completed=eq.false
apikey: <PUBLISHABLE_KEY>
```

**Create a category**

```http
POST <PROJECT_URL>/rest/v1/extended_categories
apikey: <PUBLISHABLE_KEY>
Content-Type: application/json
Prefer: return=representation

{ "name": "Reading" }
```

**Create a task in a category**

```http
POST <PROJECT_URL>/rest/v1/extended_tasks
apikey: <PUBLISHABLE_KEY>
Content-Type: application/json
Prefer: return=representation

{ "title": "Finish the report", "description": null, "completed": false, "category_id": 2 }
```

**Mark a task completed**

```http
PATCH <PROJECT_URL>/rest/v1/extended_tasks?id=eq.7
apikey: <PUBLISHABLE_KEY>
Content-Type: application/json
Prefer: return=representation

{ "completed": true }
```

**Move a task to another category**

```http
PATCH <PROJECT_URL>/rest/v1/extended_tasks?id=eq.7
apikey: <PUBLISHABLE_KEY>
Content-Type: application/json
Prefer: return=representation

{ "category_id": 3 }
```

**Delete a task**

```http
DELETE <PROJECT_URL>/rest/v1/extended_tasks?id=eq.7
apikey: <PUBLISHABLE_KEY>
Prefer: return=representation
```

A full example with `curl`:

```bash
curl "<PROJECT_URL>/rest/v1/extended_tasks?select=*,categories:extended_categories(name)&completed=eq.false" \
  -H "apikey: <PUBLISHABLE_KEY>"
```

## The shared `TaskData` interface

`api.js` in this repository exposes exactly the same interface as `api.js` in
the partner repository, so a page written against one works in the other
without being changed. That is what lets the statistics page move between the
two repositories.

| Method | Returns |
| --- | --- |
| `TaskData.categories()` | Every category, ordered by name |
| `TaskData.tasks(category = '', completed = '')` | Tasks with the embedded category name; both arguments are optional filters |
| `TaskData.task(id)` | One task, read fresh |
| `TaskData.saveCategory(name)` | The created category |
| `TaskData.saveTask(fields, id = null)` | The created (`id === null`) or updated task |
| `TaskData.deleteTask(id)` | The deleted task |

## Team collaboration

This assignment is done together with **Rybka Denys, student ID 71661**.

Each of us contributed the statistics page to the other's repository.

| Pull request | Direction | Content | Status |
| --- | --- | --- | --- |
| [vistula-team-project-71661/vistula-task-manager-extended#1](https://github.com/vistula-team-project-71661/vistula-task-manager-extended/pull/1) | 72354 → 71661 | `statistics.html` and `statistics.js` for the partner's application, showing student ID 72354 | **Merged** |
| [vistula-team-project-72354/vistula-task-manager-extended#1](https://github.com/vistula-team-project-72354/vistula-task-manager-extended/pull/1) | 71661 → 72354 | `statistics.html` and `statistics.js` for this application, showing student ID 71661 | **Merged** |

The incoming pull request was reviewed and tested against this repository's own
Supabase configuration before it was merged: the page reports the right totals,
lists `Reading` with a count of zero, and the **Refresh Statistics** button was
confirmed to re-read the REST API rather than redraw cached numbers.

Both pages read through the shared `TaskData` interface, which is why the same
page works in either repository against either demonstration database. The
footer of `index.html` links to `statistics.html`.

## Running it locally

The pages read `config.json` with `fetch`, so opening `index.html` straight
from the file system does not work. Serve the folder over HTTP instead:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000/`.

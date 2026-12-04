/* Task Manager Extended - page logic
 * Kateryna Kalyna, Vistula student ID 72354
 * Reads and writes through window.TaskData (see api.js).
 */
'use strict';

(() => {
  const byId = (id) => document.getElementById(id);

  const taskForm = byId('task-form');
  const taskFields = byId('task-fields');
  const titleInput = byId('task-title');
  const descriptionInput = byId('task-description');
  const categorySelect = byId('task-category');

  const categoryForm = byId('category-form');
  const categoryFields = byId('category-fields');
  const categoryNameInput = byId('category-name');

  const categoryFilter = byId('category-filter');
  const statusFilter = byId('status-filter');
  const clearFilters = byId('clear-filters');

  const list = byId('task-list');
  const status = byId('status-message');
  const refreshButton = byId('refresh-tasks');

  let categories = [];
  let tasks = [];
  let editingId = null;
  let busy = false;

  function message(text, kind = 'success') {
    status.textContent = text;
    status.dataset.kind = kind;
    status.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  }

  function setBusy(value) {
    busy = value;
    taskFields.disabled = value;
    categoryFields.disabled = value;
    refreshButton.disabled = value;
    categoryFilter.disabled = value;
    statusFilter.disabled = value;
    list.setAttribute('aria-busy', String(value));
    list.querySelectorAll('button').forEach((button) => { button.disabled = value; });
  }

  async function run(action) {
    if (busy) return false;
    setBusy(true);
    try {
      await action();
      return true;
    } catch (error) {
      message(error.message, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  }

  function categoryName(task) {
    if (task.categories && task.categories.name) return task.categories.name;
    const match = categories.find((entry) => String(entry.id) === String(task.category_id));
    return match ? match.name : 'Uncategorised';
  }

  function renderCategoryOptions() {
    // The form needs a real choice, because category_id is a required column.
    const keptChoice = categorySelect.value;
    const options = categories.map((category) => {
      const option = document.createElement('option');
      option.value = String(category.id);
      option.textContent = category.name;
      return option;
    });

    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = categories.length ? 'Choose a category' : 'Add a category first';
    placeholder.disabled = true;
    categorySelect.replaceChildren(placeholder, ...options);
    categorySelect.value = categories.some((c) => String(c.id) === keptChoice) ? keptChoice : '';

    const keptFilter = categoryFilter.value;
    const all = document.createElement('option');
    all.value = '';
    all.textContent = 'All categories';
    categoryFilter.replaceChildren(all, ...options.map((option) => option.cloneNode(true)));
    categoryFilter.value = categories.some((c) => String(c.id) === keptFilter) ? keptFilter : '';
  }

  function renderTasks() {
    const template = byId('task-template');
    const fragment = document.createDocumentFragment();

    for (const task of tasks) {
      const item = template.content.firstElementChild.cloneNode(true);
      item.dataset.id = String(task.id);
      item.classList.toggle('is-completed', task.completed);
      item.querySelector('.task-title').textContent = task.title;
      item.querySelector('.task-description').textContent = task.description || '';
      item.querySelector('.task-status').textContent = task.completed ? 'Completed' : 'Incomplete';
      item.querySelector('.task-category').textContent = categoryName(task);
      item.querySelector('.task-number').textContent = `#${task.id}`;

      const toggle = item.querySelector('.toggle-task');
      toggle.textContent = task.completed ? 'Mark incomplete' : 'Mark complete';
      toggle.setAttribute('aria-pressed', String(task.completed));
      fragment.append(item);
    }

    list.replaceChildren(fragment);

    const completed = tasks.filter((task) => task.completed).length;
    const filtered = Boolean(categoryFilter.value || statusFilter.value);
    byId('task-count').textContent = String(tasks.length);
    byId('task-summary').textContent = tasks.length
      ? `${tasks.length - completed} to do \u00b7 ${completed} completed${filtered ? ' \u00b7 filtered view' : ''}`
      : 'No tasks to show.';
    byId('empty-state').hidden = tasks.length !== 0;
    clearFilters.hidden = !filtered;
  }

  function resetTaskForm() {
    editingId = null;
    taskForm.reset();
    titleInput.setCustomValidity('');
    categorySelect.value = '';
    byId('form-heading').textContent = 'New task';
    byId('task-submit').textContent = 'Add task +';
    byId('cancel-edit').hidden = true;
  }

  async function loadTasks() {
    tasks = await window.TaskData.tasks(categoryFilter.value, statusFilter.value);
    renderTasks();
  }

  async function loadEverything() {
    categories = await window.TaskData.categories();
    renderCategoryOptions();
    await loadTasks();
    message(categories.length
      ? 'Your task list is up to date.'
      : 'No categories yet. Add one before creating a task.');
  }

  titleInput.addEventListener('input', () => titleInput.setCustomValidity(''));

  taskForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const title = titleInput.value.trim();
    if (!title) {
      titleInput.setCustomValidity('Please enter a task title.');
      titleInput.reportValidity();
      return;
    }
    if (!categorySelect.value) {
      categorySelect.setCustomValidity('Please choose a category.');
      categorySelect.reportValidity();
      categorySelect.setCustomValidity('');
      return;
    }

    run(async () => {
      const isEditing = editingId !== null;
      const fields = {
        title,
        description: descriptionInput.value.trim() || null,
        category_id: Number(categorySelect.value)
      };
      if (!isEditing) fields.completed = false;

      await window.TaskData.saveTask(fields, isEditing ? editingId : null);
      resetTaskForm();
      await loadTasks();
      message(isEditing ? 'Task updated.' : 'Task added. One step closer!');
    });
  });

  categoryForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = categoryNameInput.value.trim();
    if (!name) {
      categoryNameInput.reportValidity();
      return;
    }

    run(async () => {
      const created = await window.TaskData.saveCategory(name);
      categories = await window.TaskData.categories();
      renderCategoryOptions();
      categoryNameInput.value = '';
      if (!categorySelect.value) categorySelect.value = String(created.id);
      renderTasks();
      message(`Category "${created.name}" added.`);
    });
  });

  list.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    const item = button && button.closest('.task-item');
    if (!item || busy) return;

    const id = item.dataset.id;
    const task = tasks.find((entry) => String(entry.id) === id);
    if (!task) return;

    if (button.classList.contains('edit-task')) {
      run(async () => {
        const latest = await window.TaskData.task(id);
        if (!latest) throw new Error('This task no longer exists. Refresh the task list.');
        editingId = id;
        titleInput.value = latest.title;
        descriptionInput.value = latest.description || '';
        categorySelect.value = String(latest.category_id);
        titleInput.setCustomValidity('');
        byId('form-heading').textContent = 'Edit task';
        byId('task-submit').textContent = 'Save changes';
        byId('cancel-edit').hidden = false;
        message('Editing task. Change the title, details or category, then save.');
      }).then((ok) => { if (ok && editingId === id) titleInput.focus(); });
    } else if (button.classList.contains('toggle-task')) {
      run(async () => {
        const saved = await window.TaskData.saveTask({ completed: !task.completed }, id);
        if (statusFilter.value) {
          await loadTasks();
        } else {
          tasks = tasks.map((entry) => (String(entry.id) === id ? { ...entry, ...saved } : entry));
          renderTasks();
        }
        message(saved.completed ? 'Task completed. Nicely done!' : 'Task marked incomplete.');
      });
    } else if (button.classList.contains('delete-task')) {
      if (!window.confirm('Delete this task? This cannot be undone.')) return;
      run(async () => {
        await window.TaskData.deleteTask(id);
        if (editingId === id) resetTaskForm();
        await loadTasks();
        message('Task deleted.');
      });
    }
  });

  byId('cancel-edit').addEventListener('click', () => {
    resetTaskForm();
    message('Edit cancelled.');
  });

  // Both filters are sent to the REST API together, so they always combine.
  const applyFilters = () => run(async () => {
    await loadTasks();
    message('Filters applied.');
  });
  categoryFilter.addEventListener('change', applyFilters);
  statusFilter.addEventListener('change', applyFilters);

  clearFilters.addEventListener('click', () => {
    categoryFilter.value = '';
    statusFilter.value = '';
    applyFilters();
  });

  refreshButton.addEventListener('click', () => run(loadEverything));

  run(loadEverything);
})();

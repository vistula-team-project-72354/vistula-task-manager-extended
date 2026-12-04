'use strict';

const statsElement = id => document.getElementById(id);
const refreshStatistics = statsElement('refresh-statistics');

async function loadStatistics() {
  refreshStatistics.disabled = true;
  const status = statsElement('statistics-status');
  status.textContent = 'Loading statistics…';
  status.dataset.kind = '';
  try {
    const [categories, tasks] = await Promise.all([TaskData.categories(), TaskData.tasks()]);
    const counts = new Map(categories.map(item => [String(item.id), 0]));
    let completed = 0;
    for (const task of tasks) {
      if (task.completed) completed += 1;
      const id = String(task.category_id);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const percent = tasks.length ? 100 * completed / tasks.length : 0;
    statsElement('total-count').textContent = String(tasks.length);
    statsElement('completed-count').textContent = String(completed);
    statsElement('incomplete-count').textContent = String(tasks.length - completed);
    statsElement('completion-rate').textContent = `${percent.toFixed(1)}%`;
    const rows = categories.map(item => {
      const row = document.createElement('li');
      row.textContent = `${item.name}: ${counts.get(String(item.id))}`;
      return row;
    });
    statsElement('category-counts').replaceChildren(...rows);
    statsElement('statistics-content').hidden = false;
    status.textContent = 'Statistics updated.';
    status.dataset.kind = 'success';
  } catch (error) {
    status.dataset.kind = 'error';
    status.textContent = error.message;
  } finally {
    refreshStatistics.disabled = false;
  }
}

refreshStatistics.addEventListener('click', loadStatistics);
loadStatistics();

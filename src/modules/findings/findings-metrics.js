/** Indicadores del panel, calculados en memoria sobre hallazgos decorados. */

import { addDays, startOfDay } from '../../core/format.js';
import {
  FINDING_STATUSES,
  isInProgressStatus,
  isTerminalStatus,
} from './statuses.js';

export function computeDashboard(findings, { now = new Date(), photosTotal = 0 } = {}) {
  const list = Array.isArray(findings) ? findings : [];
  const total = list.length;
  const open = list.filter((finding) => finding.status === 'abierto').length;
  const inProgress = list.filter((finding) => isInProgressStatus(finding.status)).length;
  const closed = list.filter((finding) => finding.status === 'cerrado').length;
  const cancelled = list.filter((finding) => finding.status === 'anulado').length;
  const active = total - cancelled;

  const criticalOpen = list.filter(
    (finding) => Number(finding.priorityLevel) === 1 && !isTerminalStatus(finding.status),
  ).length;
  const withoutResponsible = list.filter(
    (finding) => !finding.responsibleId && !isTerminalStatus(finding.status),
  ).length;

  const weekStart = startOfDay(addDays(now, -6));
  const thisWeek = list.filter((finding) => {
    const date = new Date(finding.occurredAt);
    return !Number.isNaN(date.getTime()) && date >= weekStart;
  }).length;

  const day = 24 * 60 * 60 * 1000;
  const ages = list
    .filter((finding) => finding.status === 'cerrado' && finding.createdAt && finding.closedAt)
    .map((finding) => (new Date(finding.closedAt) - new Date(finding.createdAt)) / day)
    .filter((value) => Number.isFinite(value) && value >= 0);
  const averageCloseDays = ages.length
    ? Math.round((ages.reduce((sum, value) => sum + value, 0) / ages.length) * 10) / 10
    : null;

  const lastUpdated = list.reduce(
    (latest, finding) => (finding.updatedAt && finding.updatedAt > latest ? finding.updatedAt : latest),
    '',
  );

  const byStatus = FINDING_STATUSES.map((status) => ({
    ...status,
    count: list.filter((finding) => finding.status === status.code).length,
  }));

  const groupCounts = (keyOf, metaOf) => {
    const groups = new Map();
    for (const finding of list) {
      const key = keyOf(finding);
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, { ...metaOf(finding), count: 0 });
      groups.get(key).count += 1;
    }
    return [...groups.values()];
  };

  const byPriority = groupCounts(
    (finding) => finding.priorityId,
    (finding) => ({
      id: finding.priorityId,
      name: finding.priorityName || 'Sin prioridad',
      color: finding.priorityColor || '#64748b',
      level: Number(finding.priorityLevel) || 9,
    }),
  ).sort((a, b) => a.level - b.level);

  const byPlant = groupCounts(
    (finding) => finding.plantId,
    (finding) => ({ id: finding.plantId, name: finding.plantName || 'Sin planta' }),
  ).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'es'));

  const byCategory = groupCounts(
    (finding) => finding.categoryId,
    (finding) => ({ id: finding.categoryId, name: finding.categoryName || 'Sin categoría' }),
  ).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'es'));

  return {
    total,
    open,
    inProgress,
    closed,
    cancelled,
    criticalOpen,
    withoutResponsible,
    photosTotal,
    thisWeek,
    active,
    closedRate: active > 0 ? Math.round((closed / active) * 1000) / 10 : 0,
    averageCloseDays,
    lastUpdated: lastUpdated || '',
    byStatus,
    byPriority,
    byPlant,
    byCategory,
  };
}

/** Matriz planta × prioridad para el informe de gestión. */
export function buildPriorityMatrix(findings, plants = [], priorities = []) {
  const rows = plants.map((plant) => {
    const counts = {};
    for (const priority of priorities) {
      counts[priority.id] = findings.filter(
        (finding) => finding.plantId === plant.id && finding.priorityId === priority.id,
      ).length;
    }
    return {
      plantId: plant.id,
      plant: plant.name,
      counts,
      total: Object.values(counts).reduce((sum, value) => sum + value, 0),
    };
  });
  const totals = {};
  for (const priority of priorities) {
    totals[priority.id] = rows.reduce((sum, row) => sum + row.counts[priority.id], 0);
  }
  return {
    priorities,
    rows,
    totals,
    total: Object.values(totals).reduce((sum, value) => sum + value, 0),
  };
}

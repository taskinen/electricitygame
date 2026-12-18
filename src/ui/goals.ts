/** Goals as text: what is asked, and what was achieved. */

import { money, num, t } from '../i18n';
import type { Goal, GoalResult } from '../sim/types';

export function goalText(goal: Goal): string {
  switch (goal.type) {
    case 'delivered':
      return t('goal.delivered', { min: num(goal.min, goal.min % 1 ? 1 : 0) });
    case 'profit':
      return t('goal.profit', { min: money(goal.min) });
    case 'co2':
      return t('goal.co2', { max: num(goal.max) });
    case 'green':
      return t('goal.green', { min: num(goal.min) });
    case 'noTrips':
      return t('goal.noTrips');
    case 'noShed':
      return t('goal.noShed');
  }
}

export function goalValue(result: GoalResult): string {
  const v = result.value;
  switch (result.goal.type) {
    case 'delivered':
      return `${num(v, 1)} %`;
    case 'profit':
      return money(v);
    case 'co2':
      return t('units.tonnes', { v: num(v) });
    case 'green':
      return `${num(v)} %`;
    case 'noTrips':
      return t('goal.result.trips', { value: num(v) });
    case 'noShed':
      return t('goal.result.shed', { value: num(v) });
  }
}

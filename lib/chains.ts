import type { Habit, HabitChain, HabitLog, Routine } from "@/lib/types";
import { chainDay, membersAt, rate30 } from "@/lib/domain/daily";
import { computeChainStreak, type Streak } from "@/lib/streak";

/**
 * Builds all full habit chains configured in the user's habits list.
 */
export function buildHabitChains(habits: Habit[], routines?: Routine[], date?: string): HabitChain[] {
  const allById = new Map(habits.map((h) => [h.id, h]));
  if (routines) {
    if (!date) throw new Error("Missing routine date");
    return routines.flatMap(routine => {
      const members = routine.archivedMembers?.length
        ? new Map([...habits, ...routine.archivedMembers].map(h => [h.id, h])) : allById;
      const steps = membersAt(routine, members, date);
      return steps.length ? [{
        id: routine.id, name: routine.name, time: routine.chain_time,
        headId: routine.source_head ?? steps[0].id, habits: steps, routine, members,
      }] : [];
    });
  }
  const targetedIds = new Set<string>();

  for (const h of habits) {
    if (h.next_habit_id && allById.has(h.next_habit_id)) {
      targetedIds.add(h.next_habit_id);
    }
  }

  const chains: HabitChain[] = [];
  const visited = new Set<string>();

  // 1. Chains with an explicit head (not targeted by any other habit, but has next_habit_id)
  const heads = habits.filter(
    (h) => !targetedIds.has(h.id) && h.next_habit_id && allById.has(h.next_habit_id)
  );

  for (const head of heads) {
    if (visited.has(head.id)) continue;
    const chainHabits: Habit[] = [head];
    const inChain = new Set<string>([head.id]);
    let curr = head;

    while (curr.next_habit_id && allById.has(curr.next_habit_id)) {
      const nextH = allById.get(curr.next_habit_id)!;
      if (inChain.has(nextH.id)) break;
      chainHabits.push(nextH);
      inChain.add(nextH.id);
      curr = nextH;
    }

    if (chainHabits.length > 1) {
      chainHabits.forEach((h) => visited.add(h.id));
      chains.push({
        id: `chain-${head.id}`,
        headId: head.id,
        name: head.chain_name || `${head.name} → ...`,
        time: head.chain_time,
        habits: chainHabits,
      });
    }
  }

  // 2. Closed loops/cycles
  for (const h of habits) {
    if (!visited.has(h.id) && h.next_habit_id && allById.has(h.next_habit_id)) {
      const chainHabits: Habit[] = [h];
      const inChain = new Set<string>([h.id]);
      let curr = h;

      while (curr.next_habit_id && allById.has(curr.next_habit_id)) {
        const nextH = allById.get(curr.next_habit_id)!;
        if (inChain.has(nextH.id) || visited.has(nextH.id)) break;
        chainHabits.push(nextH);
        inChain.add(nextH.id);
        curr = nextH;
      }

      if (chainHabits.length > 1) {
        chainHabits.forEach((item) => visited.add(item.id));
        chains.push({
          id: `cycle-${h.id}`,
          headId: h.id,
          name: h.chain_name || `${h.name} → ...`,
          time: h.chain_time,
          habits: chainHabits,
        });
      }
    }
  }

  return chains;
}

export type ChainStats = {
  streak: Streak;
  rate30d: number;
  completedDays: number;
  activeDays: number;
};

/**
 * Computes chain streak and 30-day compliance rate.
 */
export function computeChainStats(
  chain: HabitChain,
  logsByHabit: Map<string, Map<string, HabitLog>>,
  today: string, period?: {start:string; end:string}
): ChainStats {
  const streak = computeChainStreak(chain.habits, logsByHabit, today, chain, period?.end);

  const { done, total, pct } = rate30(period?.end ?? today, date => chainDay(chain.habits, logsByHabit, date, today, chain), period?.start);
  return { streak, rate30d: pct, completedDays: done, activeDays: total };
}

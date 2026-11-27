import type { Container } from '../container';

/**
 * Periodic background work: reminders, notification housekeeping and
 * scheduled backups. Every job is idempotent (reminders record that they
 * were sent), so overlapping or repeated runs are harmless.
 *
 * Note: on hosts that sleep idle services (e.g. Render free tier) jobs only
 * run while the service is awake; reminders then go out on the next wake-up.
 */
export function startJobScheduler(container: Container): () => void {
  const { config, logger, storage, modules } = container;
  const timers: NodeJS.Timeout[] = [];

  const runSafely = async (name: string, job: () => Promise<unknown>) => {
    try {
      const status = await storage.status();
      if (!status.connected) return; // Drive not connected yet – nothing to do
      const result = await job();
      if (typeof result === 'number' && result > 0) logger.info(`Job "${name}" processed ${result} item(s)`);
    } catch (error) {
      logger.error(`Job "${name}" failed`, { error: (error as Error).message });
    }
  };

  const runReminders = async () => {
    await runSafely('assignment-deadlines', () => modules.assignments.service.runDeadlineReminders());
    await runSafely('upcoming-classes', () => modules.scheduling.service.runUpcomingReminders());
    await runSafely('payment-reminders', () => modules.payments.service.runReminders());
    await runSafely('notification-cleanup', () => modules.notifications.service.prune());
  };

  timers.push(setInterval(runReminders, config.jobs.intervalMinutes * 60 * 1000));
  timers.push(setTimeout(runReminders, 15_000)); // first run shortly after start-up

  if (config.storage.backupIntervalHours > 0) {
    timers.push(
      setInterval(
        () => runSafely('backup', () => storage.backups.createBackup('scheduled')),
        config.storage.backupIntervalHours * 3600 * 1000,
      ),
    );
  }

  for (const timer of timers) timer.unref();
  return () => timers.forEach((timer) => clearInterval(timer));
}

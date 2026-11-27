import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import { createApp } from '../src/app';
import { silentLogger } from '../src/common/logger';
import { loadConfig } from '../src/config/env';
import { createContainer, type Container } from '../src/container';

export const TEACHER_EMAIL = 'teacher@example.com';

export interface TestContext {
  app: ReturnType<typeof createApp>;
  container: Container;
  dataDir: string;
  teacher: TestAgent;
  /** Returns an agent signed in as the given student (via dev login). */
  studentAgent(studentId: string): Promise<TestAgent>;
  /** Registers a student through the API and returns the record plus its temporary password. */
  registerStudent(overrides?: Record<string, unknown>): Promise<{ id: string; studentCode: string; email: string; temporaryPassword: string }>;
  cleanup(): void;
}

let counter = 0;

/** Builds a fully isolated app instance with local storage in a temp directory. */
export async function createTestContext(envOverrides: Record<string, string> = {}): Promise<TestContext> {
  const dataDir = mkdtempSync(path.join(os.tmpdir(), 'tms-test-'));
  const config = loadConfig({
    NODE_ENV: 'test',
    JWT_SECRET: 'test-secret-that-is-definitely-longer-than-32-chars',
    TEACHER_EMAIL,
    STORAGE_DRIVER: 'local',
    DATA_DIR: dataDir,
    ENABLE_DEV_LOGIN: 'true',
    JOBS_ENABLED: 'false',
    ...envOverrides,
  });
  const container = createContainer(config, { logger: silentLogger });
  const app = createApp(container);

  const teacher = request.agent(app);
  await teacher.post('/api/auth/dev-login').send({ role: 'teacher' }).expect(200);

  return {
    app,
    container,
    dataDir,
    teacher,
    async studentAgent(studentId: string) {
      const agent = request.agent(app);
      await agent.post('/api/auth/dev-login').send({ role: 'student', studentId }).expect(200);
      return agent;
    },
    async registerStudent(overrides = {}) {
      counter += 1;
      const response = await teacher
        .post('/api/students')
        .send({ fullName: `Student ${counter}`, email: `student${counter}-${Date.now()}@example.com`, ...overrides })
        .expect(201);
      const { student, temporaryPassword } = response.body.data;
      return { id: student.id, studentCode: student.studentCode, email: student.email, temporaryPassword };
    },
    cleanup() {
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

/** Waits for fire-and-forget event handlers (e.g. notifications) to finish. */
export const settle = (ctx: TestContext) => ctx.container.events.drain();

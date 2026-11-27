/**
 * Seeds demo data through the real services (so validation, events and
 * notifications all run exactly as they do in the app).
 *
 *   npm run seed            # refuses if students already exist
 *   npm run seed -- --force # seeds anyway (adds to existing data)
 *
 * Every demo student can sign in with password "password123".
 */
import 'dotenv/config';
import { loadConfig } from '../src/config/env';
import { createContainer } from '../src/container';
import { TEACHER_USER_ID } from '../src/common/types';

const DEMO_PASSWORD = 'password123';
const DAY = 86400000;
const dateKey = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY).toISOString().slice(0, 10);
const at = (offsetDays: number, hour: number) => {
  const date = new Date(Date.now() + offsetDays * DAY);
  date.setUTCHours(hour, 0, 0, 0);
  return date.toISOString();
};

const STUDENTS = [
  ['Amaya Perera', 'Grade 11', 'Visakha Vidyalaya'],
  ['Kavindu Silva', 'Grade 11', 'Royal College'],
  ['Nethmi Fernando', 'Grade 11', 'Musaeus College'],
  ['Tharindu Jayawardena', 'Grade 10', 'Ananda College'],
  ['Sanduni Wickramasinghe', 'Grade 10', 'Devi Balika Vidyalaya'],
  ['Ravindu Bandara', 'Grade 11', 'Nalanda College'],
  ['Ishara Gunasekara', 'Grade 10', 'Ladies College'],
  ['Dinuka Rajapaksha', 'Grade 11', 'D.S. Senanayake College'],
] as const;

// Each student's typical performance level (percentage), so analytics look realistic.
const ABILITY = [88, 72, 81, 55, 64, 38, 76, 47];

async function main() {
  const config = loadConfig();
  const container = createContainer(config);
  const { modules, storage } = container;
  await storage.initialize();

  const existing = await modules.students.service.listAll();
  if (existing.length > 0 && !process.argv.includes('--force')) {
    console.log(`Found ${existing.length} existing students – skipping. Use "npm run seed -- --force" to add demo data anyway.`);
    return;
  }

  console.log('Seeding demo data…');
  await modules.settings.service.update({ className: 'Advanced Mathematics – O/L 2026', currency: 'LKR' });

  // Students
  const students = [];
  for (const [index, [fullName, grade, school]] of STUDENTS.entries()) {
    const email = `${fullName.split(' ')[0].toLowerCase()}@example.com`;
    const { student } = await modules.students.service.register({
      fullName,
      email,
      grade,
      school,
      phone: `+94 77 ${String(1000000 + index * 13579).slice(0, 7)}`,
      guardianName: `Parent of ${fullName.split(' ')[0]}`,
      enrollmentDate: dateKey(-120 + index * 3),
      password: DEMO_PASSWORD,
    });
    students.push(student);
  }

  // Examinations and marks
  const examPlan = [
    { title: 'Diagnostic Test', subject: 'Algebra', offset: -100, maxMarks: 50 },
    { title: 'Unit Test – Geometry', subject: 'Geometry', offset: -75, maxMarks: 50 },
    { title: 'Term Test 1', subject: 'Algebra', offset: -55, maxMarks: 100 },
    { title: 'Unit Test – Statistics', subject: 'Statistics', offset: -35, maxMarks: 40 },
    { title: 'Term Test 2', subject: 'Geometry', offset: -14, maxMarks: 100 },
    { title: 'Model Paper 1', subject: 'Algebra', offset: -4, maxMarks: 100 },
  ];
  for (const [examIndex, plan] of examPlan.entries()) {
    const exam = await modules.academics.service.createExam({ title: plan.title, subject: plan.subject, type: plan.title.includes('Unit') ? 'test' : 'exam', examDate: dateKey(plan.offset), maxMarks: plan.maxMarks });
    await modules.academics.service.saveMarks(exam.id, {
      entries: students.map((student, i) => {
        const trend = examIndex * (i % 3 === 0 ? 1.5 : i % 3 === 1 ? 0.5 : -0.5);
        const noise = ((i * 7 + examIndex * 11) % 13) - 6;
        const percent = Math.max(5, Math.min(100, ABILITY[i] + trend + noise));
        const absent = (i === 5 && examIndex === 3) || (i === 7 && examIndex === 1);
        return { studentId: student.id, score: absent ? null : Math.round((percent / 100) * plan.maxMarks) };
      }),
    });
  }

  // Attendance: weekly Saturday classes over ~3 months
  const statuses = ['present', 'present', 'present', 'present', 'late', 'absent'] as const;
  for (let week = 13; week >= 1; week--) {
    await modules.attendance.service.createSession({
      date: dateKey(-week * 7),
      title: `Week ${14 - week} class`,
      records: students.map((student, i) => ({
        studentId: student.id,
        status: ABILITY[i] < 50 && (week + i) % 3 === 0 ? 'absent' : statuses[(week * 3 + i * 5) % statuses.length],
      })),
    });
  }

  // Class schedule: past + upcoming weekly classes and a one-off revision class
  // Weekly Saturday class starting three Saturdays ago (03:00–05:00 UTC = 08:30–10:30 Sri Lanka time)
  const daysSinceSaturday = (new Date().getUTCDay() + 1) % 7;
  const firstSaturday = -daysSinceSaturday - 21;
  await modules.scheduling.service.create({ title: 'Saturday Theory Class', topic: 'Quadratic equations', startsAt: at(firstSaturday, 3), endsAt: at(firstSaturday, 5), location: 'Main hall', repeatWeeks: 6 });
  await modules.scheduling.service.create({ title: 'Paper Discussion', topic: 'Model Paper 1 review', startsAt: at(2, 12), endsAt: at(2, 14), meetingUrl: 'https://meet.google.com/abc-defg-hij', repeatWeeks: 0 });
  await modules.scheduling.service.createAnnouncement({ title: 'Model paper series begins', body: 'From next week we will do one full model paper every Saturday. Bring a calculator and geometry box.', pinned: true });
  await modules.scheduling.service.createAnnouncement({ title: 'Fees for this month', body: 'Please settle this month’s class fee before the 10th.', pinned: false });

  // Resources
  const resources = modules.resources.service;
  await resources.create({ title: 'Solving quadratic equations', type: 'youtube', topic: 'Algebra', lesson: 'Quadratics', url: 'https://www.youtube.com/watch?v=i7idZfS8t8w', audience: 'all', studentIds: [], description: 'Factoring, completing the square and the quadratic formula.' });
  await resources.create({ title: 'Khan Academy – Circle theorems', type: 'link', topic: 'Geometry', lesson: 'Circles', url: 'https://www.khanacademy.org/math/geometry/hs-geo-circles', audience: 'all', studentIds: [] });
  await resources.create({ title: 'Khan Academy – Statistics', type: 'link', topic: 'Statistics', url: 'https://www.khanacademy.org/math/statistics-probability', audience: 'all', studentIds: [] });
  await resources.create(
    { title: 'Algebra formula sheet', type: 'pdf', topic: 'Algebra', audience: 'all', studentIds: [], description: 'Keep this handy for every paper.' },
    { originalname: 'algebra-formulas.pdf', mimetype: 'application/pdf', buffer: minimalPdf('Algebra formula sheet') },
  );

  // Assignments with a few submissions
  const assignments = modules.assignments.service;
  const past = await assignments.create(
    { title: 'Geometry worksheet 3', description: 'Complete all 15 questions on circle theorems.', dueDate: at(-5, 18), maxMarks: 30, allowLateSubmissions: true, audience: 'all', studentIds: [] },
    [],
  );
  await assignments.create(
    { title: 'Statistics project', description: 'Collect data from 20 classmates and present mean, median and mode with a bar chart.', instructions: 'Submit as PDF or DOCX.', dueDate: at(6, 18), maxMarks: 50, allowLateSubmissions: false, audience: 'all', studentIds: [] },
    [],
  );
  for (const [i, student] of students.slice(0, 5).entries()) {
    const user = { userId: student.id, role: 'student' as const, email: student.email, name: student.fullName };
    const submission = await assignments.submit(
      user,
      past.id,
      [{ originalname: `worksheet-${student.studentCode}.pdf`, mimetype: 'application/pdf', buffer: minimalPdf(`Worksheet by ${student.fullName}`) }],
      'Completed all questions.',
      new Date(Date.now() - (i === 4 ? 3 : 7) * DAY),
    );
    if (i < 3) await assignments.evaluate(past.id, submission.id, { marks: 18 + i * 4, feedback: 'Good work – show more steps in Q12.' });
  }

  // Payments: monthly fee for the last 3 months, mostly paid
  const plan = await modules.payments.service.createFeePlan({ name: 'Monthly class fee', amount: 3500, frequency: 'monthly', active: true });
  await modules.payments.service.createFeePlan({ name: 'Paper class (per term)', amount: 6000, frequency: 'term', active: true });
  for (const monthsAgo of [2, 1, 0]) {
    const date = new Date();
    date.setUTCMonth(date.getUTCMonth() - monthsAgo, 1);
    const period = date.toISOString().slice(0, 7);
    await modules.payments.service.generateCharges({ feePlanId: plan.id, period, dueDate: `${period}-10` });
  }
  const charges = await modules.payments.service.listCharges();
  for (const charge of charges) {
    const index = students.findIndex((s) => s.id === charge.studentId);
    const isCurrent = charge.period === new Date().toISOString().slice(0, 7);
    if (isCurrent && index % 2 === 1) continue; // some haven't paid this month yet
    if (index === 5 && !isCurrent) continue; // one student is behind
    const amount = index === 7 ? 2000 : charge.amount; // one partial payment
    await modules.payments.service.recordPayment({
      studentId: charge.studentId,
      chargeId: charge.id,
      amount,
      paidOn: charge.dueDate <= dateKey(0) ? charge.dueDate : dateKey(0),
      method: index % 3 === 0 ? 'bank-transfer' : 'cash',
      reference: index % 3 === 0 ? `BT-${1000 + index}` : undefined,
    });
  }

  // A short conversation
  const teacher = { userId: TEACHER_USER_ID, role: 'teacher' as const, email: config.auth.teacherEmail, name: config.auth.teacherName };
  const amaya = { userId: students[0].id, role: 'student' as const, email: students[0].email, name: students[0].fullName };
  await modules.messaging.service.send(amaya, students[0].id, 'Hi! Could you explain question 12 from the geometry worksheet again?');
  await modules.messaging.service.send(teacher, students[0].id, 'Of course. Remember the angle at the centre is twice the angle at the circumference. Let’s go through it on Saturday.');
  await modules.messaging.service.send(amaya, students[0].id, 'Thank you! 🙏');

  await container.events.drain();
  console.log(`Done. ${students.length} students created – sign in with any student email (e.g. ${students[0].email}) and password "${DEMO_PASSWORD}".`);
}

/** A tiny valid single-page PDF so downloads open correctly. */
function minimalPdf(title: string): Buffer {
  const text = title.replace(/[()\\]/g, '');
  const stream = `BT /F1 24 Tf 72 720 Td (${text}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = body.length;
    body += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

import initSqlJs from "sql.js";
import type { Database as SqlDatabase } from "sql.js";
import fs from "node:fs";
import path from "node:path";

export type ModuleRecord = {
  id: number;
  title: string;
  category: string;
  durationHours: number;
  description: string;
  active: boolean;
  createdAt: string;
};
export type TeacherRecord = {
  id: number;
  name: string;
  email: string;
  specialty: string;
  status: string;
};
export type AssignmentRecord = {
  id: number;
  teacherId: number;
  moduleId: number;
  teacherName: string;
  teacherEmail: string;
  moduleTitle: string;
  assignedAt: string;
  dueDate: string;
  status: string;
  completionNote: string | null;
  noteReviewed: boolean;
  completedAt: string | null;
};

type DatabaseValue = string | number | Uint8Array | null;
type QueryRow = Record<string, DatabaseValue>;
const databasePath =
  process.env.TTM_DATABASE_PATH ??
  (process.env.VERCEL
    ? path.join("/tmp", "nurche-training.sqlite")
    : path.resolve(process.cwd(), "../../backend/training.sqlite"));
fs.mkdirSync(path.dirname(databasePath), { recursive: true });

const globalDatabase = globalThis as typeof globalThis & {
  trainingDatabasePromise?: Promise<SqlDatabase>;
};

function dateOffset(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function persist(database: SqlDatabase) {
  const temporaryPath = `${databasePath}.tmp`;
  fs.writeFileSync(temporaryPath, Buffer.from(database.export()));
  fs.renameSync(temporaryPath, databasePath);
}

async function initializeDatabase(): Promise<SqlDatabase> {
  const SQL = await initSqlJs({
    locateFile: (filename) =>
      path.resolve(process.cwd(), "node_modules/sql.js/dist", filename),
  });
  const database = fs.existsSync(databasePath)
    ? new SQL.Database(fs.readFileSync(databasePath))
    : new SQL.Database();
  database.run("PRAGMA foreign_keys = ON");
  database.exec(`
    CREATE TABLE IF NOT EXISTS training_modules (
      id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, category TEXT NOT NULL,
      duration_hours INTEGER NOT NULL, description TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS teachers (
      id INTEGER PRIMARY KEY AUTOINCREMENT, full_name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
      specialty TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active'
    );
    CREATE TABLE IF NOT EXISTS assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT, teacher_id INTEGER NOT NULL REFERENCES teachers(id),
      module_id INTEGER NOT NULL REFERENCES training_modules(id), assigned_at TEXT NOT NULL,
      due_date TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'not_started', completion_note TEXT,
      note_reviewed INTEGER NOT NULL DEFAULT 0, completed_at TEXT
    );
  `);

  const teacherCount = database.exec(
    "SELECT COUNT(*) AS count FROM teachers",
  )[0].values[0][0] as number;
  if (teacherCount === 0) {
    database.run("BEGIN TRANSACTION");
    try {
      [
        ["Aisha Rahman", "aisha.rahman@nurche.com", "Early years"],
        ["Daniel Kim", "daniel.kim@nurche.com", "Mathematics"],
        ["Priya Nair", "priya.nair@nurche.com", "English language"],
        ["Marcus Cole", "marcus.cole@nurche.com", "Science"],
        ["Elena Garcia", "elena.garcia@nurche.com", "Creative learning"],
      ].forEach((teacher) =>
        database.run(
          "INSERT INTO teachers (full_name, email, specialty) VALUES (?, ?, ?)",
          teacher,
        ),
      );

      [
        [
          "Live class essentials",
          "Classroom practice",
          2,
          "Set up a welcoming virtual classroom, establish routines and guide learners through a focused live session.",
        ],
        [
          "Safeguarding & student wellbeing",
          "Safeguarding",
          3,
          "Recognise safeguarding concerns, follow reporting steps and create a safe learning environment online.",
        ],
        [
          "Teaching on the Nurche platform",
          "Platform skills",
          1,
          "Use the teaching console, manage lesson materials and troubleshoot common classroom issues.",
        ],
        [
          "Feedback that moves learning forward",
          "Classroom practice",
          2,
          "Deliver specific, encouraging feedback and adapt instruction to learner understanding.",
        ],
      ].forEach((module) =>
        database.run(
          "INSERT INTO training_modules (title, category, duration_hours, description, created_at) VALUES (?, ?, ?, ?, ?)",
          [...module, dateOffset(-24)],
        ),
      );

      const records: Array<
        [number, number, number, string | null, number, number | null]
      > = [
        [
          1,
          1,
          -8,
          "The opening check-in helped every learner feel comfortable. I will add a quick visual recap next time.",
          1,
          -5,
        ],
        [1, 2, -6, null, 0, null],
        [2, 1, -7, null, 0, null],
        [
          2,
          3,
          -5,
          "I have practised sharing resources and using the whiteboard tools.",
          0,
          null,
        ],
        [
          3,
          1,
          -10,
          "I used short comprehension checks to keep the group engaged throughout the lesson.",
          0,
          -2,
        ],
        [3, 4, -4, null, 0, null],
        [
          4,
          2,
          -9,
          "I understand the escalation pathway and where to record concerns.",
          0,
          -1,
        ],
        [4, 3, -3, null, 0, null],
        [5, 1, -5, null, 0, null],
        [5, 4, -2, null, 0, null],
      ];
      records.forEach(
        ([
          teacherId,
          moduleId,
          assignedOffset,
          note,
          reviewed,
          completedOffset,
        ]) => {
          const completed = completedOffset !== null;
          database.run(
            "INSERT INTO assignments (teacher_id, module_id, assigned_at, due_date, status, completion_note, note_reviewed, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            [
              teacherId,
              moduleId,
              dateOffset(assignedOffset),
              dateOffset(assignedOffset + 14),
              completed
                ? "completed"
                : assignedOffset <= -7
                  ? "in_progress"
                  : "not_started",
              note,
              reviewed,
              completed ? dateOffset(completedOffset) : null,
            ],
          );
        },
      );
      database.run("COMMIT");
    } catch (error) {
      database.run("ROLLBACK");
      throw error;
    }
  }

  persist(database);
  return database;
}

function getDatabase() {
  globalDatabase.trainingDatabasePromise ??= initializeDatabase();
  return globalDatabase.trainingDatabasePromise;
}

export async function queryAll<T extends QueryRow>(
  sql: string,
  values: DatabaseValue[] = [],
): Promise<T[]> {
  const database = await getDatabase();
  const statement = database.prepare(sql);
  try {
    statement.bind(values);
    const rows: T[] = [];
    while (statement.step()) rows.push(statement.getAsObject() as T);
    return rows;
  } finally {
    statement.free();
  }
}

export async function queryOne<T extends QueryRow>(
  sql: string,
  values: DatabaseValue[] = [],
): Promise<T | undefined> {
  return (await queryAll<T>(sql, values))[0];
}

export async function run(sql: string, values: DatabaseValue[] = []) {
  const database = await getDatabase();
  database.run(sql, values);
  const changes = database.getRowsModified();
  const lastInsertRowid = Number(
    database.exec("SELECT last_insert_rowid() AS id")[0]?.values[0]?.[0] ?? 0,
  );
  persist(database);
  return { changes, lastInsertRowid };
}

export async function getDashboardData() {
  const moduleRows = await queryAll<ModuleRecord & QueryRow>(`
    SELECT id, title, category, duration_hours AS durationHours, description, active, created_at AS createdAt
    FROM training_modules ORDER BY created_at DESC, title
  `);
  const modules = moduleRows.map((row) => ({
    ...row,
    active: Boolean(row.active),
  }));
  const teachers = await queryAll<TeacherRecord & QueryRow>(`
    SELECT id, full_name AS name, email, specialty, status FROM teachers ORDER BY full_name
  `);
  const assignmentRows = await queryAll<AssignmentRecord & QueryRow>(`
    SELECT a.id, a.teacher_id AS teacherId, a.module_id AS moduleId,
      t.full_name AS teacherName, t.email AS teacherEmail, m.title AS moduleTitle,
      a.assigned_at AS assignedAt, a.due_date AS dueDate, a.status,
      a.completion_note AS completionNote, a.note_reviewed AS noteReviewed, a.completed_at AS completedAt
    FROM assignments a JOIN teachers t ON t.id = a.teacher_id JOIN training_modules m ON m.id = a.module_id
    ORDER BY a.assigned_at DESC, a.id DESC
  `);
  const assignments = assignmentRows.map((row) => ({
    ...row,
    noteReviewed: Boolean(row.noteReviewed),
  }));
  return { modules, teachers, assignments };
}

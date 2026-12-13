import { getDashboardData, queryOne, run } from "@/lib/database";
import { connection } from "next/server";

export async function GET() {
  await connection();
  return Response.json(await getDashboardData());
}

export async function POST(request: Request) {
  const body = (await request.json()) as Record<string, unknown>;

  if (body.action === "createModule") {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const category =
      typeof body.category === "string" ? body.category.trim() : "";
    const description =
      typeof body.description === "string" ? body.description.trim() : "";
    const durationHours = Number(body.durationHours);

    if (
      !title ||
      !category ||
      !description ||
      !Number.isInteger(durationHours) ||
      durationHours < 1 ||
      durationHours > 100
    ) {
      return Response.json(
        {
          error:
            "Enter a title, category, description and duration between 1 and 100 hours.",
        },
        { status: 400 },
      );
    }

    const result = await run(
      `
      INSERT INTO training_modules (title, category, duration_hours, description, created_at)
      VALUES (?, ?, ?, ?, ?)
    `,
      [
        title,
        category,
        durationHours,
        description,
        new Date().toISOString().slice(0, 10),
      ],
    );

    return Response.json({ id: result.lastInsertRowid }, { status: 201 });
  }

  if (body.action === "assignModule") {
    const teacherId = Number(body.teacherId);
    const moduleId = Number(body.moduleId);
    const dueDate = typeof body.dueDate === "string" ? body.dueDate : "";
    const validDate =
      /^\d{4}-\d{2}-\d{2}$/.test(dueDate) &&
      !Number.isNaN(Date.parse(`${dueDate}T00:00:00`));

    if (
      !Number.isInteger(teacherId) ||
      !Number.isInteger(moduleId) ||
      !validDate
    ) {
      return Response.json(
        { error: "Choose a teacher, a module and a valid due date." },
        { status: 400 },
      );
    }

    const teacher = await queryOne(
      "SELECT id FROM teachers WHERE id = ? AND status = 'active'",
      [teacherId],
    );
    const trainingModule = await queryOne(
      "SELECT id FROM training_modules WHERE id = ? AND active = 1",
      [moduleId],
    );
    if (!teacher || !trainingModule)
      return Response.json(
        { error: "The selected teacher or module is unavailable." },
        { status: 404 },
      );

    const existing = await queryOne(
      "SELECT id FROM assignments WHERE teacher_id = ? AND module_id = ? AND status != 'completed'",
      [teacherId, moduleId],
    );
    if (existing)
      return Response.json(
        { error: "This module is already assigned to the selected teacher." },
        { status: 409 },
      );

    await run(
      `
      INSERT INTO assignments (teacher_id, module_id, assigned_at, due_date)
      VALUES (?, ?, ?, ?)
    `,
      [teacherId, moduleId, new Date().toISOString().slice(0, 10), dueDate],
    );

    return Response.json({ success: true }, { status: 201 });
  }

  return Response.json({ error: "Unsupported admin action." }, { status: 400 });
}

export async function PATCH(request: Request) {
  const body = (await request.json()) as Record<string, unknown>;

  if (body.action === "updateModule") {
    const moduleId = Number(body.moduleId);
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const category =
      typeof body.category === "string" ? body.category.trim() : "";
    const description =
      typeof body.description === "string" ? body.description.trim() : "";
    const durationHours = Number(body.durationHours);

    if (
      !Number.isInteger(moduleId) ||
      !title ||
      !category ||
      !description ||
      !Number.isInteger(durationHours) ||
      durationHours < 1 ||
      durationHours > 100
    ) {
      return Response.json(
        {
          error:
            "Enter a title, category, description and duration between 1 and 100 hours.",
        },
        { status: 400 },
      );
    }

    const result = await run(
      `
      UPDATE training_modules SET title = ?, category = ?, duration_hours = ?, description = ? WHERE id = ?
    `,
      [title, category, durationHours, description, moduleId],
    );
    if (result.changes === 0)
      return Response.json(
        { error: "Training module not found." },
        { status: 404 },
      );
    return Response.json({ success: true });
  }

  if (body.action === "setModuleActive") {
    const moduleId = Number(body.moduleId);
    if (!Number.isInteger(moduleId) || typeof body.active !== "boolean") {
      return Response.json(
        { error: "A valid module and active status are required." },
        { status: 400 },
      );
    }
    const result = await run(
      "UPDATE training_modules SET active = ? WHERE id = ?",
      [body.active ? 1 : 0, moduleId],
    );
    if (result.changes === 0)
      return Response.json(
        { error: "Training module not found." },
        { status: 404 },
      );
    return Response.json({ success: true });
  }

  if (body.action !== "reviewNote") {
    return Response.json(
      { error: "Unsupported admin action." },
      { status: 400 },
    );
  }

  const assignmentId = Number(body.assignmentId);
  const reviewed = body.reviewed;

  if (!Number.isInteger(assignmentId) || typeof reviewed !== "boolean") {
    return Response.json(
      { error: "A valid assignment and review status are required." },
      { status: 400 },
    );
  }

  const assignment = await queryOne<
    { id: number; completion_note: string | null; status: string } & Record<
      string,
      string | number | Uint8Array | null
    >
  >("SELECT id, completion_note, status FROM assignments WHERE id = ?", [
    assignmentId,
  ]);
  if (!assignment)
    return Response.json({ error: "Assignment not found." }, { status: 404 });
  if (assignment.status !== "completed" || !assignment.completion_note) {
    return Response.json(
      {
        error:
          "Only completed assignments with a teacher note can be reviewed.",
      },
      { status: 409 },
    );
  }

  await run("UPDATE assignments SET note_reviewed = ? WHERE id = ?", [
    reviewed ? 1 : 0,
    assignmentId,
  ]);
  return Response.json({ success: true });
}

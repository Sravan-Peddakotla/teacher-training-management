"use client";

import {
  Activity,
  Archive,
  BookOpen,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Users,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

type View = "overview" | "modules" | "teachers" | "assignments";
type TrainingModule = {
  id: number;
  title: string;
  category: string;
  durationHours: number;
  description: string;
  active: boolean;
  createdAt: string;
};
type Teacher = {
  id: number;
  name: string;
  email: string;
  specialty: string;
  status: string;
};
type Assignment = {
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
type DashboardData = {
  modules: TrainingModule[];
  teachers: Teacher[];
  assignments: Assignment[];
};

const navigation: Array<{ id: View; label: string; icon: LucideIcon }> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "modules", label: "Training modules", icon: BookOpen },
  { id: "teachers", label: "Teachers", icon: Users },
  { id: "assignments", label: "Assignments", icon: ClipboardCheck },
];

async function fetchDashboard(): Promise<DashboardData> {
  const response = await fetch("/api/admin", { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load training data.");
  return response.json() as Promise<DashboardData>;
}

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
function dateLabel(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
  });
}
function statusLabel(status: string) {
  return status.replaceAll("_", " ");
}
function completionRate(assignments: Assignment[]) {
  return assignments.length
    ? Math.round(
        (assignments.filter((item) => item.status === "completed").length /
          assignments.length) *
          100,
      )
    : 0;
}

function StatusPill({ status }: { status: string }) {
  return <span className={`status-pill ${status}`}>{statusLabel(status)}</span>;
}
function EmptyState({ text }: { text: string }) {
  return (
    <div className="empty-state">
      <FileText size={23} strokeWidth={1.5} />
      {text}
    </div>
  );
}
function ModalShell({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-head">
          <div>
            <h2>{title}</h2>
            <p>{description}</p>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
function MetricCard({
  title,
  value,
  note,
  icon: Icon,
}: {
  title: string;
  value: string | number;
  note: string;
  icon: LucideIcon;
}) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{title}</span>
        <span className="stat-icon">
          <Icon size={15} />
        </span>
      </div>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}

export default function Home() {
  const [data, setData] = useState<DashboardData>({
    modules: [],
    teachers: [],
    assignments: [],
  });
  const [view, setView] = useState<View>("overview");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [moduleDialog, setModuleDialog] = useState<
    TrainingModule | "new" | null
  >(null);
  const [assignDialog, setAssignDialog] = useState<number | null>(null);
  const [assignDueDate, setAssignDueDate] = useState("");
  const [assignMinDate, setAssignMinDate] = useState("");
  const [selectedTeacher, setSelectedTeacher] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetchDashboard()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((reason: unknown) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "Could not load training data.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function refreshData() {
    try {
      setData(await fetchDashboard());
      setError("");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not refresh training data.",
      );
    }
  }

  async function submitAction(
    method: "POST" | "PATCH",
    payload: Record<string, unknown>,
  ) {
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/admin", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok)
        throw new Error(result.error ?? "The request could not be completed.");
      await refreshData();
      return true;
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The request could not be completed.",
      );
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function saveModule(formData: FormData) {
    const editing = moduleDialog !== "new" && moduleDialog !== null;
    const ok = await submitAction(editing ? "PATCH" : "POST", {
      action: editing ? "updateModule" : "createModule",
      ...(editing ? { moduleId: moduleDialog.id } : {}),
      title: formData.get("title"),
      category: formData.get("category"),
      durationHours: Number(formData.get("durationHours")),
      description: formData.get("description"),
    });
    if (ok) setModuleDialog(null);
  }

  async function saveAssignment(formData: FormData) {
    const ok = await submitAction("POST", {
      action: "assignModule",
      teacherId: Number(formData.get("teacherId")),
      moduleId: Number(formData.get("moduleId")),
      dueDate: formData.get("dueDate"),
    });
    if (ok) setAssignDialog(null);
  }

  async function reviewNote(assignment: Assignment) {
    await submitAction("PATCH", {
      action: "reviewNote",
      assignmentId: assignment.id,
      reviewed: !assignment.noteReviewed,
    });
  }
  async function setModuleActive(module: TrainingModule) {
    await submitAction("PATCH", {
      action: "setModuleActive",
      moduleId: module.id,
      active: !module.active,
    });
  }

  function openAssign(moduleId: number) {
    const today = new Date();
    setAssignMinDate(today.toISOString().slice(0, 10));
    today.setDate(today.getDate() + 14);
    setAssignDueDate(today.toISOString().slice(0, 10));
    setAssignDialog(moduleId);
  }

  const pendingReviews = data.assignments.filter(
    (item) =>
      item.status === "completed" && item.completionNote && !item.noteReviewed,
  );
  const activeTeachers = data.teachers.filter(
    (teacher) => teacher.status === "active",
  ).length;
  const completedAssignments = data.assignments.filter(
    (item) => item.status === "completed",
  ).length;
  const overallProgress = completionRate(data.assignments);
  const filteredModules = data.modules.filter((item) =>
    `${item.title} ${item.category}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const filteredTeachers = data.teachers.filter((item) =>
    `${item.name} ${item.email} ${item.specialty}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const filteredAssignments = data.assignments.filter((item) =>
    `${item.teacherName} ${item.moduleTitle} ${item.status}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const pageTitles: Record<View, { title: string; description: string }> = {
    overview: {
      title: "Training overview",
      description: "A clear view of your teacher development programme.",
    },
    modules: {
      title: "Training modules",
      description:
        "Build, maintain and assign your teacher training curriculum.",
    },
    teachers: {
      title: "Teacher directory",
      description: "Follow individual progress across the training programme.",
    },
    assignments: {
      title: "Module assignments",
      description: "Track due dates, completion and teacher reflections.",
    },
  };

  if (loading)
    return <div className="loading-state">Loading training workspace...</div>;

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">
            <GraduationCap size={19} />
          </div>
          <div className="brand-name">
            nurche<span>training desk</span>
          </div>
        </div>
        <div className="nav-label">Workspace</div>
        <nav className="nav-list" aria-label="Main navigation">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`nav-item ${view === id ? "active" : ""}`}
              type="button"
              onClick={() => {
                setView(id);
                setSidebarOpen(false);
              }}
            >
              <Icon size={16} strokeWidth={1.8} />
              {label}
              {id === "assignments" && pendingReviews.length > 0 && (
                <span className="nav-count">{pendingReviews.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-box">
            <strong>Need a hand?</strong>
            <p>Questions about training setup or teacher onboarding?</p>
            <a href="mailto:training@nurche.com">
              Contact the team <ChevronRight size={12} />
            </a>
          </div>
          <div className="user-card">
            <div className="avatar">AR</div>
            <div className="user-meta">
              <strong>Amara Reed</strong>
              <span>Training administrator</span>
            </div>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-button mobile-menu"
              type="button"
              aria-label="Open navigation"
              onClick={() => setSidebarOpen(!sidebarOpen)}
            >
              <Menu size={17} />
            </button>
            <div className="breadcrumb">
              Nurche /{" "}
              <strong>
                {navigation.find((item) => item.id === view)?.label}
              </strong>
            </div>
          </div>
          <div className="top-actions">
            <label className="search-wrap">
              <Search size={15} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search workspace"
                aria-label="Search workspace"
              />
            </label>
            <button
              className="icon-button"
              type="button"
              aria-label={`${pendingReviews.length} notes awaiting review`}
              title={`${pendingReviews.length} notes awaiting review`}
              onClick={() => setView("assignments")}
            >
              <Activity size={15} />
            </button>
            <div className="avatar">AR</div>
          </div>
        </header>

        <main className="page-content">
          <div className="page-heading">
            <div>
              <p className="eyebrow">
                Admin workspace /{" "}
                {new Date().toLocaleDateString("en", {
                  month: "long",
                  year: "numeric",
                })}
              </p>
              <h1>{pageTitles[view].title}</h1>
              <p>{pageTitles[view].description}</p>
            </div>
            <div className="heading-actions">
              {view === "modules" && (
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => openAssign(0)}
                >
                  <CalendarDays size={14} />
                  Assign training
                </button>
              )}
              <button
                className="primary-button"
                type="button"
                onClick={() =>
                  view === "modules" ? setModuleDialog("new") : openAssign(0)
                }
              >
                <Plus size={15} />
                {view === "modules" ? "Create module" : "Assign training"}
              </button>
            </div>
          </div>
          {error && (
            <div className="error-banner" role="alert">
              <span>{error}</span>
              <button
                className="review-button"
                type="button"
                onClick={() => void refreshData()}
              >
                Retry
              </button>
            </div>
          )}

          {view === "overview" && (
            <>
              <div className="stats-grid">
                <MetricCard
                  title="Active teachers"
                  value={activeTeachers}
                  note="Across the training programme"
                  icon={Users}
                />
                <MetricCard
                  title="Training modules"
                  value={data.modules.filter((item) => item.active).length}
                  note={`${data.modules.length} modules in your library`}
                  icon={BookOpen}
                />
                <MetricCard
                  title="In progress"
                  value={
                    data.assignments.filter(
                      (item) => item.status === "in_progress",
                    ).length
                  }
                  note={`${data.assignments.filter((item) => item.status === "not_started").length} not started yet`}
                  icon={Clock3}
                />
                <MetricCard
                  title="Notes to review"
                  value={pendingReviews.length}
                  note="Teacher reflections awaiting review"
                  icon={FileText}
                />
              </div>
              <div className="dashboard-grid">
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2>Programme progress</h2>
                      <p>Completion across all assigned training</p>
                    </div>
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => setView("teachers")}
                    >
                      Teacher details <ChevronRight size={13} />
                    </button>
                  </div>
                  <div className="progress-content">
                    <div className="progress-summary">
                      <strong>{overallProgress}%</strong>
                      <span>
                        {completedAssignments} of {data.assignments.length}{" "}
                        modules completed
                      </span>
                    </div>
                    <div className="progress-track" style={{ marginTop: 10 }}>
                      <div
                        className="progress-fill"
                        style={{ width: `${overallProgress}%` }}
                      />
                    </div>
                    <div className="progress-labels">
                      <span>Programme completion</span>
                      <span>
                        {data.assignments.length - completedAssignments}{" "}
                        remaining
                      </span>
                    </div>
                    {data.teachers.slice(0, 4).map((teacher) => {
                      const items = data.assignments.filter(
                        (item) => item.teacherId === teacher.id,
                      );
                      const progress = completionRate(items);
                      return (
                        <div className="progress-row" key={teacher.id}>
                          <span className="progress-row-name">
                            {teacher.name}
                          </span>
                          <div className="progress-track">
                            <div
                              className="progress-fill"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                          <span className="progress-row-value">
                            {progress}%
                          </span>
                        </div>
                      );
                    })}
                    {data.teachers.length === 0 && (
                      <EmptyState text="Add teachers to begin tracking progress." />
                    )}
                  </div>
                </section>
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2>Needs your attention</h2>
                      <p>Completed notes waiting for review</p>
                    </div>
                    <span className="attention-tag">
                      {pendingReviews.length} pending
                    </span>
                  </div>
                  <div className="attention-list">
                    {pendingReviews.slice(0, 4).map((item) => (
                      <div className="attention-item" key={item.id}>
                        <div className="attention-mark">
                          <FileText size={14} />
                        </div>
                        <div className="attention-copy">
                          <strong>{item.teacherName}</strong>
                          <span>{item.moduleTitle}</span>
                        </div>
                        <button
                          className="review-button"
                          type="button"
                          onClick={() => setView("assignments")}
                        >
                          Review
                        </button>
                      </div>
                    ))}
                    {pendingReviews.length === 0 && (
                      <EmptyState text="You're all caught up on reflections." />
                    )}
                  </div>
                </section>
              </div>
              <div className="lower-grid">
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2>Recently assigned</h2>
                      <p>Latest training added to teacher plans</p>
                    </div>
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => setView("assignments")}
                    >
                      All assignments <ChevronRight size={13} />
                    </button>
                  </div>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Teacher</th>
                          <th>Module</th>
                          <th>Due</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.assignments.slice(0, 4).map((item) => (
                          <tr key={item.id}>
                            <td>{item.teacherName}</td>
                            <td>{item.moduleTitle}</td>
                            <td>{dateLabel(item.dueDate)}</td>
                            <td>
                              <StatusPill status={item.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {data.assignments.length === 0 && (
                      <EmptyState text="No module assignments yet." />
                    )}
                  </div>
                </section>
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2>Training library</h2>
                      <p>Available learning modules</p>
                    </div>
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => setView("modules")}
                    >
                      Manage library <ChevronRight size={13} />
                    </button>
                  </div>
                  <div className="attention-list">
                    {data.modules
                      .filter((item) => item.active)
                      .slice(0, 4)
                      .map((item) => (
                        <div className="attention-item" key={item.id}>
                          <div
                            className="attention-mark"
                            style={{ background: "#edf3ee", color: "#3a7453" }}
                          >
                            <BookOpen size={14} />
                          </div>
                          <div className="attention-copy">
                            <strong>{item.title}</strong>
                            <span>
                              {item.category} · {item.durationHours} hours
                            </span>
                          </div>
                          <span
                            className="attention-tag"
                            style={{ background: "#edf3ee", color: "#39704e" }}
                          >
                            {
                              data.assignments.filter(
                                (assignment) => assignment.moduleId === item.id,
                              ).length
                            }{" "}
                            assigned
                          </span>
                        </div>
                      ))}
                    {data.modules.filter((item) => item.active).length ===
                      0 && (
                      <EmptyState text="Create your first training module." />
                    )}
                  </div>
                </section>
              </div>
            </>
          )}

          {view === "modules" && (
            <section className="panel">
              <div className="view-toolbar">
                <span>{filteredModules.length} modules in library</span>
                <span>
                  {data.modules.filter((item) => item.active).length} active
                </span>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Module</th>
                      <th>Category</th>
                      <th>Duration</th>
                      <th>Assigned</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredModules.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <strong style={{ color: "#343a33", fontWeight: 600 }}>
                            {item.title}
                          </strong>
                          <div
                            style={{
                              maxWidth: 350,
                              overflow: "hidden",
                              marginTop: 4,
                              color: "#858b82",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {item.description}
                          </div>
                        </td>
                        <td>{item.category}</td>
                        <td>
                          {item.durationHours} hr
                          {item.durationHours === 1 ? "" : "s"}
                        </td>
                        <td>
                          {
                            data.assignments.filter(
                              (assignment) => assignment.moduleId === item.id,
                            ).length
                          }
                        </td>
                        <td>
                          <StatusPill
                            status={item.active ? "active" : "inactive"}
                          />
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: 7 }}>
                            <button
                              className="icon-button"
                              type="button"
                              title="Edit module"
                              aria-label={`Edit ${item.title}`}
                              onClick={() => setModuleDialog(item)}
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              className="icon-button"
                              type="button"
                              title={
                                item.active
                                  ? "Archive module"
                                  : "Restore module"
                              }
                              aria-label={`${item.active ? "Archive" : "Restore"} ${item.title}`}
                              onClick={() => void setModuleActive(item)}
                            >
                              {item.active ? (
                                <Archive size={14} />
                              ) : (
                                <RotateCcw size={14} />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredModules.length === 0 && (
                  <EmptyState
                    text={
                      search
                        ? "No modules match your search."
                        : "Your training library is empty."
                    }
                  />
                )}
              </div>
            </section>
          )}

          {view === "teachers" && (
            <section className="panel">
              <div className="view-toolbar">
                <span>{filteredTeachers.length} teachers</span>
                <span>Average completion: {overallProgress}%</span>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Teacher</th>
                      <th>Specialty</th>
                      <th>Modules complete</th>
                      <th>Progress</th>
                      <th>Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTeachers.map((teacher) => {
                      const items = data.assignments.filter(
                        (assignment) => assignment.teacherId === teacher.id,
                      );
                      const complete = items.filter(
                        (assignment) => assignment.status === "completed",
                      ).length;
                      const progress = completionRate(items);
                      return (
                        <tr key={teacher.id}>
                          <td>
                            <div className="teacher-cell">
                              <div className="avatar">
                                {initials(teacher.name)}
                              </div>
                              <div>
                                <strong>{teacher.name}</strong>
                                <span>{teacher.email}</span>
                              </div>
                            </div>
                          </td>
                          <td>{teacher.specialty}</td>
                          <td>
                            {complete} / {items.length}
                          </td>
                          <td>
                            <div
                              style={{
                                display: "flex",
                                minWidth: 110,
                                alignItems: "center",
                                gap: 8,
                              }}
                            >
                              <div
                                className="progress-track"
                                style={{ flex: 1, height: 5 }}
                              >
                                <div
                                  className="progress-fill"
                                  style={{ width: `${progress}%` }}
                                />
                              </div>
                              <span>{progress}%</span>
                            </div>
                          </td>
                          <td>
                            <StatusPill status={teacher.status} />
                          </td>
                          <td>
                            <button
                              className="review-button"
                              type="button"
                              onClick={() => setSelectedTeacher(teacher.id)}
                            >
                              View progress
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {filteredTeachers.length === 0 && (
                  <EmptyState text="No teachers match your search." />
                )}
              </div>
            </section>
          )}

          {view === "assignments" && (
            <section className="panel">
              <div className="view-toolbar">
                <span>{filteredAssignments.length} assignments</span>
                <span>{pendingReviews.length} reflections awaiting review</span>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Teacher</th>
                      <th>Training module</th>
                      <th>Assigned</th>
                      <th>Due date</th>
                      <th>Status</th>
                      <th>Completion note</th>
                      <th>Review</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAssignments.map((item) => (
                      <tr key={item.id}>
                        <td>{item.teacherName}</td>
                        <td>{item.moduleTitle}</td>
                        <td>{dateLabel(item.assignedAt)}</td>
                        <td>{dateLabel(item.dueDate)}</td>
                        <td>
                          <StatusPill status={item.status} />
                        </td>
                        <td>
                          {item.completionNote ? (
                            <button
                              className="text-button"
                              type="button"
                              onClick={() => setSelectedTeacher(item.teacherId)}
                            >
                              <FileText size={13} />
                              Read note
                            </button>
                          ) : (
                            <span style={{ color: "#9ba198" }}>
                              Not submitted
                            </span>
                          )}
                        </td>
                        <td>
                          {item.completionNote &&
                          item.status === "completed" ? (
                            <button
                              className="review-button"
                              type="button"
                              onClick={() => void reviewNote(item)}
                            >
                              {item.noteReviewed
                                ? "Reviewed · undo"
                                : "Mark reviewed"}
                            </button>
                          ) : (
                            <span style={{ color: "#9ba198" }}>—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredAssignments.length === 0 && (
                  <EmptyState text="No assignments match your search." />
                )}
              </div>
            </section>
          )}
        </main>
      </div>

      {moduleDialog && (
        <ModalShell
          title={
            moduleDialog === "new"
              ? "Create a training module"
              : "Edit training module"
          }
          description="Keep learning content clear and actionable for teachers."
          onClose={() => setModuleDialog(null)}
        >
          <form
            className="modal-body"
            onSubmit={(event) => {
              event.preventDefault();
              void saveModule(new FormData(event.currentTarget));
            }}
          >
            <div className="field">
              <label htmlFor="module-title">Module title</label>
              <input
                id="module-title"
                name="title"
                required
                maxLength={100}
                defaultValue={moduleDialog === "new" ? "" : moduleDialog.title}
                placeholder="e.g. Inclusive online classrooms"
              />
            </div>
            <div className="field">
              <label htmlFor="module-category">Category</label>
              <select
                id="module-category"
                name="category"
                required
                defaultValue={
                  moduleDialog === "new"
                    ? "Classroom practice"
                    : moduleDialog.category
                }
              >
                <option>Classroom practice</option>
                <option>Safeguarding</option>
                <option>Platform skills</option>
                <option>Subject knowledge</option>
                <option>Professional development</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="module-duration">
                Estimated duration (hours)
              </label>
              <input
                id="module-duration"
                name="durationHours"
                type="number"
                min="1"
                max="100"
                required
                defaultValue={
                  moduleDialog === "new" ? 1 : moduleDialog.durationHours
                }
              />
            </div>
            <div className="field">
              <label htmlFor="module-description">Description</label>
              <textarea
                id="module-description"
                name="description"
                required
                maxLength={1000}
                defaultValue={
                  moduleDialog === "new" ? "" : moduleDialog.description
                }
                placeholder="What will teachers learn or practise?"
              />
            </div>
            <div className="modal-actions">
              <button
                className="secondary-button"
                type="button"
                onClick={() => setModuleDialog(null)}
              >
                Cancel
              </button>
              <button
                className="primary-button"
                type="submit"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : moduleDialog === "new"
                    ? "Create module"
                    : "Save changes"}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {assignDialog !== null && (
        <ModalShell
          title="Assign training"
          description="Add a module to an individual teacher's development plan."
          onClose={() => setAssignDialog(null)}
        >
          <form
            className="modal-body"
            onSubmit={(event) => {
              event.preventDefault();
              void saveAssignment(new FormData(event.currentTarget));
            }}
          >
            <div className="field">
              <label htmlFor="assign-teacher">Teacher</label>
              <select
                id="assign-teacher"
                name="teacherId"
                required
                defaultValue=""
              >
                <option value="" disabled>
                  Select a teacher
                </option>
                {data.teachers
                  .filter((teacher) => teacher.status === "active")
                  .map((teacher) => (
                    <option key={teacher.id} value={teacher.id}>
                      {teacher.name} · {teacher.specialty}
                    </option>
                  ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="assign-module">Training module</label>
              <select
                id="assign-module"
                name="moduleId"
                required
                defaultValue={assignDialog || ""}
              >
                <option value="" disabled>
                  Select a module
                </option>
                {data.modules
                  .filter((item) => item.active)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="assign-due">Due date</label>
              <input
                id="assign-due"
                name="dueDate"
                type="date"
                min={assignMinDate}
                value={assignDueDate}
                onChange={(event) => setAssignDueDate(event.target.value)}
                required
              />
              <span className="field-hint">
                Teachers will see this date in their training plan.
              </span>
            </div>
            <div className="modal-actions">
              <button
                className="secondary-button"
                type="button"
                onClick={() => setAssignDialog(null)}
              >
                Cancel
              </button>
              <button
                className="primary-button"
                type="submit"
                disabled={saving}
              >
                {saving ? "Assigning..." : "Assign module"}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {selectedTeacher !== null &&
        (() => {
          const teacher = data.teachers.find(
            (candidate) => candidate.id === selectedTeacher,
          );
          if (!teacher) return null;
          const items = data.assignments.filter(
            (assignment) => assignment.teacherId === teacher.id,
          );
          return (
            <ModalShell
              title={teacher.name}
              description={`${teacher.specialty} · ${teacher.email}`}
              onClose={() => setSelectedTeacher(null)}
            >
              <div className="modal-body">
                <div className="progress-summary">
                  <strong>{completionRate(items)}%</strong>
                  <span>
                    {items.filter((item) => item.status === "completed").length}{" "}
                    of {items.length} modules completed
                  </span>
                </div>
                <div className="detail-list">
                  {items.map((item) => (
                    <article className="detail-assignment" key={item.id}>
                      <div className="detail-assignment-top">
                        <strong>{item.moduleTitle}</strong>
                        <StatusPill status={item.status} />
                      </div>
                      <small>Due {dateLabel(item.dueDate)}</small>
                      {item.completionNote && <p>{item.completionNote}</p>}
                      {item.completionNote && (
                        <small>
                          {item.noteReviewed
                            ? "Reviewed by admin"
                            : "Awaiting admin review"}
                        </small>
                      )}
                    </article>
                  ))}
                  {items.length === 0 && (
                    <EmptyState text="No training has been assigned yet." />
                  )}
                </div>
                <div className="modal-actions">
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => setSelectedTeacher(null)}
                  >
                    Close
                  </button>
                  <button
                    className="primary-button"
                    type="button"
                    onClick={() => {
                      setSelectedTeacher(null);
                      openAssign(0);
                    }}
                  >
                    <Plus size={14} />
                    Assign training
                  </button>
                </div>
              </div>
            </ModalShell>
          );
        })()}
    </div>
  );
}

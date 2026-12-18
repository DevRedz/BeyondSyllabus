"use client";

import { useRef, useState, type DragEvent } from "react";

export type ResumeSection = "skills" | "projects";

export type ResumeItem = {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  itemType: "skill" | "resume_bullet";
  text: string;
  category: string | null;
  evidence: string | null;
  term: string | null;
  resumeSection: ResumeSection | null;
  resumePosition: number | null;
  isPublic: boolean;
  createdAt: string;
};

const MAX_TEXT_LENGTH = { skill: 160, resume_bullet: 1200 } as const;

type ResumeBuilderProps = {
  items: ResumeItem[];
  isSignedIn: boolean;
  displayName: string;
  email: string;
  authError: boolean;
  loadError: string;
};

function orderedItems(items: ResumeItem[], section: ResumeSection) {
  return items
    .filter((item) => item.resumeSection === section)
    .sort((left, right) => (left.resumePosition ?? 0) - (right.resumePosition ?? 0));
}

function itemSection(item: ResumeItem): ResumeSection {
  return item.itemType === "skill" ? "skills" : "projects";
}

function projectTechnologies(evidence: string | null) {
  if (!evidence) return [];
  try {
    const value = JSON.parse(evidence) as { technologiesUsed?: unknown };
    return Array.isArray(value.technologiesUsed)
      ? value.technologiesUsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function projectGroups(items: ResumeItem[]) {
  const groups = new Map<string, {
    key: string;
    courseCode: string;
    courseTitle: string;
    projectTitle: string | null;
    term: string | null;
    technologies: Set<string>;
    items: ResumeItem[];
  }>();
  for (const item of items) {
    const projectTitle = item.category?.trim() || null;
    const key = `${item.courseId}|${projectTitle?.toLocaleLowerCase() ?? ""}|${item.term ?? ""}`;
    const group = groups.get(key) ?? {
      key,
      courseCode: item.courseCode,
      courseTitle: item.courseTitle,
      projectTitle,
      term: item.term,
      technologies: new Set<string>(),
      items: [],
    };
    projectTechnologies(item.evidence).forEach((technology) => group.technologies.add(technology));
    group.items.push(item);
    groups.set(key, group);
  }
  return Array.from(groups.values());
}

function skillLines(skills: ResumeItem[]) {
  const categories = new Map<string, string[]>();
  for (const skill of skills) {
    const category = skill.category?.replace(/_/g, " ").trim() || "Skills";
    categories.set(category, [...(categories.get(category) ?? []), skill.text]);
  }
  return Array.from(categories, ([category, names]) => `${category}: ${names.join(", ")}`);
}

function resumeAsText(name: string, email: string, skills: ResumeItem[], projects: ResumeItem[]) {
  const lines = [name];
  if (email) lines.push(email);
  if (skills.length) lines.push("", "SKILLS", ...skillLines(skills));
  if (projects.length) {
    lines.push("", "PROJECTS");
    projectGroups(projects).forEach((group, index) => {
      if (index > 0) lines.push("");
      lines.push(group.projectTitle ?? `${group.courseCode} · ${group.courseTitle}`);
      if (group.projectTitle) {
        lines.push([
          group.term,
          `${group.courseCode} · ${group.courseTitle}`,
          "Course project",
          ...Array.from(group.technologies),
        ].filter(Boolean).join(" · "));
      }
      group.items.forEach((item) => lines.push(`• ${item.text}`));
    });
  }
  return `${lines.join("\n")}\n`;
}

export default function ResumeBuilder({
  items: initialItems,
  isSignedIn,
  displayName,
  email,
  authError,
  loadError,
}: ResumeBuilderProps) {
  const [items, setItems] = useState(initialItems);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveMessage, setSaveMessage] = useState("");
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<ResumeSection | null>(null);
  const [actionMessage, setActionMessage] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [editError, setEditError] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const latestSnapshot = useRef(initialItems);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  const libraryItems = items.filter((item) => item.resumeSection === null);
  const skills = orderedItems(items, "skills");
  const projects = orderedItems(items, "projects");

  function persist(nextItems: ResumeItem[]) {
    latestSnapshot.current = nextItems;
    setSaveState("saving");
    setSaveMessage("Saving your layout…");
    saveQueue.current = saveQueue.current
      .catch(() => undefined)
      .then(async () => {
        const response = await fetch("/api/resume/layout", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: nextItems.map((item) => ({
              id: item.id,
              section: item.resumeSection,
              position: item.resumePosition,
            })),
          }),
        });
        const result = (await response.json().catch(() => ({}))) as { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Your resume could not be saved.");
        if (latestSnapshot.current === nextItems) {
          setSaveState("saved");
          setSaveMessage("Layout saved");
        }
      })
      .catch((error: unknown) => {
        if (latestSnapshot.current === nextItems) {
          setSaveState("error");
          setSaveMessage(error instanceof Error ? error.message : "Your resume could not be saved.");
        }
      });
  }

  function moveItem(id: string, section: ResumeSection | null, beforeId?: string) {
    const moving = items.find((item) => item.id === id);
    if (!moving) return;
    if (section && itemSection(moving) !== section) {
      setActionMessage(
        moving.itemType === "skill"
          ? "Skills belong in the Skills section."
          : "Resume bullets belong in Projects.",
      );
      return;
    }

    const nextOrder: Record<ResumeSection, ResumeItem[]> = {
      skills: orderedItems(items, "skills").filter((item) => item.id !== id),
      projects: orderedItems(items, "projects").filter((item) => item.id !== id),
    };
    if (section) {
      const destination = nextOrder[section];
      const beforeIndex = beforeId
        ? destination.findIndex((item) => item.id === beforeId)
        : -1;
      const insertAt = beforeIndex < 0 ? destination.length : beforeIndex;
      destination.splice(insertAt, 0, moving);
    }

    const positionById = new Map<string, { section: ResumeSection; position: number }>();
    for (const target of ["skills", "projects"] as const) {
      nextOrder[target].forEach((item, position) => {
        positionById.set(item.id, { section: target, position });
      });
    }

    const nextItems = items.map((item) => {
      const placement = positionById.get(item.id);
      return placement
        ? { ...item, resumeSection: placement.section, resumePosition: placement.position }
        : { ...item, resumeSection: null, resumePosition: null };
    });
    setItems(nextItems);
    setActionMessage("");
    persist(nextItems);
  }

  function startEditing(item: ResumeItem) {
    setEditingId(item.id);
    setEditDraft(item.text);
    setEditError("");
  }

  function cancelEditing() {
    setEditingId(null);
    setEditError("");
  }

  async function saveEdit(item: ResumeItem) {
    const text = editDraft.trim();
    if (!text) {
      setEditError("The text can’t be empty.");
      return;
    }
    if (text === item.text) {
      cancelEditing();
      return;
    }
    setIsSavingEdit(true);
    setEditError("");
    try {
      const response = await fetch(`/api/profile/items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const result = (await response.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not save your edit.");
      const savedText = result.text ?? text;
      setItems((current) => {
        const next = current.map((entry) => (entry.id === item.id ? { ...entry, text: savedText } : entry));
        latestSnapshot.current = next;
        return next;
      });
      setEditingId(null);
      setActionMessage("Edit saved.");
    } catch (error) {
      setEditError(error instanceof Error ? error.message : "Could not save your edit.");
    } finally {
      setIsSavingEdit(false);
    }
  }

  async function copyText(text: string, successMessage: string) {
    try {
      await navigator.clipboard.writeText(text);
      setActionMessage(successMessage);
    } catch {
      setActionMessage("Your browser blocked copying. Select the text and copy it instead.");
    }
  }

  function downloadText() {
    const blob = new Blob([resumeAsText(displayName, email, skills, projects)], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "beyond-syllabus-resume.txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  function renderEditor(item: ResumeItem) {
    const maxLength = MAX_TEXT_LENGTH[item.itemType];
    return (
      <form
        className="resume-edit-form"
        onSubmit={(event) => {
          event.preventDefault();
          void saveEdit(item);
        }}
      >
        <textarea
          aria-label={`Edit ${item.itemType === "skill" ? "skill" : "bullet point"}`}
          value={editDraft}
          maxLength={maxLength}
          rows={item.itemType === "skill" ? 1 : 3}
          autoFocus
          onChange={(event) => setEditDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") cancelEditing();
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey || item.itemType === "skill")) {
              event.preventDefault();
              void saveEdit(item);
            }
          }}
        />
        {item.isPublic && item.itemType === "resume_bullet" ? (
          <p className="resume-edit-note">This bullet is shared, so the community copy will show your new wording.</p>
        ) : null}
        {editError ? <p className="resume-edit-error" role="alert">{editError}</p> : null}
        <div className="resume-edit-actions">
          <button type="submit" disabled={isSavingEdit}>{isSavingEdit ? "Saving…" : "Save"}</button>
          <button type="button" onClick={cancelEditing} disabled={isSavingEdit}>Cancel</button>
          <span>{editDraft.length}/{maxLength}</span>
        </div>
      </form>
    );
  }

  function handleDrop(event: DragEvent, section: ResumeSection, beforeId?: string) {
    event.preventDefault();
    event.stopPropagation();
    const id = event.dataTransfer.getData("text/plain") || draggingId;
    if (id && id !== beforeId) moveItem(id, section, beforeId);
    setDraggingId(null);
    setDropTarget(null);
  }

  function renderBlock(item: ResumeItem, section: ResumeSection, index: number) {
    const sectionItems = orderedItems(items, section);
    return (
      <article
        className={`resume-block resume-block-${item.itemType}${draggingId === item.id ? " is-dragging" : ""}${editingId === item.id ? " is-editing" : ""}`}
        key={item.id}
        draggable={editingId !== item.id}
        tabIndex={0}
        title={item.itemType === "skill" ? `From ${item.courseCode} · ${item.courseTitle}` : undefined}
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", item.id);
          setDraggingId(item.id);
        }}
        onDragEnd={() => {
          setDraggingId(null);
          setDropTarget(null);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => handleDrop(event, section, item.id)}
      >
        <span className="resume-block-grip" aria-hidden="true">⠿</span>
        {editingId === item.id ? (
          renderEditor(item)
        ) : (
          <div className="resume-block-copy">
            <strong>{item.text}</strong>
            {section === "skills" && item.category ? (
              <span className="resume-block-category">{item.category.replace(/_/g, " ")}</span>
            ) : null}
          </div>
        )}
        <button
          className="resume-block-action"
          type="button"
          onClick={() => startEditing(item)}
          disabled={editingId === item.id}
          aria-label={`Edit ${item.itemType === "skill" ? "skill" : "bullet point"}`}
          title="Edit wording"
        >
          ✎
        </button>
        <button
          className="resume-block-action"
          type="button"
          onClick={() => void copyText(item.text, "Copied to clipboard.")}
          aria-label={`Copy ${item.itemType === "skill" ? "skill" : "bullet point"}`}
          title="Copy text"
        >
          ⧉
        </button>
        <button
          className="resume-block-move"
          type="button"
          disabled={index === 0}
          onClick={() => moveItem(item.id, section, sectionItems[index - 1]?.id)}
          aria-label={`Move ${item.itemType === "skill" ? "skill" : "bullet point"} up`}
          title="Move up"
        >
          ↑
        </button>
        <button
          className="resume-block-move"
          type="button"
          disabled={index >= sectionItems.length - 1}
          onClick={() => moveItem(item.id, section, sectionItems[index + 2]?.id)}
          aria-label={`Move ${item.itemType === "skill" ? "skill" : "bullet point"} down`}
          title="Move down"
        >
          ↓
        </button>
        <button
          className="resume-block-remove"
          type="button"
          onClick={() => moveItem(item.id, null)}
          aria-label={`Remove ${item.itemType === "skill" ? "skill" : "bullet point"} from resume`}
          title="Return to saved items"
        >
          ×
        </button>
        <span className="resume-block-order">{index + 1}</span>
      </article>
    );
  }

  function renderLibraryItem(item: ResumeItem) {
    const destination = itemSection(item);
    return (
      <article
        className={`resume-library-block resume-library-${item.itemType}${draggingId === item.id ? " is-dragging" : ""}`}
        key={item.id}
        draggable={editingId !== item.id}
        tabIndex={0}
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", item.id);
          setDraggingId(item.id);
        }}
        onDragEnd={() => {
          setDraggingId(null);
          setDropTarget(null);
        }}
      >
        <span className="resume-library-kind">{item.itemType === "skill" ? "Skill" : "Project bullet"}</span>
        {editingId === item.id ? renderEditor(item) : <strong>{item.text}</strong>}
        <span className="resume-library-source">
          {item.category ? `${item.category} · ` : ""}{item.term ? `${item.term} · ` : ""}{item.courseCode} · {item.courseTitle}
        </span>
        {editingId === item.id ? null : (
          <div className="resume-library-actions">
            <button type="button" onClick={() => moveItem(item.id, destination)}>
              Add to {destination === "skills" ? "Skills" : "Projects"}
            </button>
            <button type="button" onClick={() => startEditing(item)}>Edit</button>
            <button type="button" onClick={() => void copyText(item.text, "Copied to clipboard.")}>Copy</button>
          </div>
        )}
      </article>
    );
  }

  const projectCourseGroups = projectGroups(projects);

  return (
    <section className="resume-builder-page">
      <div className="resume-builder-heading">
        <div>
          <p className="eyebrow">Your work, arranged your way</p>
          <h1>Resume</h1>
          <p>Drag saved blocks onto the page. Move them to change the order, or use the add buttons.</p>
        </div>
        <div className="resume-heading-actions">
          <span className={`resume-save-status is-${saveState}`} role="status" aria-live="polite">
            {saveMessage || (items.length ? `${items.length - libraryItems.length} placed` : "No saved blocks yet")}
          </span>
          <button
            className="resume-print-button"
            type="button"
            disabled={!skills.length && !projects.length}
            onClick={() => void copyText(resumeAsText(displayName, email, skills, projects), "Resume copied as plain text. Paste it into your own resume.")}
          >
            Copy all as text
          </button>
          <button
            className="resume-print-button"
            type="button"
            disabled={!skills.length && !projects.length}
            onClick={downloadText}
          >
            Download .txt
          </button>
          <button className="resume-print-button" type="button" onClick={() => window.print()}>
            Print / Save PDF
          </button>
        </div>
      </div>

      {authError ? (
        <div className="message error" role="alert">Google sign-in could not be completed. Please try again.</div>
      ) : null}
      {loadError ? <div className="message error" role="alert">{loadError}</div> : null}
      <p className="resume-action-message" role="status" aria-live="polite">{actionMessage}</p>
      {!isSignedIn ? (
        <div className="message resume-signin-message" role="status">
          Sign in to see your saved skills and resume bullets here.
        </div>
      ) : null}

      <div className="resume-workspace">
        <aside className="resume-library" aria-labelledby="resume-library-heading">
          <div className="resume-panel-heading">
            <div>
              <p className="eyebrow">Saved blocks</p>
              <h2 id="resume-library-heading">Your library</h2>
            </div>
            <span>{libraryItems.length}</span>
          </div>
          <p className="resume-library-help">Drag a block onto the matching section, or add it with a button.</p>
          {libraryItems.length ? (
            <div className="resume-library-list">{libraryItems.map(renderLibraryItem)}</div>
          ) : (
            <div className="resume-library-empty">
              {items.length ? "All your saved blocks are on the resume." : "Save skills and bullets from Course skills or Syllabus review to start building."}
            </div>
          )}
        </aside>

        <div className="resume-canvas-wrap">
          <div className="resume-canvas-toolbar">
            <span>Resume preview</span>
            <span>Changes save automatically</span>
          </div>
          <div className="resume-paper">
            <header className="resume-paper-header">
              <p className="resume-paper-label">Resume</p>
              <h2>{displayName}</h2>
              {email ? <p>{email}</p> : <p className="resume-contact-placeholder">Your email</p>}
            </header>

            <section
              className={`resume-drop-section resume-drop-skills${dropTarget === "skills" ? " is-drop-target" : ""}`}
              aria-labelledby="resume-skills-heading"
              onDragOver={(event) => {
                event.preventDefault();
                setDropTarget("skills");
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null);
              }}
              onDrop={(event) => handleDrop(event, "skills")}
            >
              <div className="resume-section-title-row">
                <h3 id="resume-skills-heading">Skills</h3>
                <span>{skills.length ? `${skills.length} selected` : "Add skills"}</span>
              </div>
              {skills.length ? (
                <div className="resume-placed-list">{skills.map((item, index) => renderBlock(item, "skills", index))}</div>
              ) : (
                <div className="resume-drop-empty">Drop skill blocks here to build this section.</div>
              )}
            </section>

            <section
              className={`resume-drop-section resume-drop-projects${dropTarget === "projects" ? " is-drop-target" : ""}`}
              aria-labelledby="resume-projects-heading"
              onDragOver={(event) => {
                event.preventDefault();
                setDropTarget("projects");
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null);
              }}
              onDrop={(event) => handleDrop(event, "projects")}
            >
              <div className="resume-section-title-row">
                <h3 id="resume-projects-heading">Projects</h3>
                <span>{projects.length ? `${projects.length} bullets` : "Add project bullets"}</span>
              </div>
              {projects.length ? (
                <div className="resume-project-groups">
                  {projectCourseGroups.map((group) => (
                    <div className="resume-project-group" key={group.key}>
                      <h4>{group.projectTitle ?? `${group.courseCode} · ${group.courseTitle}`}</h4>
                      {group.projectTitle ? (
                        <p>
                          {group.term ? `${group.term} · ` : ""}{group.courseCode} · {group.courseTitle} · Course project
                          {group.technologies.size ? ` · ${Array.from(group.technologies).join(" · ")}` : ""}
                        </p>
                      ) : null}
                      {group.items.map((item) => {
                        const index = projects.findIndex((project) => project.id === item.id);
                        return renderBlock(item, "projects", index);
                      })}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="resume-drop-empty">Drop resume bullet blocks here to show course projects.</div>
              )}
            </section>

            <footer className="resume-paper-footer">Built with Beyond Syllabus</footer>
          </div>
        </div>
      </div>
    </section>
  );
}

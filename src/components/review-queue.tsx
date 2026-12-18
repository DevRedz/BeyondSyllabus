"use client";

import { useState } from "react";

export const MAX_SKILL_LENGTH = 160;
export const MAX_BULLET_LENGTH = 1200;

export type Analysis = {
  course_name: string;
  source_readable: boolean;
  skillsets: Array<{
    category: string;
    skills: Array<{ name: string; evidence: string }>;
  }>;
  resume_bullets: string[];
};

export type ReviewTab = "skills" | "bullets";

type Props = {
  analysis: Analysis | null;
  selectedCourseTitle: string;
  activeTab: ReviewTab;
  setActiveTab: (tab: ReviewTab) => void;
  selectedCount: number;
  skillCount: number;
  selectedSkills: Set<string>;
  selectedBullets: Set<number>;
  skillKey: (category: string, name: string) => string;
  toggleSkill: (category: string, name: string) => void;
  toggleBullet: (index: number) => void;
  shareSelectedItems: boolean;
  setShareSelectedItems: (value: boolean) => void;
  isSignedIn: boolean;
  isSaving: boolean;
  targetRoleError: string;
  onSave: () => void;
  errorMessage: string;
  successMessage: string;
  assignmentStatus: string;
  skillEdits: Record<string, string>;
  bulletEdits: Record<number, string>;
  onEditSkill: (category: string, name: string, text: string | null) => void;
  onEditBullet: (index: number, text: string | null) => void;
};

type EditableTextProps = {
  original: string;
  edited: string | undefined;
  maxLength: number;
  multiline: boolean;
  isEditing: boolean;
  onStartEditing: () => void;
  onStopEditing: () => void;
  onChange: (text: string | null) => void;
};

function EditableText({
  original,
  edited,
  maxLength,
  multiline,
  isEditing,
  onStartEditing,
  onStopEditing,
  onChange,
}: EditableTextProps) {
  const [draft, setDraft] = useState(edited ?? original);

  function finish() {
    const text = draft.trim();
    onChange(text && text !== original ? text : null);
    if (!text) setDraft(original);
    onStopEditing();
  }

  if (isEditing) {
    return (
      <div className="review-edit">
        {multiline ? (
          <textarea
            aria-label="Edit wording"
            value={draft}
            maxLength={maxLength}
            rows={3}
            autoFocus
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) finish();
              if (event.key === "Escape") onStopEditing();
            }}
          />
        ) : (
          <input
            type="text"
            aria-label="Edit wording"
            value={draft}
            maxLength={maxLength}
            autoFocus
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                finish();
              }
              if (event.key === "Escape") onStopEditing();
            }}
          />
        )}
        <div className="review-edit-actions">
          <button type="button" className="review-edit-done" onClick={finish}>Done</button>
          <button
            type="button"
            onClick={() => {
              setDraft(edited ?? original);
              onStopEditing();
            }}
          >
            Cancel
          </button>
          <span>{draft.length}/{maxLength}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="review-edit-actions">
      <button type="button" onClick={onStartEditing}>
        Edit wording
      </button>
      {edited !== undefined ? (
        <>
          <span className="review-edited-tag">Edited</span>
          <button
            type="button"
            onClick={() => {
              setDraft(original);
              onChange(null);
            }}
          >
            Use AI wording
          </button>
        </>
      ) : null}
    </div>
  );
}

export default function ReviewQueue({
  analysis,
  selectedCourseTitle,
  activeTab,
  setActiveTab,
  selectedCount,
  skillCount,
  selectedSkills,
  selectedBullets,
  skillKey,
  toggleSkill,
  toggleBullet,
  shareSelectedItems,
  setShareSelectedItems,
  isSignedIn,
  isSaving,
  targetRoleError,
  onSave,
  errorMessage,
  successMessage,
  assignmentStatus,
  skillEdits,
  bulletEdits,
  onEditSkill,
  onEditBullet,
}: Props) {
  const [editingKey, setEditingKey] = useState<string | null>(null);
  return (
    <section className="curation-results" aria-label="Generated results">
      {errorMessage ? <div className="message error" role="alert">{errorMessage}</div> : null}
      {successMessage ? <div className="message success" role="status">{successMessage}</div> : null}

      {!analysis ? (
        <div className="empty-preview">
          <div className="empty-preview-heading">
            <p className="eyebrow">A thoughtful first draft</p>
            <h2>Your coursework has more to say.</h2>
            <p>Start with a course. Add an assignment if you have one, then keep only the skills and project details that are true for you.</p>
          </div>
          <ol className="empty-preview-steps">
            <li><span>01</span><div><strong>Choose a course</strong><small>We’ll use its description or syllabus for skill ideas.</small></div></li>
            <li><span>02</span><div><strong>Add project context</strong><small>Assignment instructions help us ask better questions.</small></div></li>
            <li><span>03</span><div><strong>Review and keep</strong><small>You decide what belongs in your resume.</small></div></li>
          </ol>
          <p className="empty-preview-footnote">Nothing is saved until you choose it.</p>
        </div>
      ) : (
        <>
          <div className="review-heading">
            <div>
              <p className="eyebrow">Your review queue</p>
              <h2>{analysis.course_name || selectedCourseTitle}</h2>
              <p>Keep the suggestions you can stand behind.</p>
            </div>
            <span className="selection-count">{selectedCount} selected</span>
          </div>

          <div className="review-tabs" role="tablist" aria-label="Generated content">
            <button type="button" role="tab" aria-selected={activeTab === "skills"} className={activeTab === "skills" ? "active" : ""} onClick={() => setActiveTab("skills")}>
              Skills <span>{skillCount}</span>
            </button>
            <button type="button" role="tab" aria-selected={activeTab === "bullets"} className={activeTab === "bullets" ? "active" : ""} onClick={() => setActiveTab("bullets")}>
              Project bullets <span>{analysis.resume_bullets.length}</span>
            </button>
          </div>

          {activeTab === "skills" ? (
            <div className="review-list" role="tabpanel">
              {analysis.skillsets.length === 0 ? (
                <p className="review-empty-message">No evidence-backed skills were found for this course. Try adding a syllabus with more course detail.</p>
              ) : analysis.skillsets.map((category) => (
                <section className="skill-category" key={category.category}>
                  <h3>{category.category.replace(/_/g, " ")}</h3>
                  {category.skills.map((skill, skillIndex) => {
                    const key = skillKey(category.category, skill.name);
                    const inputId = `review-skill-${category.category}-${skillIndex}`.replace(/\s+/g, "-");
                    const edited = skillEdits[key];
                    return (
                      <div className="review-item skill-item" key={key}>
                        <input id={inputId} type="checkbox" checked={selectedSkills.has(key)} onChange={() => toggleSkill(category.category, skill.name)} />
                        <div className="review-item-body">
                          {editingKey === key ? null : (
                            <label htmlFor={inputId} className="review-item-copy">
                              <strong>{edited ?? skill.name}</strong>
                              <span>{skill.evidence}</span>
                            </label>
                          )}
                          <EditableText
                            original={skill.name}
                            edited={edited}
                            maxLength={MAX_SKILL_LENGTH}
                            multiline={false}
                            isEditing={editingKey === key}
                            onStartEditing={() => setEditingKey(key)}
                            onStopEditing={() => setEditingKey(null)}
                            onChange={(text) => onEditSkill(category.category, skill.name, text)}
                          />
                        </div>
                      </div>
                    );
                  })}
                </section>
              ))}
            </div>
          ) : (
            <div className="review-list" role="tabpanel">
              {analysis.resume_bullets.length ? (
                analysis.resume_bullets.map((bullet, index) => {
                  const key = `bullet-${index}`;
                  const inputId = `review-bullet-${index}`;
                  const edited = bulletEdits[index];
                  return (
                    <div className="review-item bullet-item" key={`${index}-${bullet}`}>
                      <input id={inputId} type="checkbox" checked={selectedBullets.has(index)} onChange={() => toggleBullet(index)} />
                      <div className="review-item-body">
                        {editingKey === key ? null : (
                          <label htmlFor={inputId} className="review-item-copy">{edited ?? bullet}</label>
                        )}
                        <EditableText
                          original={bullet}
                          edited={edited}
                          maxLength={MAX_BULLET_LENGTH}
                          multiline
                          isEditing={editingKey === key}
                          onStartEditing={() => setEditingKey(key)}
                          onStopEditing={() => setEditingKey(null)}
                          onChange={(text) => onEditBullet(index, text)}
                        />
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="review-empty-message">
                  {assignmentStatus === "not_completed"
                    ? "No project bullets were generated because you marked this assignment as not completed. You can still save relevant skills."
                    : "No confirmed project contribution supports a resume bullet yet. You can refine the assignment details and generate another draft."}
                </p>
              )}
            </div>
          )}

          <label className="share-option">
            <input type="checkbox" checked={shareSelectedItems} onChange={(event) => setShareSelectedItems(event.target.checked)} />
            <span>Share selected skills and bullets publicly for community voting</span>
          </label>

          <div className="save-row">
            <span>Nothing is saved until you select it.</span>
            <button className="primary-action" type="button" disabled={!isSignedIn || selectedCount === 0 || Boolean(targetRoleError) || isSaving} onClick={onSave}>
              {isSaving ? "Saving…" : "Save selected"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

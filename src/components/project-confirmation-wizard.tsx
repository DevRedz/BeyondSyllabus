"use client";

import type { Dispatch, SetStateAction } from "react";

export type AssignmentRequirement = {
  id: string;
  description: string;
  evidence: string;
};

export type PreparedAssignment = {
  title: string;
  requirements: AssignmentRequirement[];
  optionalRequirements: string[];
  providedComponents: string[];
  toolsOrTechnologies: string[];
};

export type AssignmentStatus = "" | "completed" | "partially_completed" | "in_progress" | "not_completed";

type Props = {
  assignment: PreparedAssignment;
  currentStep: number;
  onStepChange: (step: number) => void;
  status: AssignmentStatus;
  onStatusChange: (status: AssignmentStatus) => void;
  selectedRequirements: Set<string>;
  setSelectedRequirements: Dispatch<SetStateAction<Set<string>>>;
  selectedOptionalRequirements: Set<number>;
  setSelectedOptionalRequirements: Dispatch<SetStateAction<Set<number>>>;
  selectedTechnologies: Set<string>;
  setSelectedTechnologies: Dispatch<SetStateAction<Set<string>>>;
  personalContribution: string;
  setPersonalContribution: (value: string) => void;
  resultsOrChallenges: string;
  setResultsOrChallenges: (value: string) => void;
  isGenerating: boolean;
  canGenerate: boolean;
  generateHint: string;
};

const steps = ["Status", "Your work", "Tools", "Your context"];

const statuses: Array<{ value: Exclude<AssignmentStatus, "">; title: string; detail: string }> = [
  { value: "completed", title: "Completed", detail: "I finished the assignment." },
  { value: "partially_completed", title: "Partly completed", detail: "I completed some of the work." },
  { value: "in_progress", title: "In progress", detail: "I’m still working on it." },
  { value: "not_completed", title: "Not completed", detail: "I didn’t complete this assignment." },
];

function toggleValue<T>(setValue: Dispatch<SetStateAction<Set<T>>>, value: T) {
  setValue((current) => {
    const next = new Set(current);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    return next;
  });
}

export default function ProjectConfirmationWizard({
  assignment,
  currentStep,
  onStepChange,
  status,
  onStatusChange,
  selectedRequirements,
  setSelectedRequirements,
  selectedOptionalRequirements,
  setSelectedOptionalRequirements,
  selectedTechnologies,
  setSelectedTechnologies,
  personalContribution,
  setPersonalContribution,
  resultsOrChallenges,
  setResultsOrChallenges,
  isGenerating,
  canGenerate,
  generateHint,
}: Props) {
  const selectedTaskCount = selectedRequirements.size + selectedOptionalRequirements.size;
  const notCompleted = status === "not_completed";
  const hasWrittenContext = Boolean(personalContribution.trim() || resultsOrChallenges.trim());
  const progressSteps = notCompleted
    ? [{ label: "Status", step: 0 }, { label: "Review", step: 3 }]
    : steps.map((label, step) => ({ label, step }));
  const progressIndex = progressSteps.findIndex((item) => item.step === currentStep);

  return (
    <section className="project-wizard" aria-labelledby="project-wizard-title">
      <header className="project-wizard-header">
        <div>
          <p className="eyebrow">Project details</p>
          <h2 id="project-wizard-title">{assignment.title}</h2>
        </div>
        <span className="project-wizard-count">Step {progressIndex + 1} of {progressSteps.length}</span>
      </header>

      <ol className="project-wizard-progress" aria-label="Project confirmation progress">
        {progressSteps.map(({ label, step }, index) => (
          <li className={index < progressIndex ? "complete" : index === progressIndex ? "current" : ""} key={label}>
            <button
              type="button"
              aria-current={step === currentStep ? "step" : undefined}
              disabled={step > currentStep}
              onClick={() => onStepChange(step)}
            >
              <span>{index < currentStep ? "✓" : `0${index + 1}`}</span>
              {label}
            </button>
          </li>
        ))}
      </ol>

      <div className="project-wizard-content" aria-live="polite">
        {currentStep === 0 ? (
          <div className="project-wizard-step">
            <div className="project-wizard-prompt">
              <span className="project-wizard-kicker">First</span>
              <h3>How did this assignment go?</h3>
              <p>We’ll use this to choose the right wording for your draft.</p>
            </div>
            <div className="project-status-options" role="radiogroup" aria-label="Assignment completion status">
              {statuses.map((option) => (
                <label className={`project-status-option${status === option.value ? " selected" : ""}`} key={option.value}>
                  <input
                    type="radio"
                    name="assignment-status"
                    value={option.value}
                    checked={status === option.value}
                    onChange={() => onStatusChange(option.value)}
                  />
                  <span><strong>{option.title}</strong><small>{option.detail}</small></span>
                </label>
              ))}
            </div>
          </div>
        ) : null}

        {currentStep === 1 ? (
          <div className="project-wizard-step">
            <div className="project-wizard-prompt">
              <span className="project-wizard-kicker">Your contribution</span>
              <h3>Which parts did you complete?</h3>
              <p>These are assignment requirements, not claims about you. Select only the work you personally did.</p>
            </div>
            {assignment.requirements.length ? (
              <div className="project-task-list">
                {assignment.requirements.map((item) => (
                  <label className={`project-task-option${selectedRequirements.has(item.id) ? " selected" : ""}`} key={item.id}>
                    <input
                      type="checkbox"
                      checked={selectedRequirements.has(item.id)}
                      onChange={() => toggleValue(setSelectedRequirements, item.id)}
                    />
                    <span className="project-task-copy">
                      <strong>{item.description}</strong>
                      <details>
                        <summary>See assignment reference</summary>
                        <p>“{item.evidence}”</p>
                      </details>
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="project-wizard-note">No specific required tasks were extracted. You can describe your contribution in the next step.</p>
            )}
            {assignment.optionalRequirements.length ? (
              <details className="project-extra-tasks">
                <summary>Optional work <span>{assignment.optionalRequirements.length}</span></summary>
                <div className="project-task-list">
                  {assignment.optionalRequirements.map((task, index) => (
                    <label className={`project-task-option${selectedOptionalRequirements.has(index) ? " selected" : ""}`} key={`${index}-${task}`}>
                      <input
                        type="checkbox"
                        checked={selectedOptionalRequirements.has(index)}
                        onChange={() => toggleValue(setSelectedOptionalRequirements, index)}
                      />
                      <span className="project-task-copy"><strong>{task}</strong><small>Optional assignment work</small></span>
                    </label>
                  ))}
                </div>
              </details>
            ) : null}
            {assignment.providedComponents.length ? (
              <details className="project-provided-details">
                <summary>What the assignment provided</summary>
                <p>{assignment.providedComponents.join(" · ")}</p>
                <small>We won’t describe these as your work unless you explain your own changes.</small>
              </details>
            ) : null}
          </div>
        ) : null}

        {currentStep === 2 ? (
          <div className="project-wizard-step">
            <div className="project-wizard-prompt">
              <span className="project-wizard-kicker">Tools and skills</span>
              <h3>What did you use?</h3>
              <p>Choose only technologies or methods you personally used. You can skip this step.</p>
            </div>
            {assignment.toolsOrTechnologies.length ? (
              <div className="project-technology-list">
                {assignment.toolsOrTechnologies.map((technology) => (
                  <label className={`project-technology${selectedTechnologies.has(technology) ? " selected" : ""}`} key={technology}>
                    <input
                      type="checkbox"
                      checked={selectedTechnologies.has(technology)}
                      onChange={() => toggleValue(setSelectedTechnologies, technology)}
                    />
                    {technology}
                  </label>
                ))}
              </div>
            ) : (
              <p className="project-wizard-note">The assignment didn’t name specific tools. You can add what you used in your own words next.</p>
            )}
          </div>
        ) : null}

        {currentStep === 3 ? (
          <div className="project-wizard-step">
            {notCompleted ? (
              <div className="project-wizard-prompt">
                <span className="project-wizard-kicker">You’re all set</span>
                <h3>We’ll keep this draft focused on course skills.</h3>
                <p>No project accomplishment bullets will be generated for an assignment you didn’t complete.</p>
              </div>
            ) : (
              <>
                <div className="project-wizard-prompt">
                  <span className="project-wizard-kicker">Make it yours</span>
                  <h3>Anything important about your role?</h3>
                  <p>Add a detail that the assignment can’t tell us, such as your part in a team or a result you can support. Both are optional.</p>
                </div>
                <div className="project-context-fields">
                  <label className="project-context-field" htmlFor="personal-contribution">
                    <span>Your contribution <small>Optional</small></span>
                    <textarea
                      id="personal-contribution"
                      maxLength={1500}
                      rows={3}
                      value={personalContribution}
                      onChange={(event) => setPersonalContribution(event.target.value)}
                      placeholder="For a team project, what part did you own?"
                    />
                  </label>
                  <label className="project-context-field" htmlFor="results-challenges">
                    <span>Results or challenges <small>Optional</small></span>
                    <textarea
                      id="results-challenges"
                      maxLength={1000}
                      rows={3}
                      value={resultsOrChallenges}
                      onChange={(event) => setResultsOrChallenges(event.target.value)}
                      placeholder="What did you test, improve, or learn from? Add results only if you can support them."
                    />
                  </label>
                </div>
              </>
            )}
            <div className="project-wizard-summary">
              <span className="project-summary-icon">✓</span>
              <div>
                <strong>Ready to draft</strong>
                <p>{notCompleted
                  ? "Your course skills can still be reviewed and saved."
                  : selectedTaskCount || selectedTechnologies.size
                    ? `${selectedTaskCount} task${selectedTaskCount === 1 ? "" : "s"} and ${selectedTechnologies.size} tool${selectedTechnologies.size === 1 ? "" : "s"} confirmed. Your notes stay private unless you share a saved bullet.`
                    : hasWrittenContext
                      ? "Your description will guide the draft. Your notes stay private unless you share a saved bullet."
                      : "Your project details are ready for review."}</p>
              </div>
            </div>
            {generateHint ? <p className="project-wizard-inline-note" role="status">{generateHint}</p> : null}
          </div>
        ) : null}
      </div>

      <footer className="project-wizard-actions">
        {currentStep > 0 ? (
          <button className="secondary-action" type="button" onClick={() => onStepChange(notCompleted ? 0 : currentStep - 1)}>
            Back
          </button>
        ) : <span />}
        {currentStep < 3 ? (
          <button
            className="primary-action"
            type="button"
            disabled={!status}
            onClick={() => onStepChange(currentStep === 0 ? (notCompleted ? 3 : 1) : currentStep + 1)}
          >
            {currentStep === 0 && notCompleted ? "Continue to course skills" : "Continue"}
            <span aria-hidden="true">→</span>
          </button>
        ) : (
          <button className="primary-action" type="submit" disabled={!status || !canGenerate || isGenerating}>
            {isGenerating ? "Generating your draft…" : notCompleted ? "Generate course skills" : "Generate supported draft"}
            <span aria-hidden="true">→</span>
          </button>
        )}
      </footer>
    </section>
  );
}

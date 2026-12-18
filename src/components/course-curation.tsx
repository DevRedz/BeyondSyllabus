"use client";

import {
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  getTargetRoleError,
  MAX_TARGET_ROLE_LENGTH,
  normalizeTargetRole,
} from "../lib/target-role";
import {
  CURRENT_YEAR,
  getOfferingYearError,
  MIN_OFFERING_YEAR,
} from "../lib/offering-year";
import ProjectConfirmationWizard, {
  type AssignmentStatus,
  type PreparedAssignment,
} from "./project-confirmation-wizard";
import ReviewQueue, { type Analysis, type ReviewTab } from "./review-queue";

type Course = {
  id: string;
  course_code: string;
  title: string;
};

type CourseOffering = {
  id: string;
  semester: string;
  year: number;
  professors: string[];
  has_syllabus: boolean;
};

type Props = {
  courses: Course[];
  isSignedIn: boolean;
  initialCourse?: Course | null;
  initialOffering?: {
    id: string | null;
    year: number;
    semester: string;
    section: string;
    professors: string[];
  } | null;
  initialCourseCompleted?: boolean;
};

function skillKey(category: string, name: string) {
  return `${category}\u0000${name}`;
}

function professorGroupKey(professors: string[]) {
  return JSON.stringify(professors.map((name) => name.toLocaleLowerCase()).sort());
}

function parseProfessorNames(value: string) {
  return value
    .split(/\s*(?:,|;|\band\b|\n)\s*/i)
    .map((name) => name.trim())
    .filter(Boolean);
}

export default function CourseCuration({
  courses,
  isSignedIn,
  initialCourse = null,
  initialOffering = null,
  initialCourseCompleted = false,
}: Props) {
  const [courseSearch, setCourseSearch] = useState("");
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(initialCourse);
  const [offerings, setOfferings] = useState<CourseOffering[]>([]);
  const [selectedOfferingYear, setSelectedOfferingYear] = useState(
    initialOffering ? String(initialOffering.year) : "",
  );
  const [selectedOfferingSemester, setSelectedOfferingSemester] = useState(initialOffering?.semester ?? "");
  const [selectedProfessors, setSelectedProfessors] = useState<string[]>(
    initialOffering?.professors ?? [],
  );
  const [selectedSection, setSelectedSection] = useState(initialOffering?.section ?? "");
  const [isOfferingExpanded, setIsOfferingExpanded] = useState(false);
  const [hasSavedHistoryContext, setHasSavedHistoryContext] = useState(Boolean(initialOffering));
  const [selectedOfferingId, setSelectedOfferingId] = useState(initialOffering?.id ?? "");
  const [professorQuery, setProfessorQuery] = useState("");
  const [professorSuggestions, setProfessorSuggestions] = useState<string[]>([]);
  const [isSearchingProfessors, setIsSearchingProfessors] = useState(false);
  const [professorSearchError, setProfessorSearchError] = useState("");
  const [isProfessorInputFocused, setIsProfessorInputFocused] = useState(false);
  const [isLoadingOfferings, setIsLoadingOfferings] = useState(false);
  const [offeringError, setOfferingError] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [syllabusFile, setSyllabusFile] = useState<File | null>(null);
  const [assignmentFile, setAssignmentFile] = useState<File | null>(null);
  const [preparedAssignment, setPreparedAssignment] = useState<PreparedAssignment | null>(null);
  const [assignmentStep, setAssignmentStep] = useState(0);
  const [assignmentStatus, setAssignmentStatus] = useState<AssignmentStatus>("");
  const [selectedRequirements, setSelectedRequirements] = useState<Set<string>>(new Set());
  const [selectedOptionalRequirements, setSelectedOptionalRequirements] = useState<Set<number>>(new Set());
  const [selectedTechnologies, setSelectedTechnologies] = useState<Set<string>>(new Set());
  const [personalContribution, setPersonalContribution] = useState("");
  const [resultsOrChallenges, setResultsOrChallenges] = useState("");
  const [isPreparingAssignment, setIsPreparingAssignment] = useState(false);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [model, setModel] = useState("");
  const [activeTab, setActiveTab] = useState<ReviewTab>("skills");
  const [selectedSkills, setSelectedSkills] = useState<Set<string>>(new Set());
  const [selectedBullets, setSelectedBullets] = useState<Set<number>>(new Set());
  const [skillEdits, setSkillEdits] = useState<Record<string, string>>({});
  const [bulletEdits, setBulletEdits] = useState<Record<number, string>>({});
  const [shareSelectedItems, setShareSelectedItems] = useState(false);
  const [hasCompletedCourse, setHasCompletedCourse] = useState(initialCourseCompleted);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const matchingCourses = useMemo(() => {
    const query = courseSearch.trim().toLowerCase();
    if (query.length < 2 || selectedCourse) return [];
    return courses
      .filter(
        (course) =>
          course.course_code.toLowerCase().includes(query) ||
          course.title.toLowerCase().includes(query),
      )
      .slice(0, 8);
  }, [courseSearch, courses, selectedCourse]);

  const skillCount = analysis?.skillsets.reduce(
    (total, category) => total + category.skills.length,
    0,
  ) ?? 0;
  const selectedCount = selectedSkills.size + selectedBullets.size;
  const targetRoleError = targetRole.trim() ? getTargetRoleError(targetRole) : "";
  const offeringYearError = getOfferingYearError(selectedOfferingYear);
  const availableSemesters = Array.from(
    new Set([...offerings.map((offering) => offering.semester), "Spring", "Summer", "Fall", "Winter"]),
  ).sort();
  const activeProfessorQuery = professorQuery.trim();
  const selectedProfessorGroup = professorGroupKey([
    ...selectedProfessors,
    ...parseProfessorNames(professorQuery),
  ]);
  const hasAnyOfferingSelection = Boolean(
    selectedOfferingYear || selectedOfferingSemester || selectedProfessors.length || professorQuery.trim(),
  );
  const selectedOfferingMatches = offerings.filter(
    (offering) =>
      String(offering.year) === selectedOfferingYear &&
      offering.semester === selectedOfferingSemester &&
      professorGroupKey(offering.professors) === selectedProfessorGroup,
  );
  const preferredOffering = offerings.find((offering) => offering.id === selectedOfferingId);
  const preferredOfferingMatches = Boolean(
    preferredOffering &&
      String(preferredOffering.year) === selectedOfferingYear &&
      preferredOffering.semester === selectedOfferingSemester &&
      professorGroupKey(preferredOffering.professors) === selectedProfessorGroup,
  );
  const hasCompleteOfferingSelection = Boolean(
    selectedOfferingYear &&
      selectedOfferingSemester &&
      (selectedProfessors.length ||
        professorQuery.trim() ||
        preferredOfferingMatches ||
        hasSavedHistoryContext),
  );
  const hasPartialOfferingSelection =
    hasAnyOfferingSelection && !hasCompleteOfferingSelection;
  const selectedOffering =
    (preferredOfferingMatches ? preferredOffering : undefined) ??
    selectedOfferingMatches.find((offering) => offering.has_syllabus) ??
    selectedOfferingMatches[0];
  const matchingSyllabusExists = selectedOfferingMatches.some(
    (offering) => offering.has_syllabus,
  );
  const missingProjectContribution = Boolean(
    preparedAssignment && assignmentStatus !== "not_completed" &&
    selectedRequirements.size === 0 && selectedOptionalRequirements.size === 0 &&
    !personalContribution.trim(),
  );
  const wizardGenerateHint = !isSignedIn
    ? ""
    : targetRoleError
      ? targetRoleError
      : offeringYearError
        ? offeringYearError
        : hasPartialOfferingSelection
          ? "Complete or clear the course section details above."
          : missingProjectContribution
            ? "Select a task or describe your contribution to create project bullets."
            : "";
  const canGenerateProjectDraft = Boolean(
    isSignedIn && !targetRoleError && !offeringYearError && !hasPartialOfferingSelection &&
    !missingProjectContribution,
  );

  useEffect(() => {
    if (!selectedCourse) {
      setOfferings([]);
      setOfferingError("");
      setIsLoadingOfferings(false);
      return;
    }

    const controller = new AbortController();
    setOfferings([]);
    setOfferingError("");
    setIsLoadingOfferings(true);

    async function loadOfferings() {
      try {
        const response = await fetch(
          `/api/course-offerings?courseId=${encodeURIComponent(selectedCourse.id)}`,
          { signal: controller.signal },
        );
        const result = (await response.json()) as {
          offerings?: CourseOffering[];
          error?: string;
        };
        if (!response.ok) {
          throw new Error(result.error ?? "Unable to load course offerings.");
        }
        setOfferings(result.offerings ?? []);
      } catch (error) {
        if (controller.signal.aborted) return;
        setOfferingError(
          error instanceof Error ? error.message : "Unable to load course offerings.",
        );
      } finally {
        if (!controller.signal.aborted) setIsLoadingOfferings(false);
      }
    }

    void loadOfferings();
    return () => controller.abort();
  }, [selectedCourse]);

  useEffect(() => {
    if (activeProfessorQuery.length < 2) {
      setProfessorSuggestions([]);
      setIsSearchingProfessors(false);
      setProfessorSearchError("");
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      setIsSearchingProfessors(true);
      setProfessorSearchError("");
      try {
        const response = await fetch(
          `/api/professors?q=${encodeURIComponent(activeProfessorQuery)}`,
          { signal: controller.signal },
        );
        const result = (await response.json()) as {
          professors?: string[];
          error?: string;
        };
        if (!response.ok) {
          throw new Error(result.error ?? "Unable to search professors.");
        }
        setProfessorSuggestions(result.professors ?? []);
      } catch (error) {
        if (controller.signal.aborted) return;
        setProfessorSuggestions([]);
        setProfessorSearchError(
          error instanceof Error ? error.message : "Unable to search professors.",
        );
      } finally {
        if (!controller.signal.aborted) setIsSearchingProfessors(false);
      }
    }, 180);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [activeProfessorQuery]);

  function resetAnalysis() {
    setAnalysis(null);
    setSelectedSkills(new Set());
    setSelectedBullets(new Set());
    setSkillEdits({});
    setBulletEdits({});
    setSuccessMessage("");
  }

  function resetAssignment() {
    setPreparedAssignment(null);
    setAssignmentStep(0);
    setAssignmentStatus("");
    setSelectedRequirements(new Set());
    setSelectedOptionalRequirements(new Set());
    setSelectedTechnologies(new Set());
    setPersonalContribution("");
    setResultsOrChallenges("");
  }

  function chooseCourse(course: Course) {
    setSelectedCourse(course);
    setHasCompletedCourse(false);
    setSelectedOfferingYear("");
    setSelectedOfferingSemester("");
    setSelectedProfessors([]);
    setSelectedSection("");
    setHasSavedHistoryContext(false);
    setSelectedOfferingId("");
    setIsOfferingExpanded(false);
    setProfessorQuery("");
    setCourseSearch("");
    setAssignmentFile(null);
    resetAssignment();
    resetAnalysis();
  }

  function clearSelectedCourse() {
    setSelectedCourse(null);
    setHasCompletedCourse(false);
    setSelectedOfferingYear("");
    setSelectedOfferingSemester("");
    setSelectedProfessors([]);
    setSelectedSection("");
    setHasSavedHistoryContext(false);
    setSelectedOfferingId("");
    setIsOfferingExpanded(false);
    setProfessorQuery("");
    setAssignmentFile(null);
    resetAssignment();
    resetAnalysis();
  }

  function addProfessorNames(names: string[]) {
    const cleanedNames = names.map((name) => name.trim()).filter(Boolean);
    if (cleanedNames.length) {
      setSelectedSection("");
      setHasSavedHistoryContext(false);
      setSelectedOfferingId("");
    }
    setSelectedProfessors((current) => {
      const existingNames = new Set(current.map((name) => name.toLocaleLowerCase()));
      const newNames = cleanedNames.filter((name) => {
        const normalizedName = name.toLocaleLowerCase();
        if (existingNames.has(normalizedName)) return false;
        existingNames.add(normalizedName);
        return true;
      });
      return [...current, ...newNames];
    });
  }

  function chooseProfessorSuggestion(professor: string) {
    addProfessorNames([professor]);
    setProfessorQuery("");
    setProfessorSuggestions([]);
  }

  function handleProfessorQueryChange(value: string) {
    setSelectedSection("");
    setHasSavedHistoryContext(false);
    setSelectedOfferingId("");
    const segments = value.split(/[,;\n]/);
    if (segments.length > 1) {
      addProfessorNames(segments.slice(0, -1));
      setProfessorQuery(segments.at(-1) ?? "");
      return;
    }
    setProfessorQuery(value);
  }

  function handleProfessorKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" && event.key !== "," && event.key !== ";") return;
    event.preventDefault();
    addProfessorNames(parseProfessorNames(professorQuery));
    setProfessorQuery("");
    setProfessorSuggestions([]);
  }

  function removeProfessor(nameToRemove: string) {
    setSelectedSection("");
    setHasSavedHistoryContext(false);
    setSelectedOfferingId("");
    setSelectedProfessors((current) =>
      current.filter((name) => name.toLocaleLowerCase() !== nameToRemove.toLocaleLowerCase()),
    );
  }

  function handleSyllabusChange(event: ChangeEvent<HTMLInputElement>) {
    const nextFile = event.target.files?.[0] ?? null;
    setSyllabusFile(nextFile);
    resetAnalysis();
    setErrorMessage("");
  }

  function handleAssignmentChange(event: ChangeEvent<HTMLInputElement>) {
    setAssignmentFile(event.target.files?.[0] ?? null);
    resetAssignment();
    resetAnalysis();
    setErrorMessage("");
  }

  async function prepareAssignment() {
    if (!selectedCourse || !assignmentFile) {
      setErrorMessage("Choose a course and an assignment file first.");
      return;
    }
    setIsPreparingAssignment(true);
    setErrorMessage("");
    try {
      const formData = new FormData();
      formData.set("courseId", selectedCourse.id);
      formData.set("assignment", assignmentFile);
      const response = await fetch("/api/ai/assignment/prepare", { method: "POST", body: formData });
      const result = await response.json() as { assignment?: PreparedAssignment; error?: string };
      if (!response.ok || !result.assignment) {
        throw new Error(result.error ?? "Could not read this assignment.");
      }
      setPreparedAssignment(result.assignment);
      setAssignmentStep(0);
      setAssignmentStatus("");
      setSelectedRequirements(new Set());
      setSelectedOptionalRequirements(new Set());
      setSelectedTechnologies(new Set());
      setPersonalContribution("");
      setResultsOrChallenges("");
      setSuccessMessage("Assignment tasks extracted. Confirm only what you personally completed.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not read this assignment.");
    } finally {
      setIsPreparingAssignment(false);
    }
  }

  function handleAssignmentStatusChange(status: AssignmentStatus) {
    setAssignmentStatus(status);
    if (status === "not_completed") {
      setSelectedRequirements(new Set());
      setSelectedOptionalRequirements(new Set());
      setSelectedTechnologies(new Set());
      setPersonalContribution("");
      setResultsOrChallenges("");
    }
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    if (!isSignedIn) {
      setErrorMessage("Sign in before generating a draft.");
      return;
    }
    if (!selectedCourse) {
      setErrorMessage("Choose a course first.");
      return;
    }
    if (targetRoleError) {
      setErrorMessage(targetRoleError);
      return;
    }
    if (offeringYearError) {
      setErrorMessage(offeringYearError);
      return;
    }
    if (hasPartialOfferingSelection) {
      setErrorMessage("Choose a year, semester, and professor, or clear all three.");
      return;
    }
    if (assignmentFile && !preparedAssignment) {
      await prepareAssignment();
      return;
    }
    if (preparedAssignment && !assignmentStatus) {
      setErrorMessage("Choose the assignment completion status first.");
      return;
    }
    if (
      preparedAssignment && assignmentStatus !== "not_completed" &&
      selectedRequirements.size === 0 && selectedOptionalRequirements.size === 0 &&
      !personalContribution.trim()
    ) {
      setErrorMessage("Confirm at least one task or describe your personal contribution before generating project bullets.");
      return;
    }
    setIsGenerating(true);
    try {
      const formData = new FormData();
      formData.set("courseId", selectedCourse.id);
      formData.set("hasCompletedCourse", String(hasCompletedCourse));
      if (selectedOfferingYear) formData.set("offeringYear", selectedOfferingYear);
      if (selectedOffering) formData.set("offeringId", selectedOffering.id);
      if (syllabusFile) formData.set("syllabus", syllabusFile);
      if (preparedAssignment) {
        const confirmedRequirements = [
          ...preparedAssignment.requirements.filter((item) => selectedRequirements.has(item.id)),
          ...preparedAssignment.optionalRequirements
            .map((description, index) => ({ description, index }))
            .filter(({ index }) => selectedOptionalRequirements.has(index))
            .map(({ description, index }) => ({
              id: `optional-${index + 1}`,
              description,
              evidence: "Optional task selected by the student.",
            })),
        ];
        formData.set("assignmentTitle", preparedAssignment.title);
        formData.set("assignmentStatus", assignmentStatus);
        formData.set("confirmedRequirements", JSON.stringify(confirmedRequirements));
        formData.set("selectedTechnologies", JSON.stringify(Array.from(selectedTechnologies)));
        formData.set("providedComponents", JSON.stringify(preparedAssignment.providedComponents));
        formData.set("personalContribution", personalContribution.trim());
        formData.set("resultsOrChallenges", resultsOrChallenges.trim());
      }
      const normalizedTargetRole = normalizeTargetRole(targetRole);
      if (normalizedTargetRole) formData.set("targetRole", normalizedTargetRole);
      const response = await fetch("/api/ai/extract", {
        method: "POST",
        body: formData,
      });
      let result: {
        analysis?: Analysis;
        model?: string;
        error?: string;
      };
      try {
        result = (await response.json()) as typeof result;
      } catch {
        throw new Error("The server could not process the draft request. Please try again.");
      }
      if (!response.ok || !result.analysis) {
        throw new Error(result.error ?? "Unable to analyze this PDF.");
      }
      setAnalysis(result.analysis);
      setModel(result.model ?? "");
      setSelectedSkills(new Set());
      setSelectedBullets(new Set());
      setSkillEdits({});
      setBulletEdits({});
      setActiveTab("skills");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Unable to analyze this PDF.",
      );
    } finally {
      setIsGenerating(false);
    }
  }

  function toggleSkill(category: string, name: string) {
    const key = skillKey(category, name);
    setSelectedSkills((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleBullet(index: number) {
    setSelectedBullets((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function editSkill(category: string, name: string, text: string | null) {
    const key = skillKey(category, name);
    setSkillEdits((current) => {
      const next = { ...current };
      if (text === null) delete next[key];
      else next[key] = text;
      return next;
    });
    if (text !== null) setSelectedSkills((current) => new Set(current).add(key));
  }

  function editBullet(index: number, text: string | null) {
    setBulletEdits((current) => {
      const next = { ...current };
      if (text === null) delete next[index];
      else next[index] = text;
      return next;
    });
    if (text !== null) setSelectedBullets((current) => new Set(current).add(index));
  }

  async function saveSelection() {
    if (!analysis || !selectedCourse || selectedCount === 0) return;
    if (targetRoleError) {
      setErrorMessage(targetRoleError);
      return;
    }
    setErrorMessage("");
    setSuccessMessage("");
    setIsSaving(true);
    try {
      const skills = analysis.skillsets.flatMap((category) =>
        category.skills
          .filter((skill) =>
            selectedSkills.has(skillKey(category.category, skill.name)),
          )
          .map((skill) => {
            const edited = skillEdits[skillKey(category.category, skill.name)];
            return {
              category: category.category,
              name: edited ?? skill.name,
              evidence: skill.evidence,
              ...(edited ? { originalName: skill.name } : {}),
            };
          }),
      );
      const selectedBulletIndexes = Array.from(selectedBullets).sort((left, right) => left - right);
      const bullets = selectedBulletIndexes.map(
        (index) => bulletEdits[index] ?? analysis.resume_bullets[index],
      );
      const bulletOriginals = selectedBulletIndexes.map((index) =>
        bulletEdits[index] ? analysis.resume_bullets[index] : null,
      );
      const bulletEvidence = preparedAssignment
        ? JSON.stringify({
            status: assignmentStatus,
            confirmedRequirements: [
              ...preparedAssignment.requirements.filter((item) => selectedRequirements.has(item.id)),
              ...preparedAssignment.optionalRequirements
                .map((description, index) => ({ description, index }))
                .filter(({ index }) => selectedOptionalRequirements.has(index))
                .map(({ description }) => ({ description, evidence: "Optional task selected by the student." })),
            ],
            technologiesUsed: Array.from(selectedTechnologies),
            personalContribution: personalContribution.trim(),
            resultsOrChallenges: resultsOrChallenges.trim(),
          })
        : "";
      const response = await fetch("/api/ai/curate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId: selectedCourse.id,
          offeringId: selectedOffering?.id ?? null,
          targetRole: normalizeTargetRole(targetRole),
          model,
          skills,
          bullets,
          bulletOriginals,
          projectTitle: preparedAssignment?.title ?? "",
          bulletEvidence,
          shareSelectedItems,
        }),
      });
      const result = (await response.json()) as {
        insertedSkills?: number;
        insertedBullets?: number;
        error?: string;
      };
      if (!response.ok) throw new Error(result.error ?? "Unable to save selections.");
      setSuccessMessage(
        `Saved ${result.insertedSkills ?? 0} new skills and ${result.insertedBullets ?? 0} new resume bullets.`,
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Unable to save selections.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="curation-layout">
      <section className="curation-controls" aria-labelledby="curation-title">
        <div className="curation-intro">
          <p className="eyebrow">Coursework to resume</p>
          <h1 id="curation-title">Turn class work into your story.</h1>
          <p className="curation-description">
            Start with a course. We’ll suggest skills and help shape project details into a draft you can stand behind.
          </p>
        </div>

        <form className="analysis-form" onSubmit={generate}>
          <div className="form-field course-field">
            <label htmlFor="course-search">Course</label>
            {selectedCourse ? (
              <div className="selected-course">
                <span>
                  <strong>{selectedCourse.course_code}</strong>
                  {selectedCourse.title}
                </span>
                <button
                  className="text-button"
                  type="button"
                  onClick={clearSelectedCourse}
                >
                  Change
                </button>
              </div>
            ) : (
              <>
                <input
                  id="course-search"
                  autoComplete="off"
                  value={courseSearch}
                  onChange={(event) => setCourseSearch(event.target.value)}
                  placeholder="Search by course code or title"
                />
                {matchingCourses.length > 0 ? (
                  <ul className="course-suggestions" role="listbox" aria-label="Matching courses">
                    {matchingCourses.map((course) => (
                      <li key={course.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected="false"
                          onClick={() => chooseCourse(course)}
                        >
                          <strong>{course.course_code}</strong>
                          <span>{course.title}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : courseSearch.trim().length >= 2 ? (
                  <p className="field-hint">No matching course found.</p>
                ) : null}
              </>
            )}
          </div>

          {selectedCourse ? (
            <label className="course-completion-check">
              <input
                type="checkbox"
                checked={hasCompletedCourse}
                onChange={(event) => setHasCompletedCourse(event.target.checked)}
              />
              <span>I have completed this course and can vote on its community items.</span>
            </label>
          ) : null}

          {selectedCourse ? (
            <details
              className="context-disclosure"
              open={isOfferingExpanded}
              onToggle={(event) => setIsOfferingExpanded(event.currentTarget.open)}
            >
            <summary>
              <span>Course section</span>
              <small>{selectedOfferingYear && selectedOfferingSemester
                ? `${selectedOfferingSemester} ${selectedOfferingYear}${selectedSection ? ` · Section ${selectedSection}` : ""}${selectedProfessors.length ? ` · ${selectedProfessors.join(", ")}` : ""}`
                : "Optional · add term, section, or professor"}</small>
            </summary>
            <fieldset className="offering-selection">
              <legend>Course offering (optional)</legend>
              {hasSavedHistoryContext ? (
                <p className="field-hint selected-section-context">
                  Using saved Profile history{selectedSection ? ` · Section ${selectedSection}` : ""}.
                  {selectedProfessors.length ? "" : " No matched professor was saved; you can continue without one."}
                </p>
              ) : null}
              <div className="offering-fields">
                <div className="form-field">
                  <label htmlFor="offering-year">Year</label>
                  <input
                    id="offering-year"
                    type="number"
                    min={MIN_OFFERING_YEAR}
                    max={CURRENT_YEAR}
                    step="1"
                    value={selectedOfferingYear}
                    onChange={(event) => {
                      setSelectedOfferingYear(event.target.value);
                      setSelectedOfferingSemester("");
                      setSelectedProfessors([]);
                      setProfessorQuery("");
                      setSelectedSection("");
                      setHasSavedHistoryContext(false);
                      setSelectedOfferingId("");
                    }}
                    placeholder="Enter any year"
                    aria-label="Offering year"
                    aria-invalid={Boolean(offeringYearError)}
                    aria-describedby="offering-year-hint"
                  />
                  <span id="offering-year-hint" className="field-hint">
                    {offeringYearError || `Enter a year from ${MIN_OFFERING_YEAR} to ${CURRENT_YEAR}.`}
                  </span>
                </div>
                <div className="form-field">
                  <label htmlFor="offering-semester">Semester</label>
                  <select
                    id="offering-semester"
                    value={selectedOfferingSemester}
                    onChange={(event) => {
                      setSelectedOfferingSemester(event.target.value);
                      setSelectedProfessors([]);
                      setProfessorQuery("");
                      setSelectedSection("");
                      setHasSavedHistoryContext(false);
                      setSelectedOfferingId("");
                    }}
                    disabled={!selectedOfferingYear.trim()}
                  >
                    <option value="">Select semester</option>
                    {availableSemesters.map((semester) => (
                      <option key={semester} value={semester}>{semester}</option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="offering-professors">Professor(s)</label>
                  <div
                    className="professor-autocomplete"
                    onBlur={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                        setIsProfessorInputFocused(false);
                      }
                    }}
                    onFocus={() => setIsProfessorInputFocused(true)}
                  >
                    <div className="professor-token-list">
                      {selectedProfessors.map((professor) => (
                        <span className="professor-token" key={professor}>
                          <span>{professor}</span>
                          <button
                            type="button"
                            aria-label={`Remove ${professor}`}
                            title={`Remove ${professor}`}
                            onClick={() => removeProfessor(professor)}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                      <input
                        id="offering-professors"
                        type="text"
                        role="combobox"
                        aria-autocomplete="list"
                        aria-controls="professor-suggestions"
                        aria-expanded={isProfessorInputFocused && activeProfessorQuery.length >= 2}
                        value={professorQuery}
                        onChange={(event) => handleProfessorQueryChange(event.target.value)}
                        onKeyDown={handleProfessorKeyDown}
                        disabled={!selectedOfferingSemester}
                        placeholder={selectedProfessors.length ? "Add professor" : "Search or enter professor(s)"}
                        autoComplete="off"
                      />
                    </div>
                    {isProfessorInputFocused && activeProfessorQuery.length >= 2 ? (
                      <ul
                        id="professor-suggestions"
                        className="professor-suggestions"
                        role="listbox"
                        aria-label="Matching professors"
                      >
                        {isSearchingProfessors ? (
                          <li className="professor-suggestion-message" role="status">
                            Searching professors...
                          </li>
                        ) : professorSearchError ? (
                          <li className="professor-suggestion-message" role="status">
                            Suggestions unavailable. You can still enter a name manually.
                          </li>
                        ) : professorSuggestions.length ? (
                          professorSuggestions.map((professor) => (
                            <li key={professor}>
                              <button
                                type="button"
                                role="option"
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => chooseProfessorSuggestion(professor)}
                              >
                                {professor}
                              </button>
                            </li>
                          ))
                        ) : (
                          <li className="professor-suggestion-message" role="status">
                            No matches. Keep typing to enter the name manually.
                          </li>
                        )}
                      </ul>
                    ) : null}
                  </div>
                  <p className="field-hint">Search names from the professor list, or enter multiple names separated by commas.</p>
                </div>
              </div>
              {offeringError ? (
                <p className="field-hint error-text" role="alert">{offeringError}</p>
              ) : offeringYearError ? (
                <p className="field-hint error-text" role="alert">{offeringYearError}</p>
              ) : hasPartialOfferingSelection ? (
                <p className="field-hint" role="status">
                  Choose all three fields, or leave all three blank.
                </p>
              ) : hasCompleteOfferingSelection && selectedOfferingMatches.length > 0 ? (
                <p
                  className={`field-hint syllabus-status ${matchingSyllabusExists ? "available" : "unavailable"}`}
                  role={matchingSyllabusExists || syllabusFile ? "status" : "alert"}
                >
                  {matchingSyllabusExists
                    ? selectedOfferingMatches.length > 1
                      ? "Syllabus on file for one or more matching offerings."
                      : "Syllabus on file for this offering."
                    : syllabusFile
                      ? "No syllabus is on file for this offering. Your uploaded PDF will be used for this draft."
                      : "A syllabus can add section-specific context. For project bullets, upload assignment instructions and confirm what you personally completed."}
                </p>
              ) : hasCompleteOfferingSelection && selectedOfferingMatches.length === 0 ? (
                <p
                  className="field-hint syllabus-status unavailable"
                  role={syllabusFile ? "status" : "alert"}
                >
                  {syllabusFile
                    ? "This offering is not in the program database. Your uploaded syllabus will be used for this draft."
                    : "A syllabus can add section-specific context. For project bullets, upload assignment instructions and confirm what you personally completed."}
                </p>
              ) : hasCompleteOfferingSelection ? (
                <p className="field-hint error-text" role="alert">
                  No matching course offering found.
                </p>
              ) : isLoadingOfferings ? (
                <p className="field-hint" role="status">Loading course offerings...</p>
              ) : offerings.length === 0 ? (
                <p className="field-hint">No offerings are listed for this course.</p>
              ) : (
                <p className="field-hint">
                  Select all three to check whether its syllabus is on file, or leave them blank to use the course description.
                </p>
              )}
            </fieldset>
            </details>
          ) : null}

          <div className="form-field assignment-upload-field">
            <label htmlFor="assignment-file">Assignment, lab, or project (optional)</label>
            <input
              id="assignment-file"
              type="file"
              accept="application/pdf,.pdf,text/plain,.txt,text/markdown,.md,.markdown"
              onChange={handleAssignmentChange}
            />
            <p className="field-hint">
              Add instructions so we can identify project tasks. PDF, text, or Markdown · up to 4 MB. Files are sent to AI for task extraction, not stored by Beyond Syllabus, or shared with the community.
            </p>
          </div>

          {preparedAssignment ? (
            <ProjectConfirmationWizard
              assignment={preparedAssignment}
              currentStep={assignmentStep}
              onStepChange={setAssignmentStep}
              status={assignmentStatus}
              onStatusChange={handleAssignmentStatusChange}
              selectedRequirements={selectedRequirements}
              setSelectedRequirements={setSelectedRequirements}
              selectedOptionalRequirements={selectedOptionalRequirements}
              setSelectedOptionalRequirements={setSelectedOptionalRequirements}
              selectedTechnologies={selectedTechnologies}
              setSelectedTechnologies={setSelectedTechnologies}
              personalContribution={personalContribution}
              setPersonalContribution={setPersonalContribution}
              resultsOrChallenges={resultsOrChallenges}
              setResultsOrChallenges={setResultsOrChallenges}
              isGenerating={isGenerating}
              canGenerate={canGenerateProjectDraft}
              generateHint={wizardGenerateHint}
            />
          ) : null}

          <details className="context-disclosure extra-context-details">
            <summary>
              <span>More context</span>
              <small>Target role or syllabus</small>
            </summary>
            <div className="extra-context-fields">
              <div className="form-field">
                <label htmlFor="target-role">Target role <span className="optional-label">Optional</span></label>
                <input
                  id="target-role"
                  maxLength={MAX_TARGET_ROLE_LENGTH}
                  value={targetRole}
                  onChange={(event) => setTargetRole(event.target.value)}
                  placeholder="e.g. Product designer"
                  aria-invalid={Boolean(targetRoleError)}
                  aria-describedby="target-role-hint"
                />
                <p id="target-role-hint" className={`field-hint${targetRoleError ? " error-text" : ""}`} role={targetRoleError ? "alert" : undefined}>
                  {targetRoleError || "Tailor skill suggestions to a role you’re pursuing."}
                </p>
              </div>
              <div className="form-field">
                <label htmlFor="syllabus-pdf">Syllabus PDF <span className="optional-label">Optional</span></label>
                <input id="syllabus-pdf" type="file" accept="application/pdf,.pdf" onChange={handleSyllabusChange} />
                <p className="field-hint">PDF only, up to 4 MB. Without one, we use the course description.</p>
              </div>
            </div>
          </details>

          {!isSignedIn ? <p className="field-hint auth-required">Sign in with Google to create and save your draft.</p> : null}
          {!preparedAssignment ? (
            <div className="curation-submit-area">
              {(targetRoleError || offeringYearError || hasPartialOfferingSelection) ? (
                <p className="field-hint error-text" role="alert">
                  {targetRoleError || offeringYearError || "Complete or clear the course section details above."}
                </p>
              ) : null}
              <button
                className="primary-action"
                type="submit"
                disabled={!isSignedIn || !selectedCourse || hasPartialOfferingSelection || Boolean(targetRoleError) || Boolean(offeringYearError) || isGenerating || isPreparingAssignment}
              >
                {isPreparingAssignment ? "Reading your assignment…" : isGenerating ? "Creating your draft…" : assignmentFile ? "Read assignment & continue" : "Generate skill suggestions"}
                <span aria-hidden="true">→</span>
              </button>
            </div>
          ) : null}
        </form>
      </section>

      <ReviewQueue
        analysis={analysis}
        selectedCourseTitle={selectedCourse?.title ?? "Your course"}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        selectedCount={selectedCount}
        skillCount={skillCount}
        selectedSkills={selectedSkills}
        selectedBullets={selectedBullets}
        skillKey={skillKey}
        toggleSkill={toggleSkill}
        toggleBullet={toggleBullet}
        shareSelectedItems={shareSelectedItems}
        setShareSelectedItems={setShareSelectedItems}
        isSignedIn={isSignedIn}
        isSaving={isSaving}
        targetRoleError={targetRoleError}
        onSave={saveSelection}
        errorMessage={errorMessage}
        successMessage={successMessage}
        assignmentStatus={assignmentStatus}
        skillEdits={skillEdits}
        bulletEdits={bulletEdits}
        onEditSkill={editSkill}
        onEditBullet={editBullet}
      />
    </div>
  );
}

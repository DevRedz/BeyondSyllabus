# Consumer-Facing App: Video & Vercel URL, Iteration 1

App: **Beyond Syllabus**. It turns Columbia coursework into honest, evidence-backed resume skills and project bullets. Students rate them as a community and arrange them into a resume.

Demo course: **COMS W4111 Introduction to Databases**, Spring 2023, Prof. Donald Ferguson, programming track. The source files are in the 4111 Google Drive folder.

---

## 1. Submission text (ready to paste)

**Unlisted YouTube URL:** `<paste after upload>`

**Commit-specific Vercel URL** (commit `8392ab0`, "Design Improvement"):
https://humor-project-w1-100no6ky5-devredzoo-8536s-projects.vercel.app

**Persona and goal:**
Maya is a Columbia senior applying for new-grad backend and data engineering roles. She took Intro to Databases (COMS W4111), but her resume only lists the course name. She wants to turn that coursework, especially her MongoDB homework, into specific, truthful resume bullets without an AI tool inventing work she never did.

**Questions for my PM and group:**
1. In the first 30 seconds, is it clear who Maya is and why a generic AI resume tool doesn't solve her problem?
2. Does the before/after comparison (around 1:40–2:20) show why confirming her own contribution gives better bullets? Or does the confirmation step look like extra friction?
3. In the voting section, is it clear why only students who completed a course can vote? Is that part paced too fast or too slow?

---

## 2. Demo files (from the 4111 Drive folder)

| Use in app | Drive file | Notes |
|---|---|---|
| Syllabus PDF | `4111_syllabus.pdf` (2.2 MB) | Under the 4 MB limit. It's actually the Lecture 1 slides: course description, four modules, programming and non-programming tracks, grading. That's enough for skill suggestions. |
| Assignment | `S23-W4111-HW3-P1.pdf` (1.4 MB) | HW3 Part 1: DBMS implementation concepts and MongoDB. **Read the warning below before using it.** |

> ⚠️ **The HW3 PDF is your completed notebook, not a blank handout.** Page 1 shows your **name, your UNI, and a MongoDB Atlas password in plain text** (In [18]).
> - **Don't show it on screen** in the video. Uploading it also stores it in the app and sends its text to the AI.
> - Use a **redacted copy**: black out the name, UNI, and password cells and export as PDF. Or print only the pages from "Written Questions" onward.
> - If that Atlas cluster still exists, **change that password**. It has been in this PDF since 2023.

**What the wizard should pull out of HW3 P1** (so you know what to check on camera). HW3 P1 was individual work; the handout bans collaboration.
- Set up a MongoDB Atlas free-tier cluster and connect from Python with `pymongo`
- Written questions: disk performance, RAID, file and record organization, table partitioning, SQL vs. NoSQL impedance mismatch, graph/document/key-value stores, row vs. column formats
- Implement `load_documents()` and load `characters.json` (389 docs) and `episodes.json` (73 docs)
- Query the royal characters
- Q1: aggregation that projects character fields into a pandas DataFrame
- Q2: aggregation (`$unwind` → `$group` → `$dateDiff`) for scene count and running minutes per episode

---

## 3. Before you record (checklist)

- [ ] Record against the **same URL as above**, not localhost or the production alias, so the video matches the deployment.
- [ ] **Google sign-in on that URL:** in Supabase → Authentication → URL Configuration, allow `https://humor-project-w1-*-devredzoo-8536s-projects.vercel.app/**` (or this exact URL + `/auth/callback`). Test it once in an incognito window.
- [ ] **Course offering:** the app only has *Spring 2026 · Donald Ferguson* for W4111, and it has no syllabus. In the video, open "Optional · add term, section, or professor" and enter **Spring / 2023 / Donald Ferguson**. The app will say *"This offering is not in the program database. Your uploaded syllabus will be used for this draft."* That's honest, and it shows a feature. Don't attach S23 slides to the Spring 2026 offering: that would store the wrong syllabus for every future student.
- [ ] **Seed community items for voting.** There are **no W4111 community items yet**; the only one is a W4701 skill. Before recording, use a **second Google account** to run W4111 once, mark it completed, and share 3–4 skills and bullets. Include at least one deliberately vague bullet, so Maya has something to upvote and something to downvote.
- [ ] Use a **clean browser window**: 1280–1440 px wide, zoom 110–125%, bookmarks bar hidden, notifications off.
- [ ] Get a **real "before" bullet**: generate once *with only the syllabus*, no assignment, and screenshot the project bullet. Use that, not the example below, if it differs.
- [ ] Target length is about 4:00. The narration below is about 600 words.

---

## 4. Video script (about 4 minutes)

### 0:00–0:30 · Beginning: who Maya is and her problem
**Screen:** Resume page with an empty resume preview.

> "This is Maya, a Columbia senior applying for new-grad backend and data engineering jobs. She took Intro to Databases, COMS 4111. In it she set up a cloud MongoDB cluster and wrote real aggregation pipelines. But her resume just says 'Relevant coursework: Databases.' When she asked a general AI chatbot for help, it wrote 'Architected a scalable cloud database platform serving thousands of users.' She never did that, and she couldn't defend it in an interview. Maya wants bullets that are specific *and* true. That's what Beyond Syllabus is for."

### 0:30–1:15 · Middle, part 1: creating AI-generated content
**Screen:** Click **Syllabus review** → search "4111" → select *COMS W4111 Introduction to Databases* → open **Optional · add term, section, or professor** → Spring / 2023 / type "Ferguson" and pick *Donald Ferguson* → the "not in the program database" note appears → upload `4111_syllabus.pdf` → target role "Backend / data engineer (new grad)".

> "Maya opens Syllabus review and finds Intro to Databases. She took it in Spring 2023 with Professor Ferguson. That older section isn't in the catalog, so the app tells her it will use the syllabus she uploads instead. She uploads her course slides and sets her target role to backend and data engineering. That way, skills like data modeling or NoSQL are framed for the jobs she wants."

**Screen:** Upload the **redacted** `S23-W4111-HW3-P1.pdf` → **Read assignment & continue**.

> "For project bullets, she also uploads Homework 3, the MongoDB assignment."

### 1:15–2:20 · The improvement: before vs. after, and how PM feedback shaped it
**Screen:** Confirmation wizard. "How did this assignment go?" → *I finished the assignment* → check the Atlas setup, `load_documents`, Q1, and Q2 aggregation tasks → tools: Python, pymongo, MongoDB Atlas, pandas → role: "Individual assignment. I wrote the loader and both aggregation pipelines myself."

> "This step is the biggest change I made during the weekly assignments. In my earlier version, the app read the syllabus and generated project bullets directly."

**Screen:** Show the "before" screenshot (syllabus-only draft).

> "Here's the kind of bullet that version gave: 'Developed a database-centric, cloud-based web application using Python and MySQL.' The syllabus *describes* that project. But it's a description of the course, not proof of what Maya built. My PM's feedback was [**fill in the real feedback, e.g.: 'I can't tell which bullets are actually true for me, so I wouldn't put them on my resume'**]. So now the app reads the actual assignment, lists its tasks, and asks Maya to confirm only what *she* did, plus her role. If she says she didn't finish it, it won't write a project bullet at all."

**Screen:** **Generate supported draft** → review queue appears.

> "And here's the after: '[read the real generated bullet. It should be close to: *Loaded 389 character and 73 episode JSON documents into a MongoDB Atlas cluster with a Python/pymongo loader, and wrote aggregation pipelines (\$unwind, \$group, \$dateDiff) to compute scene counts and running time per episode*].' Every number and tool in it comes from work she confirmed."

### 2:20–2:50 · Middle, part 2: reviewing and sharing
**Screen:** Review queue. Expand a skill's evidence (e.g., "NoSQL document databases", evidence from the module list) → keep 3–4 skills and the HW3 bullet → check **Share selected skills and bullets publicly for community voting** → check **I have completed this course** → Save.

> "Nothing is saved until Maya chooses it. Each skill shows the syllabus evidence behind it, like the NoSQL module that made up 20% of the course. She keeps the ones she can stand behind and drops the rest. Since she's completed the course, she shares them with other students."

### 2:50–3:30 · Middle, part 3: rating and voting
**Screen:** **Course skills** → toggle **Show only courses I've completed** → search "4111" → upvote a specific bullet from the second account, downvote the vague one → sort by **Most upvoted**.

> "Next, Maya goes to Course skills. Here, students rate what the AI generated for courses they've actually taken. She upvotes this bullet because it's concrete. She downvotes this one because 'Learned about databases' could describe anyone. Only students who completed W4111 can vote on it, so ratings come from people who know what the class really covers. The best wording rises to the top for the next student."

### 3:30–3:55 · Payoff: the resume
**Screen:** **Resume** → drag 2–3 skills into Skills and the HW3 bullet into Projects → reorder.

> "Finally, she drags her saved skills and bullets onto her resume. Every line on it is something she did and can explain in an interview."

### 3:55–4:20 · End: limitations and wrap-up
**Screen:** The finished resume preview.

> "A few limitations in this version: the catalog only covers Columbia College and Engineering, and older sections like Maya's aren't listed, so she has to upload her own syllabus. Sign-in is Google only. Uploads are limited to 4 MB PDFs. And the community board is still small, so many courses don't have votes yet. Next, I want [one-line next step]. Thanks for watching. Maya went from one line of coursework to bullets she can defend."

---

## 5. After the feedback session (fill in, then resubmit)

**Feedback summary** (with timestamps):
- `mm:ss`: …
- `mm:ss`: …

**Revision plan.** List at least two changes, each tied to the feedback:

| # | Feedback it responds to | Change to the video | Change to the app (if any) |
|---|---|---|---|
| 1 | | | |
| 2 | | | |

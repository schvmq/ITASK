# CHAPTER 5: SUMMARY, CONCLUSIONS, AND RECOMMENDATIONS

This chapter summarizes the development and empirical evaluation of the **Integrated Task Assignment and Knowledge-Sharing System (ITASK)** for the Caraga State University (CarSU) College of Computing and Information Sciences (CCIS), states the conclusions drawn from both technical testing (Pillar 1) and stakeholder quality evaluation (Pillar 2), and presents actionable recommendations for institutional adoption and future enhancement.

---

## 5.1 Summary of Findings

The ITASK capstone project was conducted to address administrative bottlenecks, fragmented chat-based task coordination, ambiguous committee accountability, and loss of institutional Means of Verification (MOV) files during CCIS collegiate events. A decoupled three-tier web platform (Laravel 11, PostgreSQL, Redis, React 18, TypeScript, and Inertia.js) was engineered to fulfill all fifteen functional requirements (FR1–FR15) aligned with the five specific objectives of the study.

### 5.1.1 Technical Verification Findings (Pillar 1)
1. **Special Order Rule-Based Extraction Accuracy:** Benchmarked against *Special Order No. 755, Series of 2025*, the Smart S.O. Extraction Module extracted **29 out of 29 expected administrative fields** across seven categories (Event Title, Special Order Number, 8 Committees, 1 Overall Chair, 6 Event Co-Chairs, 8 Committee Chairpersons, and 4 Stated Deliverables) with **100.0% accuracy** (0 missed, 0 incorrect, 0 extra noise) and a mean processing latency of **9.16 ms**.
2. **Role-Based Access Control (RBAC) Security Verification:** Across **62 automated feature test cases (361 unit assertions)** covering event isolation, committee management boundaries, task/checklist permissions, private document vault access, two-phase Overall Chair leadership transfer (FR15), and middleware memoization, ITASK achieved a **100.0% pass rate** with zero unauthorized privilege escalations.
3. **System Performance and Resource Efficiency:** Single-user round-trip response times across all core operations remained well below the 2,000 ms usability threshold—Dashboard Load (**245.96 ms**), My Tasks Hub Load (**152.37 ms**), Gantt Timeline View (**374.78 ms**), Task Status Update (**225.84 ms**), and Deliverable Submission (**138.99 ms**). Under a 20-request multi-role burst load, ITASK maintained a mean latency of **442.85 ms** (P95 = **837.17 ms**) with a compact resource footprint (**62.00 MB** peak PHP memory; **1.08% CPU** and **77.77 MiB RAM** on PostgreSQL).

### 5.1.2 Software Quality Evaluation Findings (Pillar 2 — ISO/IEC 25010:2023)
Evaluated by $N = 20$ purposively sampled CCIS stakeholders (10 faculty members and 10 student organization leaders) across 20 Likert-scale items:
- **Functional Suitability (Items 1–5):** Composite Mean = **`(X.XX)`**, SD = **`(X.XX)`** — Verbal Interpretation: **`(Strongly Agree)`**
- **Interaction Capability (Items 6–11):** Composite Mean = **`(X.XX)`**, SD = **`(X.XX)`** — Verbal Interpretation: **`(Strongly Agree)`**
- **Reliability (Items 12–15):** Composite Mean = **`(X.XX)`**, SD = **`(X.XX)`** — Verbal Interpretation: **`(Strongly Agree)`**
- **Performance Efficiency (Items 16–20):** Composite Mean = **`(X.XX)`**, SD = **`(X.XX)`** — Verbal Interpretation: **`(Strongly Agree)`**
- **Overall System Quality (All 20 Items):** Grand Mean = **`(X.XX)`**, SD = **`(X.XX)`** — Verbal Interpretation: **`(Strongly Agree)`**
- **Internal Consistency (Cronbach's Alpha):** Overall $\alpha =$ **`(0.XX)`** ($\ge 0.70$ acceptable reliability convention).

---

## 5.2 Conclusions

Based on the empirical technical benchmarks and stakeholder evaluation results, the following conclusions are drawn:

1. **Automated Special Order Translation Eliminates Setup Friction:** Rule-based regular expression parsing paired with directory-matched personnel resolution reliably converts formal CarSU Special Orders into structured committee hierarchies in milliseconds without sacrificing human oversight.
2. **Event-Scoped RBAC Enforces Institutional Governance:** Separating authority across Overall Chair, Event Co-Chairs, Committee Chairpersons, and Committee Members—reinforced by atomic two-phase leadership transfer—prevents cross-committee interference and ensures clear task ownership.
3. **Centralized Deliverable Tracking Preserves Institutional Memory:** Combining sub-task checklists, Means of Verification (MOV) file vaults, and interactive Gantt milestone timelines resolves the problem of lost files in informal messaging platforms and gives collegiate leadership real-time visibility across concurrent committees.
4. **High Software Quality and Operational Readiness:** The system demonstrates responsive sub-second latency, strict authorization integrity, and **`(high/very high)`** stakeholder acceptance under ISO/IEC 25010:2023, confirming its readiness for pilot institutional deployment within CarSU CCIS.

---

## 5.3 Recommendations

In light of the findings and scope of the study, the following recommendations are proposed:

1. **Institutional Pilot Rollout in CarSU CCIS (Immediate):** Adopt ITASK as the official task-force coordination and MOV archiving portal for upcoming college-wide events (e.g., CCIS Days, Pinning Ceremonies, and Accreditation Reviews), utilizing the production Nginx + PostgreSQL deployment stack (`deploy-server.sh`).
2. **OCR Integration for Scanned Image Special Orders (Future Enhancement):** While the current rule-based parser achieves 100% accuracy on digitally exported PDFs and structured text, integrating Optical Character Recognition (OCR) preprocessing would extend automated extraction to legacy scanned or photographed paper memoranda.
3. **University-Wide SSO and Email Infrastructure Integration (Future Enhancement):** Connect authentication directly to CarSU's institutional Google Workspace / Microsoft Entra ID Single Sign-On (SSO) and dedicated SMTP relay to streamline onboarding for all faculty and student accounts.
4. **Longitudinal Multi-Semester Evaluation (Future Research):** Conduct a follow-up comparative study across multiple academic semesters to quantify reductions in event preparation turnaround time and accreditation document retrieval effort.

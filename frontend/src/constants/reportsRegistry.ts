/** Single inventory of report routes for the hub and navigation. */

export type ReportLink = { path: string; label: string };

export type ReportSubsection = {
  title: string;
  reports: ReportLink[];
};

export type ReportSection = {
  id: string;
  title: string;
  /** Direct links when the section has no subsections, or links outside subsections. */
  reports?: ReportLink[];
  subsections?: ReportSubsection[];
};

export const REPORT_SECTIONS: ReportSection[] = [
  {
    id: "admissions",
    title: "GRS Admissions",
    subsections: [
      {
        title: "This Year",
        reports: [
          { path: "/reports/kutirs", label: "Summary" },
          { path: "/reports/admission-funnel", label: "Admission Funnel" },
          { path: "/reports/admission-details", label: "Admission Details" },
          { path: "/reports/admitted-students", label: "Admitted Students" },
        ],
      },
    ],
    reports: [{ path: "/reports/student-progress", label: "Student Progress" }],
  },
  {
    id: "kutir-visits",
    title: "Kutir visits",
    reports: [
      { path: "/reports/top-kutirs", label: "Top 10 Kutirs" },
      { path: "/reports/bottom-kutirs", label: "Bottom 10 Kutirs" },
      { path: "/reports/kutir-performance", label: "Kutir Performance" },
      { path: "/reports/visit-detailed", label: "Visit Detailed" },
    ],
  },
];
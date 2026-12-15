import { Link, useNavigate } from "react-router-dom";
import React, { useState, useMemo, useRef, useCallback, type ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { listStudentsPaged, deleteStudent, type Student } from "../api/students";
import { listKutirs } from "../api/kutirs";
import { listDistricts, listAreas, listClusters, listCategories, listSubCategories } from "../api/geo";
import { useAuth } from "../context/AuthContext";
import { grs } from "../styles/grs";
import { GrsTable, type Col } from "../components/GrsTable";
import { GeoFilterBar } from "../components/GeoFilterBar";
import { useFieldConfig } from "../hooks/useFieldConfig";
import { useBfcacheReload } from "../hooks/useBfcacheReload";
import { useGeoFilterAutoSelect } from "../hooks/useGeoFilterAutoSelect";
import { persistFilters, usePersistedFilterRestore } from "../hooks/usePersistedFilters";
import { STUDENTS_FIELDS, STUDENTS_FIELD_KEYS } from "../constants/studentsFields";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { FormSubmitError } from "../components/FormSubmitError";
import {
  defaultsFromUser,
  scopeClusters,
  scopeDistricts,
  scopeKutirs,
  type FilterId,
  countActiveFilters,
} from "../utils/geoFilters";
import { studentLabel } from "../utils/studentLabel";
import { hasGlobalDataScope } from "../constants/roles";
import { displayPhone } from "../utils/displayPhone";
import { buildRegistryExportColumns, exportFetchLimit } from "../utils/registryExport";
import { formatAcademicYear, studentsExamYearOptions } from "../utils/academicYear";

const STORAGE_KEY = "students_filter_state";
const EXAM_YEAR_OPTIONS = studentsExamYearOptions();

type EnrichedStudent = Student & { docsCount: number; addedDate: string };

type KutirLike = { id: number; name: string; cluster_id: number; district_id: number | null };
type LookupLike = { id: number; name: string };
type ClusterLike = { id: number; name: string; area_id: number };
type AreaLike = { id: number; district_id: number };

function studentKutir(s: EnrichedStudent, kutirMap: Map<number, KutirLike>): KutirLike | undefined {
  const kid = s.kutir_id ?? null;
  return kid != null ? kutirMap.get(kid) : undefined;
}

/** District via kutir.district_id, else kutir → cluster → area → district (same as Kutirs list). */
function studentDistrictName(
  s: EnrichedStudent,
  kutirMap: Map<number, KutirLike>,
  districtMap: Map<number, LookupLike>,
  clusterMap: Map<number, ClusterLike>,
  areaMap: Map<number, AreaLike>,
): string {
  const kutir = studentKutir(s, kutirMap);
  if (!kutir) return "";
  if (kutir.district_id != null) {
    return districtMap.get(kutir.district_id)?.name ?? "";
  }
  const cl = clusterMap.get(kutir.cluster_id);
  if (!cl) return "";
  const ar = areaMap.get(cl.area_id);
  if (!ar) return "";
  return districtMap.get(ar.district_id)?.name ?? "";
}

function studentClusterName(
  s: EnrichedStudent,
  kutirMap: Map<number, KutirLike>,
  clusterMap: Map<number, LookupLike>,
): string {
  const kutir = studentKutir(s, kutirMap);
  if (!kutir) return "";
  return clusterMap.get(kutir.cluster_id)?.name ?? "";
}

function boolCol(get: (s: EnrichedStudent) => boolean): StudentColRenderer {
  return {
    render: (s) => (get(s) ? "Yes" : "—"),
    csvValue: (s) => (get(s) ? "Yes" : "No"),
    sortValue: (s) => (get(s) ? 1 : 0),
  };
}

/** Cell/export/sort helpers keyed by STUDENTS_FIELDS.key — labels/order/visibility come from the registry. */
type StudentColRenderer = {
  render?: (s: EnrichedStudent) => ReactNode;
  csvValue?: (s: EnrichedStudent) => string;
  sortValue?: (s: EnrichedStudent) => string | number;
};

function docCount(s: Student) {
  return [s.aadhaar, s.category_cert, s.birth_cert, s.residence_proof, s.medical].filter(Boolean).length;
}

function studentColRenderers(
  kutirMap: Map<number, KutirLike>,
  districtMap: Map<number, LookupLike>,
  clusterMap: Map<number, ClusterLike>,
  areaMap: Map<number, AreaLike>,
  categoryMap: Map<number, LookupLike>,
  subCategoryMap: Map<number, LookupLike>,
): Record<string, StudentColRenderer> {
  const renderers: Record<string, StudentColRenderer> = {
    name: {
      render: (s) => (
        <Link to={`/students/${s.id}`} style={{ color: "var(--text-primary)", textDecoration: "none" }}>
          {studentLabel(s)}
        </Link>
      ),
      csvValue: (s) => studentLabel(s),
      sortValue: (s) => studentLabel(s).toLowerCase(),
    },
    first_name: {
      render: (s) => s.first_name || "—",
      csvValue: (s) => s.first_name ?? "",
    },
    last_name: {
      render: (s) => s.last_name ?? "—",
      csvValue: (s) => s.last_name ?? "",
    },
    exam_year: {
      render: (s) =>
        s.exam_year != null
          ? formatAcademicYear(s.exam_year)
          : <span style={{ color: "var(--text-secondary)" }}>—</span>,
      csvValue: (s) => (s.exam_year != null ? formatAcademicYear(s.exam_year) : ""),
      sortValue: (s) => s.exam_year ?? -1,
    },
    district: {
      sortValue: (s) => studentDistrictName(s, kutirMap, districtMap, clusterMap, areaMap).toLowerCase(),
      render: (s) => {
        const name = studentDistrictName(s, kutirMap, districtMap, clusterMap, areaMap);
        return name
          ? <span style={{ fontSize: "0.82rem" }}>{name}</span>
          : <span style={{ color: "var(--text-secondary)" }}>—</span>;
      },
      csvValue: (s) => studentDistrictName(s, kutirMap, districtMap, clusterMap, areaMap),
    },
    cluster: {
      sortValue: (s) => studentClusterName(s, kutirMap, clusterMap).toLowerCase(),
      render: (s) => {
        const name = studentClusterName(s, kutirMap, clusterMap);
        return name
          ? <span style={{ fontSize: "0.82rem" }}>{name}</span>
          : <span style={{ color: "var(--text-secondary)" }}>—</span>;
      },
      csvValue: (s) => studentClusterName(s, kutirMap, clusterMap),
    },
    gender: {},
    phone: {
      render: (s) => {
        const p = displayPhone(s.phone);
        return p || "—";
      },
      csvValue: (s) => displayPhone(s.phone),
    },
    father_name: {
      render: (s) => s.father_name ?? "—",
      csvValue: (s) => s.father_name ?? "",
    },
    mother_name: {
      render: (s) => s.mother_name ?? "—",
      csvValue: (s) => s.mother_name ?? "",
    },
    category: {
      sortValue: (s) => {
        const id = s.category_id ?? null;
        return id != null ? (categoryMap.get(id)?.name ?? "") : "";
      },
      render: (s) => {
        const id = s.category_id ?? null;
        return id != null
          ? <span style={{ fontSize: "0.82rem" }}>{categoryMap.get(id)?.name ?? "—"}</span>
          : <span style={{ color: "var(--text-secondary)" }}>—</span>;
      },
      csvValue: (s) => {
        const id = s.category_id ?? null;
        return id != null ? (categoryMap.get(id)?.name ?? "") : "";
      },
    },
    sub_category: {
      sortValue: (s) => {
        const id = s.sub_category_id ?? null;
        return id != null ? (subCategoryMap.get(id)?.name ?? "") : "";
      },
      render: (s) => {
        const id = s.sub_category_id ?? null;
        return id != null
          ? <span style={{ fontSize: "0.82rem" }}>{subCategoryMap.get(id)?.name ?? "—"}</span>
          : <span style={{ color: "var(--text-secondary)" }}>—</span>;
      },
      csvValue: (s) => {
        const id = s.sub_category_id ?? null;
        return id != null ? (subCategoryMap.get(id)?.name ?? "") : "";
      },
    },
    aadhaar: { ...boolCol((s) => s.aadhaar) },
    category_cert: { ...boolCol((s) => s.category_cert) },
    birth_cert: { ...boolCol((s) => s.birth_cert) },
    residence_proof: { ...boolCol((s) => s.residence_proof) },
    medical: { ...boolCol((s) => s.medical) },
    photo: { ...boolCol((s) => Boolean(s.photo)) },
    docsCount: {
      render: (s) => (
        <span style={{
          ...grs.badge,
          background: s.docsCount === 5 ? "var(--status-success-bg)" : "var(--badge-yellow-bg)",
          color: "var(--text-primary)",
        }}>
          {s.docsCount}/5
        </span>
      ),
      csvValue: (s) => `${s.docsCount}/5`,
    },
    addedDate: {
      csvValue: (s) => s.addedDate ?? "",
    },
    kutir_id: {
      sortValue: (s) => {
        const kid = s.kutir_id ?? null;
        return kid != null ? (kutirMap.get(kid)?.name ?? "") : "";
      },
      render: (s) => {
        const kid = s.kutir_id ?? null;
        return kid != null
          ? <span style={{ fontSize: "0.82rem" }}>{kutirMap.get(kid)?.name ?? "—"}</span>
          : <span style={{ color: "var(--text-secondary)" }}>—</span>;
      },
      csvValue: (s) => {
        const kid = s.kutir_id ?? null;
        return kid != null ? (kutirMap.get(kid)?.name ?? "") : "";
      },
    },
    dob: {
      render: (s) => s.dob
        ? new Date(s.dob).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
        : <span style={{ color: "var(--text-secondary)" }}>—</span>,
      csvValue: (s) => s.dob ?? "",
    },
    email: {
      render: (s) => s.email ?? <span style={{ color: "var(--text-secondary)" }}>—</span>,
      csvValue: (s) => s.email ?? "",
    },
    alt_contact_name: {
      render: (s) => s.alt_contact_name ?? <span style={{ color: "var(--text-secondary)" }}>—</span>,
      csvValue: (s) => s.alt_contact_name ?? "",
    },
    alt_contact_phone: {
      render: (s) => {
        const p = displayPhone(s.alt_contact_phone);
        return p || <span style={{ color: "var(--text-secondary)" }}>—</span>;
      },
      csvValue: (s) => displayPhone(s.alt_contact_phone),
    },
  };
  if (import.meta.env.DEV) {
    for (const key of STUDENTS_FIELD_KEYS) {
      if (!(key in renderers)) {
        throw new Error(`StudentsPage missing renderer for STUDENTS_FIELDS key: ${key}`);
      }
    }
  }
  return renderers;
}

export default function StudentsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const unscoped = hasGlobalDataScope(user?.title);
  const navigate = useNavigate();
  const [pendingDelete, setPendingDelete] = useState<{ id: number; name: string } | null>(null);
  const [deleteError, setDeleteError] = useState("");

  useBfcacheReload();

  const saved = usePersistedFilterRestore<{
    district?: FilterId;
    cluster?: FilterId;
    kutir?: FilterId;
    search?: string;
    page?: number;
    exam_year?: number | "";
  }>(STORAGE_KEY);

  const defaults = defaultsFromUser(user);
  const defaultDistrict = defaults.district;
  const defaultCluster = defaults.cluster;
  const defaultKutir = defaults.kutir;

  const [filterDistrict, setFilterDistrict] = useState<FilterId>(saved?.district ?? defaultDistrict);
  const [filterCluster, setFilterCluster] = useState<FilterId>(saved?.cluster ?? defaultCluster);
  const [filterKutir, setFilterKutir] = useState<FilterId>(saved?.kutir ?? defaultKutir);
  const [filterExamYear, setFilterExamYear] = useState<number | "">(
    saved?.exam_year != null && saved.exam_year !== "" ? saved.exam_year : "",
  );
  const [searchQuery, setSearchQuery] = useState(saved?.search ?? "");
  const [debouncedSearch, setDebouncedSearch] = useState(saved?.search ?? "");
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const PAGE_SIZE = 25;
  const [page, setPage] = useState(saved?.page ?? 1);
  const handleSearch = (q: string) => {
    setSearchQuery(q);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => { setDebouncedSearch(q); setPage(1); }, 300);
  };

  const { data: studentsPage, isLoading } = useQuery({
    queryKey: ["students", filterDistrict, filterCluster, filterKutir, filterExamYear, debouncedSearch, page],
    queryFn: () => listStudentsPaged({
      kutir_id: filterKutir !== "" ? filterKutir : undefined,
      cluster_id: filterKutir !== "" ? undefined : (filterCluster !== "" ? filterCluster : undefined),
      district_id: filterKutir !== "" || filterCluster !== "" ? undefined : (filterDistrict !== "" ? filterDistrict : undefined),
      exam_year: filterExamYear !== "" ? filterExamYear : undefined,
      search: debouncedSearch || undefined,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    }),
  });
  const students = studentsPage?.items ?? [];
  const studentTotal = studentsPage?.total ?? 0;

  const { data: allKutirs = [] } = useQuery({ queryKey: ["all-kutirs"], queryFn: () => listKutirs() });
  const { data: allDistricts = [] } = useQuery({
    queryKey: ["districts", { parivaar_presence: true }],
    queryFn: () => listDistricts(undefined, { parivaar_presence: true }),
  });
  const { data: allAreas = [] } = useQuery({ queryKey: ["all-areas"], queryFn: () => listAreas() });
  const { data: allClusters = [] } = useQuery({ queryKey: ["all-clusters"], queryFn: () => listClusters() });
  const { data: allCategories = [] } = useQuery({ queryKey: ["categories"], queryFn: listCategories });
  const { data: allSubCategories = [] } = useQuery({
    queryKey: ["sub-categories", "all"],
    queryFn: () => listSubCategories(),
  });

  const kutirMap = useMemo(() => new Map(allKutirs.map(k => [k.id, k])), [allKutirs]);
  const districtMap = useMemo(
    () => new Map(allDistricts.map((d) => [d.id, d])),
    [allDistricts],
  );
  const clusterMap = useMemo(
    () => new Map(allClusters.map((c) => [c.id, c])),
    [allClusters],
  );
  const areaMap = useMemo(
    () => new Map(allAreas.map((a) => [a.id, a])),
    [allAreas],
  );
  const categoryMap = useMemo(
    () => new Map(allCategories.map((c) => [c.id, c])),
    [allCategories],
  );
  const subCategoryMap = useMemo(
    () => new Map(allSubCategories.map((sc) => [sc.id, sc])),
    [allSubCategories],
  );
  const scopedDistricts = scopeDistricts(allDistricts, user, unscoped, {
    areas: allAreas,
    clusters: allClusters,
    kutirs: allKutirs,
  });
  const scopedClusters = scopeClusters(allClusters, user, unscoped);
  const scopedKutirs = scopeKutirs(allKutirs, user, unscoped);

  useGeoFilterAutoSelect({
    scopedDistricts,
    scopedClusters,
    scopedKutirs,
    areas: allAreas,
    filterDistrict,
    filterCluster,
    filterKutir,
    setFilterDistrict,
    setFilterCluster,
    setFilterKutir,
    kutirMode: "by-cluster",
    clusterDisable: "no-district-unless-default-cluster",
    kutirDisable: "no-cluster-unless-default-kutir",
    defaultCluster,
    defaultKutir,
    unscoped,
    clusterMode: "scoped-non-admin",
    skipDistrictAuto: saved?.district != null,
    skipClusterAuto: saved?.cluster != null,
    skipKutirAuto: saved?.kutir != null,
  });

  const enriched: EnrichedStudent[] = useMemo(() => {
    return students.map((s) => ({
      ...s,
      docsCount: docCount(s),
      addedDate: new Date(s.created_at).toLocaleDateString("en-IN"),
    }));
  }, [students]);

  const deleteMut = useMutation({
    mutationFn: deleteStudent,
    onSuccess: () => {
      setDeleteError("");
      qc.invalidateQueries({ queryKey: ["students"] });
    },
  });

  function saveFilters() {
    persistFilters(STORAGE_KEY, {
      district: filterDistrict, cluster: filterCluster,
      kutir: filterKutir, exam_year: filterExamYear, search: searchQuery, page,
    });
  }

  // List columns, labels, visibility, order, and CSV headers all come from STUDENTS_FIELDS.
  const { isVisible, orderedMetas } = useFieldConfig("students", STUDENTS_FIELDS);
  const columns = useMemo<Col<EnrichedStudent>[]>(() => {
    const renderers = studentColRenderers(
      kutirMap, districtMap, clusterMap, areaMap, categoryMap, subCategoryMap,
    );
    return orderedMetas
      .filter((m) => isVisible(m.key))
      .map((meta): Col<EnrichedStudent> => {
        const r = renderers[meta.key] ?? {};
        return {
          key: meta.key,
          label: meta.label,
          sortable: true,
          render: r.render,
          csvValue: r.csvValue,
          sortValue: r.sortValue,
        };
      });
  }, [orderedMetas, isVisible, kutirMap, districtMap, clusterMap, areaMap, categoryMap, subCategoryMap]);

  const exportColumns = useMemo(
    () => buildRegistryExportColumns(
      STUDENTS_FIELDS,
      studentColRenderers(
        kutirMap, districtMap, clusterMap, areaMap, categoryMap, subCategoryMap,
      ),
    ),
    [kutirMap, districtMap, clusterMap, areaMap, categoryMap, subCategoryMap],
  );

  const getExportRows = useCallback(async () => {
    const { items } = await listStudentsPaged({
      kutir_id: filterKutir !== "" ? filterKutir : undefined,
      cluster_id: filterKutir !== "" ? undefined : (filterCluster !== "" ? filterCluster : undefined),
      district_id: filterKutir !== "" || filterCluster !== "" ? undefined : (filterDistrict !== "" ? filterDistrict : undefined),
      exam_year: filterExamYear !== "" ? filterExamYear : undefined,
      search: debouncedSearch || undefined,
      limit: exportFetchLimit(studentTotal),
      offset: 0,
    });
    return items.map((s) => ({
      ...s,
      docsCount: docCount(s),
      addedDate: new Date(s.created_at).toLocaleDateString("en-IN"),
    }));
  }, [filterDistrict, filterCluster, filterKutir, filterExamYear, debouncedSearch, studentTotal]);

  const filterSelectStyle: React.CSSProperties = {
    padding: "7px 10px",
    borderRadius: 8,
    border: "1px solid var(--border)",
    background: "var(--bg-input)",
    color: "var(--text-primary)",
    fontSize: 14,
    flexShrink: 0,
  };

  const examYearSelectStyle: React.CSSProperties = {
    ...filterSelectStyle,
    width: 120,
    fontSize: 16,
  };

  const hasListFilters =
    filterExamYear !== ""
    || filterDistrict !== ""
    || filterCluster !== ""
    || filterKutir !== ""
    || debouncedSearch !== "";
  const listEmptyMessage = hasListFilters
    ? "No students match the current filters. Set Exam year to All years or clear district/cluster/kutir."
    : "No students found.";

  const geoFilters = (
    <GeoFilterBar
      leading={
        <select
          value={filterExamYear}
          onChange={(e) => {
            const v = e.target.value;
            setFilterExamYear(v === "" ? "" : Number(v));
            setPage(1);
          }}
          aria-label="Exam year"
          style={examYearSelectStyle}
        >
          <option value="">All years</option>
          {EXAM_YEAR_OPTIONS.map((y) => (
            <option key={y} value={y}>{formatAcademicYear(y)}</option>
          ))}
        </select>
      }
      district={filterDistrict}
      cluster={filterCluster}
      kutir={filterKutir}
      onChange={({ district, cluster, kutir }) => {
        setFilterDistrict(district);
        setFilterCluster(cluster);
        setFilterKutir(kutir);
        setPage(1);
      }}
      districts={scopedDistricts}
      clusters={scopedClusters}
      areas={allAreas}
      kutirs={scopedKutirs}
      kutirMode="by-cluster"
      clusterDisable="no-district-unless-default-cluster"
      kutirDisable="no-cluster-unless-default-kutir"
      defaultCluster={defaultCluster}
      defaultKutir={defaultKutir}
      selectStyle={filterSelectStyle}
      districtStyle={{ width: 140 }}
      clusterStyle={{ width: 140 }}
      kutirStyle={{ width: 130 }}
    />
  );

  return (
    <div className="grs-page" style={{ padding: "24px 28px" }}>
      <FormSubmitError message={deleteError} />
      <GrsTable
        title="Students"
        columns={columns}
        data={enriched}
        rowKey={(s) => String(s.id)}
        isLoading={isLoading}
        emptyMessage={listEmptyMessage}
        pagination={{ page, pageSize: PAGE_SIZE, total: studentTotal, onPageChange: setPage }}
        actions={(s) => ({
          onView: () => { saveFilters(); navigate(`/students/${s.id}`); },
          onEdit: () => {
            saveFilters();
            navigate(`/students/${s.id}?edit=1`);
          },
          ...((s.exam_count ?? 0) === 0
            ? {
                onDelete: () => {
                  setDeleteError("");
                  setPendingDelete({
                    id: s.id,
                    name: studentLabel(s),
                  });
                },
              }
            : {}),
        })}
        searchable
        searchPlaceholder="Search by name, phone…"
        externalSearch={searchQuery}
        onExternalSearch={handleSearch}
        filters={geoFilters}
        activeFilterCount={countActiveFilters(
          filterExamYear !== "" ? filterExamYear : "",
          filterDistrict,
          filterCluster,
          filterKutir,
        )}
        exportFilename="students"
        exportColumns={exportColumns}
        getExportRows={getExportRows}
        printTitle="Students"
        onAdd={() => { saveFilters(); navigate("new"); }}
      />
      {pendingDelete && (
        <ConfirmDialog
          message={<>Delete <strong>{pendingDelete.name}</strong>?</>}
          busy={deleteMut.isPending}
          onConfirm={() => {
            deleteMut.mutate(pendingDelete.id, {
              onSuccess: () => setPendingDelete(null),
              onError: (e: unknown) => {
                const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
                setDeleteError(typeof detail === "string" && detail.trim() ? detail : "Delete failed.");
                setPendingDelete(null);
              },
            });
          }}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </div>
  );
}

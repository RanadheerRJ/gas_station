import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ScreenHeader } from "../../components/Layout.jsx";
import { Notice } from "../../components/ui.jsx";
import { LoadingPanels } from "../../components/motion.jsx";
import { ChevronIcon, CloseIcon, PlusIcon, SearchIcon } from "../../components/icons.jsx";
import { Chip, ChipRow } from "../../components/Chip.jsx";
import Skeleton from "../../components/Skeleton.jsx";
import EmptyState from "../../components/EmptyState.jsx";
import Sheet from "../../components/Sheet.jsx";
import StationFilter from "../../components/StationFilter.jsx";
import ReportSheet from "../../components/ReportSheet.jsx";
import { useAuth } from "../../state/AuthContext.jsx";
import { useNow } from "../../state/useNow.js";
import { useStation } from "../../state/useStation.js";
import { listShifts, readableError } from "../../lib/api";
import { elapsedLabel } from "../../lib/elapsed.js";
import { formatDate, money, todayISO } from "../../lib/format";
import { SHIFT_STATUS, shiftTotals } from "../../lib/shiftMath";
import { defaultRange, filterByRange, shiftStatementReport } from "../../lib/export.js";
import AddNozzlesSheet from "./AddNozzlesSheet.jsx";
import ExpensesSheet from "./ExpensesSheet.jsx";
import { LiveShiftCard, ShiftCard, nozzleGroups } from "./ShiftCards.jsx";
import {
  DATE_PRESET,
  STATUS_FILTER,
  filterByStatus,
  groupShiftsByDate,
  presetRange,
  shiftBucket,
  SHIFT_TAB,
  shiftInRange,
  statusCounts,
  statusFilterDefs,
} from "./ShiftTabs.jsx";
import { shiftPaths } from "./paths.js";
import { useLanguage } from "../../state/LanguageContext.jsx";

export { nozzleGroups };

const STATEMENT_CORE_COLUMNS = new Set([0, 1, 4, 7, 13, 21]);

function shiftElapsed(shift, now, translate) {
  const raw = shift?.startTime;
  const started = raw?.toDate ? raw.toDate() : new Date(raw);
  const ms = started?.getTime?.();
  if (!Number.isFinite(ms)) return "";
  return elapsedLabel(now - ms, translate);
}

const PAGE_SIZE = 20;

const PRESET_DEFS = [
  [DATE_PRESET.ALL, "shifts.presetAll"],
  [DATE_PRESET.TODAY, "shifts.presetToday"],
  [DATE_PRESET.YESTERDAY, "shifts.presetYesterday"],
  [DATE_PRESET.LAST7, "shifts.presetLast7"],
  [DATE_PRESET.MONTH, "shifts.presetThisMonth"],
  [DATE_PRESET.CUSTOM, "shifts.presetCustom"],
];

/**
 * The shifts list for managers and owners.
 *
 * Four shelves — All, Live, Review, Closed — keep what is running, what is
 * waiting on a sign-off, and what is already locked out of each other's way,
 * with the count on each tab so the queue is visible before it is opened.
 */
export default function ShiftsList() {
  const { t } = useLanguage();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const now = useNow();
  const {
    stations,
    station,
    stationId,
    setStation,
    link,
    loading: stationsLoading,
  } = useStation();
  const paths = shiftPaths(profile.role);

  const [shifts, setShifts] = useState([]);
  const [statusFilter, setStatusFilter] = useState(STATUS_FILTER.ALL);
  const [query, setQuery] = useState("");
  const [preset, setPreset] = useState(DATE_PRESET.ALL);
  const [customFrom, setCustomFrom] = useState(todayISO());
  const [customTo, setCustomTo] = useState(todayISO());
  const [dateSheetOpen, setDateSheetOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expenseFor, setExpenseFor] = useState(null);
  const [nozzlesFor, setNozzlesFor] = useState(null);
  const [showStatement, setShowStatement] = useState(false);

  const load = useCallback(async () => {
    if (!stationId) return;
    setLoading(true);
    try {
      setShifts(await listShifts(stationId));
      setError("");
    } catch (err) {
      setError(readableError(err));
    } finally {
      setLoading(false);
    }
  }, [stationId]);

  useEffect(() => {
    load();
  }, [load]);

  const settled = useMemo(
    () => shifts.filter((s) => s.status !== SHIFT_STATUS.OPEN),
    [shifts]
  );
  const counts = useMemo(() => statusCounts(shifts), [shifts]);
  const statusDefs = useMemo(() => statusFilterDefs(t, counts), [t, counts]);
  const range = useMemo(
    () =>
      preset === DATE_PRESET.CUSTOM
        ? { from: customFrom, to: customTo }
        : presetRange(preset),
    [preset, customFrom, customTo]
  );
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return filterByStatus(shifts, statusFilter).filter(
      (shift) =>
        shiftInRange(shift, range) &&
        (!needle || (shift.employeeName || "").toLowerCase().includes(needle))
    );
  }, [shifts, statusFilter, range, query]);
  const grouped = useMemo(() => groupShiftsByDate(visible), [visible]);
  // Flatten groups in order, cap at `limit`, then re-group the shown slice.
  const shownGroups = useMemo(() => {
    let remaining = limit;
    const out = [];
    for (const group of grouped) {
      if (remaining <= 0) break;
      out.push({ date: group.date, items: group.items.slice(0, remaining) });
      remaining -= group.items.length;
    }
    return out;
  }, [grouped, limit]);
  const filtersActive =
    statusFilter !== STATUS_FILTER.ALL ||
    query.trim() !== "" ||
    preset !== DATE_PRESET.ALL;
  const clearFilters = () => {
    setStatusFilter(STATUS_FILTER.ALL);
    setQuery("");
    setPreset(DATE_PRESET.ALL);
    setLimit(PAGE_SIZE);
  };
  const dateLabel = (date) => {
    if (date === todayISO()) return t("shifts.groupToday");
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const yIso = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
    return date === yIso ? t("shifts.groupYesterday") : formatDate(date);
  };

  const todayLine = useMemo(() => {
    const todays = settled.filter((s) => s.date === todayISO());
    if (todays.length === 0) return null;
    const totals = todays.map(shiftTotals);
    const litres = totals.reduce((sum, x) => sum + x.totalLitres, 0);
    const gross = totals.reduce((sum, x) => sum + x.gross, 0);
    return `${t("shifts.todaySoFar")} · ${money(litres)} L · ₹ ${money(gross)}`;
  }, [settled, t]);

  const buildReport = useCallback(
    (range, filters = {}) =>
      shiftStatementReport({
        shifts: filterByRange(settled, range),
        stationName: station?.name || "",
        ...filters,
      }),
    [settled, station]
  );
  const statementShifts = useMemo(
    () => filterByRange(settled, defaultRange()),
    [settled]
  );
  const statementAvailable = profile.role === "owner" && statementShifts.length > 0;
  const statement = useMemo(
    () =>
      showStatement
        ? shiftStatementReport({
            shifts: statementShifts,
            stationName: station?.name || "",
          })
        : null,
    [showStatement, statementShifts, station?.name]
  );

  if (stationsLoading) {
    return (
      <>
        <ScreenHeader title={t("shifts.title")} />
        <div className="content">
          <LoadingPanels count={1} lines={2} label={t("common.loading")} />
        </div>
      </>
    );
  }

  return (
    <>
      <ScreenHeader
        title={t("shifts.title")}
        sub={[station?.name, todayLine].filter(Boolean).join(" · ")}
        filter={
          <StationFilter stations={stations} value={stationId} onChange={setStation} />
        }
        actions={
          <>
            <ReportSheet
              report="shifts"
              title={t("shifts.statement")}
              triggerClassName="tool-btn tool-btn--compact shifts-report-cta"
              fileTitle="Daily Sales Statement"
              stationName={station?.name || ""}
              buildReport={buildReport}
            />
            <button
              type="button"
              className="tool-btn tool-btn--primary shifts-head-cta"
              onClick={() => navigate(paths.start)}
            >
              <PlusIcon size={16} />
              {t("shifts.startShift")}
            </button>
          </>
        }
      />
      <div className="content stack">
        {error && (
          <Notice kind="error">
            <span className="notice-line">
              {error}
              <button type="button" className="small quiet" onClick={load}>
                {t("common.retry")}
              </button>
            </span>
          </Notice>
        )}

        {loading ? (
          <Skeleton shape="card" count={3} />
        ) : (
          <>
            {/* One control block above the feed: a search field that is
                always there (no hidden mode to discover), the status shelves,
                and the date range — which used to be a chip lost among five
                equally-weighted ones. */}
            <div className="shifts-toolbar">
              <div className="shifts-search">
                <SearchIcon size={16} />
                <input
                  type="search"
                  aria-label={t("shifts.searchEmployee")}
                  placeholder={t("shifts.searchEmployeeHint")}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setLimit(PAGE_SIZE);
                  }}
                />
                {query && (
                  <button
                    type="button"
                    className="shifts-search__clear"
                    aria-label={t("shifts.clearSearch")}
                    onClick={() => {
                      setQuery("");
                      setLimit(PAGE_SIZE);
                    }}
                  >
                    <CloseIcon size={14} />
                  </button>
                )}
              </div>
              <div className="shifts-filterbar">
                <ChipRow label={t("common.status")}>
                  {statusDefs.map((def) => (
                    <Chip
                      key={def.id}
                      label={def.label}
                      count={def.count}
                      selected={statusFilter === def.id}
                      onClick={() => {
                        setStatusFilter(def.id);
                        setLimit(PAGE_SIZE);
                      }}
                    />
                  ))}
                </ChipRow>
                <button
                  type="button"
                  className={`chip shifts-date-pill${
                    preset !== DATE_PRESET.ALL ? " is-active" : ""
                  }`}
                  aria-haspopup="dialog"
                  onClick={() => setDateSheetOpen(true)}
                >
                  {t(
                    PRESET_DEFS.find(([id]) => id === preset)?.[1] || "shifts.presetAll"
                  )}
                </button>
              </div>
              {filtersActive && (
                <button
                  type="button"
                  className="shifts-clear small"
                  onClick={clearFilters}
                >
                  {t("shifts.clearFilters")}
                </button>
              )}
            </div>

            {visible.length > 0 && (
              <p className="shifts-count small muted">
                {t("shifts.showingCount", {
                  shown: Math.min(limit, visible.length),
                  total: visible.length,
                })}
              </p>
            )}

            {visible.length === 0 ? (
              <EmptyState
                emoji={filtersActive ? "search" : "clock"}
                headline={
                  filtersActive ? t("shifts.noMatchesTitle") : t("shifts.noneClosed")
                }
                body={
                  filtersActive ? t("shifts.noMatchesBody") : t("shifts.emptyClosedBody")
                }
                actionLabel={
                  filtersActive ? t("shifts.clearFilters") : t("shifts.startShift")
                }
                onAction={filtersActive ? clearFilters : () => navigate(paths.start)}
              />
            ) : (
              <>
                {shownGroups.map((group) => (
                  <section key={group.date || "undated"} className="shift-date-group">
                    <h2 className="shift-date-group__title">{dateLabel(group.date)}</h2>
                    <div className="shift-feed">
                      {group.items.map((shift) => {
                        if (shiftBucket(shift) === SHIFT_TAB.LIVE) {
                          return (
                            <div key={shift.id} className="row-enter">
                              <LiveShiftCard
                                shift={shift}
                                closeHref={link(paths.close(shift.id))}
                                onAddExpense={setExpenseFor}
                                onAddNozzle={setNozzlesFor}
                                elapsed={shiftElapsed(shift, now, t)}
                              />
                            </div>
                          );
                        }
                        return (
                          <div key={shift.id} className="row-enter">
                            <ShiftCard shift={shift} to={link(paths.detail(shift.id))} />
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
                {visible.length > limit && (
                  <button
                    type="button"
                    className="shifts-show-more"
                    onClick={() => setLimit((v) => v + PAGE_SIZE)}
                  >
                    {t("shifts.showMore")} ({visible.length - limit})
                  </button>
                )}
              </>
            )}

            {statementAvailable && (
              <section className="statement-preview stack" style={{ gap: 10 }}>
                <div className="section-label statement-preview__head">
                  <div className="statement-preview__title">
                    <h2>{t("shifts.statement")}</h2>
                    <span className="small muted">{t("shifts.monthToDate")}</span>
                  </div>
                  <button
                    type="button"
                    className="quiet small statement-preview__toggle"
                    aria-expanded={showStatement}
                    aria-controls="shift-statement-table"
                    onClick={() => setShowStatement((value) => !value)}
                  >
                    <ChevronIcon size={14} />
                    {showStatement
                      ? t("shifts.hideStatement")
                      : t("shifts.showStatement")}
                  </button>
                </div>
                {showStatement && statement?.rows.length > 0 && (
                  <div className="statement-table-wrap" id="shift-statement-table">
                    <table className="responsive-table statement-table">
                      <thead>
                        <tr>
                          {statement.columns.map((column, index) => (
                            <th
                              key={column}
                              className={
                                STATEMENT_CORE_COLUMNS.has(index) ? "statement-core" : ""
                              }
                            >
                              {column}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {statement.rows.map((row, rowIndex) => (
                          <tr
                            key={`${row[0]}-${row[1]}-${rowIndex}`}
                            className={
                              row[1] === "Day total" || row[1] === "GRAND TOTAL"
                                ? "statement-total"
                                : ""
                            }
                          >
                            {row.map((cell, index) => (
                              <td
                                key={index}
                                data-label={statement.columns[index]}
                                className={
                                  STATEMENT_CORE_COLUMNS.has(index)
                                    ? "statement-core"
                                    : ""
                                }
                              >
                                <span>{cell}</span>
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>

      <Sheet
        open={dateSheetOpen}
        onClose={() => setDateSheetOpen(false)}
        title={t("shifts.dateFilter")}
      >
        <div className="stack">
          <ChipRow label={t("shifts.dateFilter")}>
            {PRESET_DEFS.map(([id, key]) => (
              <Chip
                key={id}
                label={t(key)}
                selected={preset === id}
                onClick={() => {
                  setPreset(id);
                  setLimit(PAGE_SIZE);
                  if (id !== DATE_PRESET.CUSTOM) setDateSheetOpen(false);
                }}
              />
            ))}
          </ChipRow>
          {preset === DATE_PRESET.CUSTOM && (
            <div className="row">
              <label className="stack shifts-date-field">
                <span className="small muted">{t("report.from")}</span>
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                />
              </label>
              <label className="stack shifts-date-field">
                <span className="small muted">{t("report.to")}</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="cta"
                onClick={() => setDateSheetOpen(false)}
              >
                {t("common.confirm")}
              </button>
            </div>
          )}
        </div>
      </Sheet>

      <ExpensesSheet
        open={!!expenseFor}
        onClose={() => setExpenseFor(null)}
        shift={expenseFor}
        stationId={stationId}
        onChange={load}
      />

      <AddNozzlesSheet
        open={!!nozzlesFor}
        onClose={() => setNozzlesFor(null)}
        shift={nozzlesFor}
        stationId={stationId}
        onChange={load}
      />
    </>
  );
}

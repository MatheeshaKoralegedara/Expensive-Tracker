import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api";
import Icon from "../components/Icon";
import { useToast } from "../components/Toast";
import { CATEGORY_NAMES } from "../lib/categories";
import { buildRows, DATE_FORMATS, decode, FIELDS, guessNegative, guessSettings, parseCsv } from "../lib/csv";
import { errorMessage, formatCurrency, formatDay } from "../lib/format";

const MAX_ROWS = 1000;
const MAX_FILE_MB = 5;
const PAGE_SIZE = 50;
const NONE = [];

const plural = (count, word) => `${count.toLocaleString("en-IN")} ${word}${count === 1 ? "" : "s"}`;

function FilePicker({ onFile, error }) {
  return (
    <section className="card" aria-label="Choose a file">
      <label className="file-drop">
        <Icon name="upload" size={28} />
        <strong>Choose a CSV file</strong>
        <span className="stat-helper">A bank statement or a SpendWise export, with up to 1,000 rows. From Excel, use Save As and pick CSV.</span>
        <input type="file" accept=".csv,.txt,.tsv,text/csv" className="sr-only" onChange={(e) => { onFile(e.target.files[0]); e.target.value = ""; }} />
      </label>
      {error && <div className="alert alert-error" role="alert" style={{ marginTop: 14 }}>{error}</div>}
      <p className="stat-helper" style={{ marginTop: 14 }}>The file is read in your browser. Only the rows you choose are sent to SpendWise.</p>
    </section>
  );
}

function ColumnSettings({ settings, onChange }) {
  const { names, columns, dateFormat, negative } = settings;
  return (
    <section className="card" aria-labelledby="columns-title">
      <h2 id="columns-title" className="card-title">1. Match the columns</h2>
      <p className="page-sub" style={{ margin: "6px 0 16px" }}>Check these guesses against the rows below.</p>
      <div className="import-settings">
        {FIELDS.map(({ key, label, required }) => (
          <div className="field" key={key}>
            <label className="field-label" htmlFor={`col-${key}`}>{label}{required ? "" : " (optional)"}</label>
            <select id={`col-${key}`} className={`input-field${required && columns[key] === "" ? " invalid" : ""}`} value={columns[key]}
              onChange={(e) => onChange({ columns: { ...columns, [key]: e.target.value === "" ? "" : Number(e.target.value) } })}>
              <option value="">{required ? "Choose a column" : "Not in this file"}</option>
              {names.map((name, i) => <option key={i} value={i}>{name}</option>)}
            </select>
          </div>
        ))}
        <div className="field">
          <label className="field-label" htmlFor="date-format">Date format</label>
          <select id="date-format" className="input-field" value={dateFormat} onChange={(e) => onChange({ dateFormat: e.target.value })}>
            {DATE_FORMATS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="amount-sign">Spending is written as</label>
          <select id="amount-sign" className="input-field" value={negative ? "negative" : "positive"} onChange={(e) => onChange({ negative: e.target.value === "negative" })}>
            <option value="positive">Positive (500.00)</option>
            <option value="negative">Negative (-500.00)</option>
          </select>
        </div>
      </div>
    </section>
  );
}

function PreviewRow({ row, ticked, onTick, onCategory }) {
  const usable = row.status === "ok" || row.status === "duplicate";
  const name = row.title || `row ${row.index + 1}`;
  return (
    <div className={`row-item import-row${usable ? "" : " inactive"}`}>
      <input type="checkbox" className="check" aria-label={`Import ${name}`} checked={ticked} disabled={!usable} onChange={(e) => onTick(e.target.checked)} />
      <div className="main">
        <div className="title">{row.title || "No title"}</div>
        <div className="meta">
          {row.date ? formatDay(row.date) : "No date"}
          {row.message && <span className={`import-status ${row.status}`}> · {row.message}</span>}
        </div>
      </div>
      {usable && (
        <select className="input-field" aria-label={`Category of ${name}`} value={row.category} onChange={(e) => onCategory(e.target.value)}>
          {CATEGORY_NAMES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      )}
      <span className="amount">{row.amount === null ? "—" : formatCurrency(row.amount)}</span>
    </div>
  );
}

function ImportPage() {
  const [file, setFile] = useState(null); // { name, rows }
  const [settings, setSettings] = useState(null);
  const [fileError, setFileError] = useState("");
  const [suggestions, setSuggestions] = useState(NONE);
  const [saved, setSaved] = useState({ range: "", expenses: NONE, failed: false });
  const [ticks, setTicks] = useState({}); // row index -> changed by the user
  const [categories, setCategories] = useState({}); // title -> chosen by the user
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    // Only used to guess categories: without them everything starts as Other.
    api.get("/expenses/suggestions").then((res) => setSuggestions(res.data || NONE)).catch(() => {});
  }, []);

  const read = async (chosen) => {
    if (!chosen) return;
    setFileError("");
    if (chosen.size > MAX_FILE_MB * 1024 * 1024) { setFileError(`This file is larger than ${MAX_FILE_MB} MB.`); return; }
    try {
      const rows = parseCsv(decode(await chosen.arrayBuffer()));
      const guessed = rows.length ? guessSettings(rows) : null;
      const count = guessed ? rows.length - guessed.heading - 1 : 0;
      if (count === 0) { setFileError("There are no rows in this file."); return; }
      if (guessed.names.length < 3) { setFileError("This doesn't look like a CSV file with a date, a title and an amount."); return; }
      if (count > MAX_ROWS) { setFileError(`This file has ${plural(count, "row")}. Split it into files of at most ${MAX_ROWS.toLocaleString("en-IN")}.`); return; }
      setFile({ name: chosen.name, rows });
      setSettings(guessed);
      setTicks({});
      setCategories({});
      setPage(0);
    } catch {
      setFileError("This file couldn't be read.");
    }
  };

  const body = useMemo(() => (file ? file.rows.slice(settings.heading + 1) : NONE), [file, settings]);
  const change = (changes) => {
    setSettings((s) => {
      const next = { ...s, ...changes };
      if (changes.columns && changes.columns.amount !== s.columns.amount) next.negative = guessNegative(body, next.columns.amount);
      return next;
    });
    setTicks({});
    setPage(0);
  };

  const ready = Boolean(settings) && FIELDS.every(({ key, required }) => !required || settings.columns[key] !== "");
  // The saved expenses from the same days, to find duplicates.
  const range = useMemo(() => {
    if (!ready) return "";
    const dates = buildRows(body, settings, NONE, NONE).filter((r) => r.status === "ok").map((r) => r.date).sort();
    return dates.length ? `${dates[0]} ${dates[dates.length - 1]}` : "";
  }, [ready, body, settings]);

  useEffect(() => {
    if (!range) return undefined;
    let stale = false;
    const [start, end] = range.split(" ");
    api.get("/expenses/filter", { params: { start, end } })
      .then((res) => { if (!stale) setSaved({ range, expenses: res.data, failed: false }); })
      .catch(() => { if (!stale) setSaved({ range, expenses: NONE, failed: true }); });
    return () => { stale = true; };
  }, [range]);

  const checking = Boolean(range) && saved.range !== range;
  const rows = useMemo(() => {
    if (!ready || checking) return NONE;
    return buildRows(body, settings, suggestions, range ? saved.expenses : NONE)
      .map((r) => ({ ...r, category: categories[r.title.toLowerCase()] || r.category }));
  }, [ready, checking, body, settings, suggestions, range, saved, categories]);

  const isTicked = (row) => ticks[row.index] ?? row.status === "ok";
  const usable = rows.filter((r) => r.status === "ok" || r.status === "duplicate");
  const chosen = usable.filter(isTicked);
  const count = (status) => rows.filter((r) => r.status === status).length;
  const allTicked = usable.length > 0 && chosen.length === usable.length;
  const pages = Math.ceil(rows.length / PAGE_SIZE);

  const save = () => {
    setBusy(true);
    const expenses = chosen.map(({ title, amount, category, date, paymentMethod, note, tags }) => ({ title, amount, category, date, paymentMethod, note, tags }));
    api.post("/expenses/import", { expenses })
      .then((res) => {
        toast.success(`${plural(res.data.imported, "expense")} imported`);
        navigate("/expenses");
      })
      .catch((err) => {
        toast.error(errorMessage(err, "Nothing was imported. Please try again."));
        setBusy(false);
      });
  };

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="page-header">
        <div>
          <h1>Import expenses</h1>
          <p className="page-sub" style={{ overflowWrap: "anywhere" }}>{file ? file.name : "Add many expenses at once from a CSV file."}</p>
        </div>
        {file
          ? <button className="btn-secondary" onClick={() => { setFile(null); setSettings(null); }} disabled={busy}>Choose another file</button>
          : <Link to="/expenses" className="btn-secondary">Back to expenses</Link>}
      </div>

      {!file && <FilePicker onFile={read} error={fileError} />}
      {file && <ColumnSettings settings={settings} onChange={change} />}

      {file && (
        <section className="card" aria-labelledby="preview-title" aria-busy={checking}>
          <h2 id="preview-title" className="card-title">2. Check the rows</h2>
          {!ready && <p className="page-sub">Choose the date, title and amount columns to see the rows.</p>}
          {checking && <div className="skeleton" style={{ height: 200, marginTop: 16 }} />}
          {ready && !checking && (
            <>
              <p className="page-sub" style={{ margin: "6px 0 4px" }} aria-live="polite">
                {[
                  `${count("ok")} ready`,
                  count("duplicate") > 0 && `${plural(count("duplicate"), "possible duplicate")}, not ticked`,
                  count("skipped") > 0 && `${count("skipped")} skipped (not spending)`,
                  count("problem") > 0 && `${plural(count("problem"), "row")} with a problem`,
                ].filter(Boolean).join(" · ")}
              </p>
              <p className="stat-helper">Changing a category changes every row with the same title.</p>
              {saved.failed && <div className="alert alert-warn" role="alert" style={{ marginTop: 12 }}>Couldn't check which of these you already have. Look for duplicates yourself before importing.</div>}
              <div className="row-item import-row">
                <input type="checkbox" className="check" id="tick-all" checked={allTicked} disabled={!usable.length}
                  ref={(el) => { if (el) el.indeterminate = chosen.length > 0 && !allTicked; }}
                  onChange={() => setTicks(Object.fromEntries(usable.map((r) => [r.index, !allTicked])))} />
                <label htmlFor="tick-all" className="field-label">Select all rows that can be imported</label>
              </div>
              <div className="row-list">
                {rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((row) => (
                  <PreviewRow key={row.index} row={row} ticked={(row.status === "ok" || row.status === "duplicate") && isTicked(row)}
                    onTick={(value) => setTicks((t) => ({ ...t, [row.index]: value }))}
                    onCategory={(value) => setCategories((c) => ({ ...c, [row.title.toLowerCase()]: value }))} />
                ))}
              </div>
              {pages > 1 && (
                <nav className="pager" aria-label="Pages" style={{ marginTop: 14 }}>
                  <span>{page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, rows.length)} of {rows.length}</span>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button className="btn-secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
                    <button className="btn-secondary" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</button>
                  </div>
                </nav>
              )}
            </>
          )}
        </section>
      )}

      {ready && !checking && (
        <div className="import-bar">
          <span><strong>{plural(chosen.length, "expense")}</strong> · {formatCurrency(chosen.reduce((sum, r) => sum + r.amount, 0))}</span>
          <button className="btn-primary" onClick={save} disabled={busy || !chosen.length}>{busy ? "Importing…" : `Import ${plural(chosen.length, "expense")}`}</button>
        </div>
      )}
    </div>
  );
}

export default ImportPage;

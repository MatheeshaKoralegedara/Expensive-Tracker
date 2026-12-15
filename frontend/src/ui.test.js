import React from "react";
import { TextDecoder } from "util";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import api from "./api";
import { ToastProvider } from "./components/Toast";
import ExpenseForm from "./components/ExpenseForm";
import ExpensesPage from "./pages/ExpensesPage";
import Dashboard from "./components/Dashboard";
import BudgetsPage from "./pages/BudgetsPage";
import GoalsPage from "./pages/GoalsPage";
import ImportPage from "./pages/ImportPage";
import RecurringPage from "./pages/RecurringPage";
import AppShell from "./components/AppShell";
import Login from "./components/Login";
import Register from "./components/Register";
import VerifyCode from "./components/VerifyCode";
import VerifyEmail from "./components/VerifyEmail";
import { budgetWarnings } from "./lib/budgets";
import { buildRows, guessSettings, parseAmount, parseCsv, parseDate } from "./lib/csv";
import { goalProgress } from "./lib/goals";
import { formatCurrency, formatDay, monthOf, monthRange, shiftMonth, todayIso, yesterdayIso } from "./lib/format";

jest.mock("./api", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));

// Browsers have this; the test environment does not.
global.TextDecoder = TextDecoder;

// Chart.js needs a real canvas; the chart itself is not under test here.
jest.mock("react-chartjs-2", () => ({ Bar: () => null }));

const SUGGESTIONS = [
  { title: "Keells groceries", category: "Food", paymentMethod: "Card" },
  { title: "Bus pass", category: "Transportation", paymentMethod: null },
];

const EXPENSES = [
  { id: 2, title: "Coffee", amount: 450, category: "Food", date: "2026-12-10", paymentMethod: "Cash", note: "with team", tags: ["work"] },
  { id: 3, title: "Bus pass", amount: 1200, category: "Transportation", date: "2026-12-05", paymentMethod: null, note: null, tags: [] },
  { id: 1, title: "Rent", amount: 50000, category: "Bills", date: "2026-12-01", paymentMethod: null, note: null, tags: [] },
];

const SUMMARY = {
  month: monthOf(todayIso()), total: 1000, count: 2, limit: 5000, averagePerDay: 66.67,
  comparison: { current: 1000, previous: 1250, previousFrom: "2026-11-01", previousTo: "2026-11-15" },
  daily: [{ date: todayIso(), amount: 1000 }],
  categories: [{ name: "Food", spent: 900, limit: 800 }, { name: "Bills", spent: 100, limit: 1000 }],
  week: null,
  recent: [{ id: 1, title: "Keells", amount: 900, category: "Food", date: todayIso() }],
};

const RECURRING = {
  items: [
    { id: 7, title: "Electricity", amount: 5000, category: "Bills", paymentMethod: null, frequency: "MONTHLY", nextDate: yesterdayIso(), endDate: null, autoAdd: false, paused: false, ended: false },
    { id: 8, title: "Netflix", amount: 1500, category: "Entertainment", paymentMethod: "Card", frequency: "MONTHLY", nextDate: "2099-01-01", endDate: null, autoAdd: true, paused: true, ended: false },
  ],
  monthlyCost: 5000, dueThisMonth: 3000,
  upcoming: [{ id: 7, title: "Electricity", amount: 5000, category: "Bills", date: yesterdayIso(), payable: true, waiting: 1 }],
};

function pageOf(items, extra = {}) {
  return {
    items, page: 0, size: 20, totalItems: items.length, totalPages: items.length ? 1 : 0,
    totalAmount: items.reduce((sum, e) => sum + e.amount, 0), ...extra,
  };
}

/** Answers each GET by URL; `responses` overrides the defaults. */
function mockGet(responses = {}) {
  const all = { "/expenses/suggestions": SUGGESTIONS, "/expenses/search": pageOf(EXPENSES), "/recurring": { items: [], upcoming: [], monthlyCost: 0, dueThisMonth: 0 }, "/insights": [], "/goals": [], ...responses };
  api.get.mockImplementation((url) => Promise.resolve({ data: all[url] }));
}

const searches = () => api.get.mock.calls.filter(([url]) => url === "/expenses/search").map(([, config]) => config.params);

function renderWithApp(ui, route = "/") {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGet();
  localStorage.clear();
  localStorage.setItem("username", "alice");
  localStorage.setItem("firstName", "Alice");
  sessionStorage.setItem("recurringRun", `alice ${todayIso()}`); // already done today
});

describe("format helpers", () => {
  test("formats rupees with two decimals", () => {
    expect(formatCurrency(1250)).toBe("Rs. 1,250.00");
    expect(formatCurrency("0.3")).toBe("Rs. 0.30");
    expect(formatCurrency(null)).toBe("Rs. 0.00");
  });

  test("names today and yesterday", () => {
    expect(formatDay(todayIso())).toBe("Today");
    expect(formatDay(yesterdayIso())).toBe("Yesterday");
  });
});

describe("ExpenseForm", () => {
  test("shows errors and does not call the API when empty", async () => {
    renderWithApp(<ExpenseForm />);
    await screen.findByRole("button", { name: /Keells groceries/ });
    userEvent.click(screen.getByRole("button", { name: "Add expense" }));

    expect(screen.getByText("Enter an amount")).toBeTruthy();
    expect(screen.getByText("Enter what the expense was for")).toBeTruthy();
    expect(screen.getByText("Pick a category")).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();
  });

  test("rejects more than two decimal places", async () => {
    renderWithApp(<ExpenseForm />);
    await screen.findByRole("button", { name: /Keells groceries/ });
    userEvent.type(screen.getByLabelText("Amount"), "10.555");
    userEvent.click(screen.getByRole("button", { name: "Add expense" }));
    expect(screen.getByText("Use at most 2 decimal places")).toBeTruthy();
  });

  test("posts every field and confirms", async () => {
    api.post.mockResolvedValue({ data: { id: 1 } });
    renderWithApp(<ExpenseForm />);

    userEvent.type(screen.getByLabelText("Amount"), "1250.50");
    userEvent.type(screen.getByLabelText("What was it for?"), "Groceries");
    userEvent.click(screen.getByRole("button", { name: "Food" }));
    userEvent.click(screen.getByRole("button", { name: "Card" }));
    userEvent.click(screen.getByRole("button", { name: /note or tags/ }));
    userEvent.type(screen.getByLabelText("Note (optional)"), "weekly shop");
    userEvent.type(screen.getByLabelText("Tags (optional)"), "#Family, home, family");
    userEvent.click(screen.getByRole("button", { name: "Add expense" }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/expenses", {
      title: "Groceries", amount: 1250.5, category: "Food", date: todayIso(),
      paymentMethod: "Card", note: "weekly shop", tags: ["family", "home"],
    }));
    expect(await screen.findByText("Expense added")).toBeTruthy();
    expect(screen.getByLabelText("What was it for?").value).toBe("");
  });

  test("a suggestion fills in the title, category and payment method", async () => {
    renderWithApp(<ExpenseForm />);
    await screen.findByRole("button", { name: /Bus pass/ });
    userEvent.type(screen.getByLabelText("What was it for?"), "kee");
    expect(screen.queryByRole("button", { name: /Bus pass/ })).toBeNull();

    userEvent.click(screen.getByRole("button", { name: /Keells groceries/ }));
    expect(screen.getByLabelText("What was it for?").value).toBe("Keells groceries");
    expect(screen.getByRole("button", { name: "Food" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Card" }).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("ExpensesPage", () => {
  test("shows the server's count and total, notes and tags", async () => {
    mockGet({ "/expenses/search": pageOf(EXPENSES, { totalItems: 45, totalPages: 3, totalAmount: 99999.5 }) });
    renderWithApp(<ExpensesPage />);

    expect((await screen.findAllByText("#work")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("with team").length).toBeGreaterThan(0);
    expect(screen.getByText("45 expenses")).toBeTruthy();
    expect(screen.getByText("Rs. 99,999.50")).toBeTruthy();
    expect(screen.getByText("1–3 of 45")).toBeTruthy();

    userEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(searches().pop()).toMatchObject({ page: 1 }));
  });

  test("sends filters and sorting to the server", async () => {
    renderWithApp(<ExpensesPage />);
    await screen.findAllByText("Coffee");
    expect(searches()).toEqual([{ sort: "date", dir: "desc", page: 0, size: 20 }]);

    userEvent.type(screen.getByLabelText("Search"), "cof");
    userEvent.selectOptions(screen.getByLabelText("Paid with"), "Cash");
    await waitFor(() => expect(searches().pop()).toMatchObject({ q: "cof", paymentMethod: "Cash", page: 0 }));

    userEvent.click(screen.getByRole("button", { name: /^Amount/ }));
    await waitFor(() => expect(searches().pop()).toMatchObject({ q: "cof", sort: "amount", dir: "desc" }));
  });

  test("exports everything that matches the filters", async () => {
    URL.createObjectURL = jest.fn(() => "blob:x");
    URL.revokeObjectURL = jest.fn();
    const click = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    mockGet({ "/expenses/export": "csv", "/expenses/search": pageOf(EXPENSES, { totalItems: 45 }) });
    renderWithApp(<ExpensesPage />, "/expenses?category=Food");
    await screen.findAllByText("Coffee");
    userEvent.click(screen.getByRole("button", { name: "Export" }));
    expect(await screen.findByText("45 expenses exported")).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith("/expenses/export", { params: { category: "Food", sort: "date", dir: "desc" }, responseType: "blob" });
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });

  test("starts with the filters in the address", async () => {
    renderWithApp(<ExpensesPage />, "/expenses?category=Food&from=2026-12-01&to=2026-12-31");
    await screen.findAllByText("Coffee");
    expect(searches()).toEqual([{ category: "Food", from: "2026-12-01", to: "2026-12-31", sort: "date", dir: "desc", page: 0, size: 20 }]);
    expect(screen.getByLabelText("Category").value).toBe("Food");
  });

  test("changes the category of the selected expenses", async () => {
    api.post.mockResolvedValue({ data: { affected: 2 } });
    renderWithApp(<ExpensesPage />);
    await screen.findAllByText("Coffee");

    userEvent.click(screen.getAllByLabelText("Select Coffee")[0]);
    userEvent.click(screen.getAllByLabelText("Select Rent")[0]);
    expect(screen.getByText("2 selected")).toBeTruthy();
    expect(screen.getByText("Rs. 50,450.00")).toBeTruthy();

    userEvent.selectOptions(screen.getByLabelText("Change category"), "Other");
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/expenses/bulk", { ids: [2, 1], action: "SET_CATEGORY", value: "Other" }));
    expect(await screen.findByText("2 expenses moved to Other")).toBeTruthy();
    await waitFor(() => expect(screen.queryByText("2 selected")).toBeNull());
  });

  test("asks before deleting, then reloads", async () => {
    api.post.mockResolvedValue({ data: { affected: 1 } });
    renderWithApp(<ExpensesPage />);

    userEvent.click(await screen.findByRole("button", { name: "Delete Coffee" }));
    const dialog = screen.getByRole("alertdialog");
    expect(api.post).not.toHaveBeenCalled();

    mockGet({ "/expenses/search": pageOf(EXPENSES.slice(1)) });
    userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/expenses/bulk", { ids: [2], action: "DELETE", value: null }));
    await waitFor(() => expect(screen.queryAllByText("Coffee")).toHaveLength(0));
    expect(screen.getByText("Expense deleted")).toBeTruthy();
  });

  test("goes back a page when the current one no longer exists", async () => {
    api.get.mockImplementation((url, config) => Promise.resolve({
      data: config.params.page === 0
        ? pageOf(EXPENSES, { totalPages: 2, totalItems: 23 })
        : pageOf([], { page: 1, totalPages: 1, totalItems: 20 }),
    }));
    renderWithApp(<ExpensesPage />);
    userEvent.click(await screen.findByRole("button", { name: "Next" }));
    await waitFor(() => expect(searches().map((p) => p.page)).toEqual([0, 1, 0]));
    expect((await screen.findAllByText("Coffee")).length).toBeGreaterThan(0);
  });

  test("shows an error with a retry when loading fails", async () => {
    api.get.mockRejectedValueOnce({ response: { data: { message: "Server down" } } });
    renderWithApp(<ExpensesPage />);
    expect(await screen.findByText("Server down")).toBeTruthy();

    userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect((await screen.findAllByText("Rent")).length).toBeGreaterThan(0);
  });
});

describe("Quick add", () => {
  const openWithShortcut = () => fireEvent.keyDown(document, { key: "k", ctrlKey: true });

  const fillIn = (dialog, title) => {
    userEvent.type(within(dialog).getByLabelText("Amount"), "100");
    userEvent.type(within(dialog).getByLabelText("What was it for?"), title);
    userEvent.click(within(dialog).getByRole("button", { name: "Food" }));
  };

  test("Ctrl+K opens it, 'add another' keeps it open, saving closes it and reloads the page", async () => {
    api.post.mockResolvedValue({ data: { id: 9 } });
    renderWithApp(<AppShell><ExpensesPage /></AppShell>, "/expenses");
    await screen.findAllByText("Coffee");
    expect(searches()).toHaveLength(1);

    openWithShortcut();
    const dialog = screen.getByRole("dialog", { name: "Add expense" });
    fillIn(dialog, "Tea");
    userEvent.click(within(dialog).getByRole("button", { name: "Save & add another" }));
    await waitFor(() => expect(searches()).toHaveLength(2));
    expect(within(dialog).getByLabelText("Amount").value).toBe("");

    fillIn(dialog, "Cake");
    userEvent.click(within(dialog).getByRole("button", { name: "Add expense" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(searches()).toHaveLength(3));
    expect(api.post).toHaveBeenCalledTimes(2);
  });

  test("Esc closes it", async () => {
    renderWithApp(<AppShell><p>content</p></AppShell>);
    openWithShortcut();
    await screen.findByRole("button", { name: /Keells groceries/ });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("Dashboard", () => {
  const month = monthOf(todayIso());
  const lastMonth = shiftMonth(month, -1);
  const { from, to } = monthRange(month);

  test("shows the month, the comparison and the budgets", async () => {
    mockGet({ "/summary": SUMMARY });
    renderWithApp(<Dashboard />);

    expect((await screen.findAllByText("Rs. 1,000.00")).length).toBeGreaterThan(0);
    expect(api.get).toHaveBeenCalledWith("/summary", { params: { month, today: todayIso() } });
    expect(screen.getByText("less than 1–15 Nov (20%)")).toBeTruthy();
    expect(screen.getByText("Rs. 4,000.00 left")).toBeTruthy();
    expect(screen.getByText("Rs. 100.00 over")).toBeTruthy();
    expect(screen.getByText("112% used")).toBeTruthy();
    expect(screen.queryByText("10% used")).toBeNull(); // Bills is fine, so it is not listed
    expect(screen.getByText("Keells")).toBeTruthy();
    expect(screen.getByRole("link", { name: /^Food/ }).getAttribute("href"))
      .toBe(`/expenses?category=Food&from=${from}&to=${to}`);
  });

  test("shows bills, what is left after them, and insights", async () => {
    mockGet({
      "/summary": SUMMARY,
      "/recurring": RECURRING,
      "/insights": [
        { type: "CATEGORY_UP", name: "Food", amount: 1400, usual: 1000 },
        { type: "EXPECTED_TOTAL", name: null, amount: 48040, usual: 45000 },
        { type: "WEEKDAY", name: "SATURDAY", amount: 900, usual: null },
      ],
    });
    const { container } = renderWithApp(<Dashboard />);
    expect(await screen.findByRole("button", { name: "Pay Electricity" })).toBeTruthy();
    expect(screen.getByText("1 day overdue")).toBeTruthy();
    expect(screen.getByText(/Rs. 1,000.00 left after Rs. 3,000.00 of bills still due/)).toBeTruthy();
    await screen.findByText("Insights");
    expect(container.textContent).toContain("Food is 40% higher than usual at this point in the month: Rs. 1,400 instead of Rs. 1,000");
    expect(container.textContent).toContain("about Rs. 48,000 this month");
    expect(container.textContent).toContain("You spend most on Saturdays");
  });

  test("switches month, but not past the current one", async () => {
    mockGet({ "/summary": SUMMARY });
    renderWithApp(<Dashboard />);
    await screen.findByText("Keells");
    expect(screen.getByRole("button", { name: "Next month" }).disabled).toBe(true);

    mockGet({ "/summary": { ...SUMMARY, month: lastMonth, week: null } });
    userEvent.click(screen.getByRole("button", { name: "Previous month" }));
    expect(await screen.findByText("Compared with your current limits")).toBeTruthy();
    expect(api.get.mock.calls.pop()[1].params.month).toBe(lastMonth);
    expect(screen.getByRole("button", { name: "Next month" }).disabled).toBe(false);
  });

  test("invites you to set a budget when there is none", async () => {
    mockGet({ "/summary": { ...SUMMARY, limit: null, categories: [], recent: [], total: 0, count: 0, comparison: { ...SUMMARY.comparison, current: 0, previous: 0 } } });
    renderWithApp(<Dashboard />);
    expect((await screen.findByRole("link", { name: "Set budget" })).getAttribute("href")).toBe("/budgets");
    expect(screen.getByText("Nothing recorded for 1–15 Nov")).toBeTruthy();
  });
});

describe("Budgets", () => {
  test("shows the limits, checks the amounts and saves them", async () => {
    api.put.mockResolvedValue({ data: "" });
    mockGet({ "/summary": SUMMARY });
    renderWithApp(<BudgetsPage />);

    const food = await screen.findByLabelText("Monthly limit (Rs.) for Food");
    expect(food.value).toBe("800");
    userEvent.clear(food);
    userEvent.type(food, "abc");
    userEvent.click(screen.getByRole("button", { name: "Save budgets" }));
    expect(screen.getByText(/Enter an amount like/)).toBeTruthy();
    expect(api.put).not.toHaveBeenCalled();

    userEvent.clear(food);
    userEvent.type(food, "12,500.50");
    expect(screen.getByText(/more than your limit for all spending/)).toBeTruthy();
    userEvent.click(screen.getByRole("button", { name: "Save budgets" }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith("/budgets", {
      overall: 5000,
      categories: { Food: 12500.5, Transportation: null, Bills: 1000, Entertainment: null, Health: null, Other: null },
    }));
    expect(await screen.findByText("Budgets saved")).toBeTruthy();
  });

  test("warns only when an expense passes 80% or 100%", async () => {
    const at = (spent, limit) => mockGet({ "/summary": { total: spent, limit: null, categories: [{ name: "Food", spent, limit }] } });
    const added = { amount: 100, category: "Food", date: todayIso() };
    at(850, 1000);
    expect(await budgetWarnings(added)).toEqual(["Food is at 85% of its monthly limit"]);
    at(950, 1000);
    expect(await budgetWarnings(added)).toEqual([]);
    at(1000, 1000);
    expect(await budgetWarnings(added)).toEqual(["Food has reached its monthly limit"]);
    at(1050, 1000);
    expect(await budgetWarnings(added)).toEqual(["Food is Rs. 50.00 over its monthly limit"]);
    expect(await budgetWarnings({ ...added, date: "2020-01-01" })).toEqual([]);
  });
});

describe("Recurring", () => {
  test("pays a bill with a changed amount", async () => {
    api.post.mockResolvedValue({ data: "" });
    mockGet({ "/recurring": RECURRING, "/summary": SUMMARY });
    renderWithApp(<AppShell><RecurringPage /></AppShell>);

    userEvent.click(await screen.findByRole("button", { name: "Pay Electricity" }));
    const dialog = screen.getByRole("dialog", { name: "Pay Electricity" });
    const amount = within(dialog).getByLabelText("Amount (Rs.)");
    expect(amount.value).toBe("5000.00");
    expect(within(dialog).getByLabelText("Expense date").value).toBe(yesterdayIso());
    userEvent.clear(amount);
    userEvent.type(amount, "4321.5");
    userEvent.click(within(dialog).getByRole("button", { name: "Save expense" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/recurring/7/pay", { dueDate: yesterdayIso(), amount: 4321.5, date: yesterdayIso() }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.get.mock.calls.filter(([url]) => url === "/recurring")).toHaveLength(2);
  });

  test("checks and saves a new one", async () => {
    api.post.mockResolvedValue({ data: "" });
    renderWithApp(<AppShell><RecurringPage /></AppShell>);
    userEvent.click(await screen.findByRole("button", { name: "Add recurring" }));
    const drawer = screen.getByRole("dialog");
    userEvent.click(within(drawer).getByRole("button", { name: "Add recurring expense" }));
    expect(within(drawer).getByText("Enter a name, like Rent")).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();

    userEvent.type(within(drawer).getByLabelText("Name"), "Rent");
    userEvent.type(within(drawer).getByLabelText("Amount (Rs.)"), "50000");
    userEvent.selectOptions(within(drawer).getByLabelText("Category"), "Bills");
    userEvent.click(within(drawer).getByLabelText(/Ask me first/));
    userEvent.click(within(drawer).getByRole("button", { name: "Add recurring expense" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/recurring", {
      title: "Rent", amount: 50000, category: "Bills", paymentMethod: null, frequency: "MONTHLY",
      nextDate: todayIso(), endDate: null, autoAdd: false,
    }, { params: { today: todayIso() } }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  test("resumes a paused one", async () => {
    api.put.mockResolvedValue({ data: "" });
    mockGet({ "/recurring": RECURRING });
    renderWithApp(<AppShell><RecurringPage /></AppShell>);
    userEvent.click(await screen.findByRole("button", { name: "Resume Netflix" }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith("/recurring/8/paused", null, { params: { value: false, today: todayIso() } }));
    expect(await screen.findByText("Netflix is active again")).toBeTruthy();
  });

  test("opening the app adds what is due, once a day", async () => {
    sessionStorage.clear();
    api.post.mockResolvedValue({ data: { added: 2 } });
    const first = renderWithApp(<AppShell><ExpensesPage /></AppShell>);
    expect(await screen.findByText("2 recurring expenses were added")).toBeTruthy();
    await waitFor(() => expect(searches()).toHaveLength(2));
    first.unmount();
    renderWithApp(<AppShell><p>content</p></AppShell>);
    expect(api.post).toHaveBeenCalledTimes(1);
  });
});

describe("CSV files", () => {
  const read = (text, saved = [], suggestions = []) => {
    const rows = parseCsv(text);
    const settings = guessSettings(rows);
    return { settings, rows: buildRows(rows.slice(settings.heading + 1), settings, suggestions, saved) };
  };

  test("handles quotes, line breaks in cells, and other separators", () => {
    expect(parseCsv('\uFEFFa,"b, ""c""\nd"\r\n\r\n1,2')).toEqual([["a", 'b, "c"\nd'], ["1", "2"]]);
    expect(parseCsv("a;b;c\n1,5;2;3")).toEqual([["a", "b", "c"], ["1,5", "2", "3"]]);
  });

  test("reads dates and refuses impossible ones", () => {
    expect(parseDate("05/12/2026", "DMY")).toBe("2026-12-05");
    expect(parseDate("05/12/2026", "MDY")).toBe("2026-05-12");
    expect(parseDate("2026-12-05T10:15", "YMD")).toBe("2026-12-05");
    expect(parseDate("5-Dec-26", "MDY")).toBe("2026-12-05");
    expect(parseDate("Dec 5, 2026", "DMY")).toBe("2026-12-05");
    expect(parseDate("31/02/2026", "DMY")).toBeNull();
    expect(parseDate("soon", "DMY")).toBeNull();
  });

  test("reads amounts", () => {
    expect(parseAmount("Rs. 1,250.50")).toMatchObject({ value: 1250.5, negative: false });
    expect(parseAmount("(500.00)")).toMatchObject({ value: 500, negative: true });
    expect(parseAmount("1.250,50")).toMatchObject({ value: 1250.5 });
    expect(parseAmount("12,500")).toMatchObject({ value: 12500 });
    expect(parseAmount("75.00 CR")).toMatchObject({ value: 75, mark: "CR" });
    expect(parseAmount("n/a")).toBeNull();
  });

  test("understands a bank statement with account details on top", () => {
    const { settings, rows } = read(
      "Account,123456\nName,A User\nTxn Date,Value Date,Description,Debit,Credit,Balance\n" +
      "13/12/2026,13/12/2026,KEELLS SUPER,\"4,250.00\",,900.00\n14/12/2026,14/12/2026,SALARY,,\"90,000.00\",5.00\n15/12/2026,15/12/2026,ATM,abc,,1.00"
    );
    expect(settings).toMatchObject({ heading: 2, dateFormat: "DMY", negative: false });
    expect(settings.columns).toMatchObject({ date: 0, title: 2, amount: 3, category: "" });
    expect(rows.map((r) => [r.status, r.message])).toEqual([["ok", ""], ["skipped", "No amount"], ["problem", '"abc" is not an amount']]);
    expect(rows[0]).toMatchObject({ date: "2026-12-13", title: "KEELLS SUPER", amount: 4250, category: "Other" });
  });

  test("finds money in, usual categories and duplicates", () => {
    const { settings, rows } = read(
      "Date,Description,Amount\n2026-12-01,coffee,-300\n2026-12-01,coffee,-300\n2026-12-02,Refund,300\n2026-12-03,Bus,-50",
      [{ date: "2026-12-01", amount: 300 }], [{ title: "Coffee", category: "Food" }]
    );
    expect(settings.negative).toBe(true);
    // One saved coffee explains one of the two.
    expect(rows.map((r) => r.status)).toEqual(["duplicate", "ok", "skipped", "ok"]);
    expect(rows[0].category).toBe("Food");
  });

  test("reads back our own export", () => {
    const { rows } = read('Date,Title,Category,Amount,Paid with,Note,Tags\r\n2026-12-01,\'=sum,Bills,10.50,Card,"a\nb","home, work"\r\n');
    expect(rows[0]).toMatchObject({ status: "ok", title: "=sum", category: "Bills", amount: 10.5, paymentMethod: "Card", note: "a\nb", tags: ["home", "work"] });
  });
});

describe("Import page", () => {
  test("previews the file and imports the ticked rows", async () => {
    api.post.mockResolvedValue({ data: { imported: 2 } });
    mockGet({ "/expenses/filter": [{ date: "2026-12-03", amount: 99 }] });
    const { container } = renderWithApp(<ImportPage />);
    const text = "Date,Title,Amount\n2026-12-01,Tea,50\n2026-12-02,Tea,60\n2026-12-03,Cake,99\n2026-12-04,Broken,x";
    const file = { name: "bank.csv", size: 100, arrayBuffer: () => Promise.resolve(new Uint8Array([...text].map((c) => c.charCodeAt(0))).buffer) };
    fireEvent.change(container.querySelector("input[type=file]"), { target: { files: [file] } });

    expect(await screen.findByText("2 ready · 1 possible duplicate, not ticked · 1 row with a problem")).toBeTruthy();
    expect(screen.getByLabelText("Import Cake").checked).toBe(false);
    expect(screen.getByLabelText("Import Broken").disabled).toBe(true);
    userEvent.selectOptions(screen.getAllByLabelText("Category of Tea")[0], "Food");
    userEvent.click(screen.getByRole("button", { name: "Import 2 expenses" }));
    const row = { title: "Tea", category: "Food", paymentMethod: null, note: null, tags: [] };
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/expenses/import", {
      expenses: [{ ...row, amount: 50, date: "2026-12-01" }, { ...row, amount: 60, date: "2026-12-02" }],
    }));
    expect(await screen.findByText("2 expenses imported")).toBeTruthy();
  });

  test("explains a file it can't use", async () => {
    const { container } = renderWithApp(<ImportPage />);
    const file = { name: "x.csv", size: 5, arrayBuffer: () => Promise.resolve(new Uint8Array([104, 105]).buffer) };
    fireEvent.change(container.querySelector("input[type=file]"), { target: { files: [file] } });
    expect(await screen.findByText(/doesn't look like a CSV file/)).toBeTruthy();
  });
});

describe("Goals", () => {
  const goal = { id: 4, name: "Laptop", target: 120000, saved: 30000, targetDate: null, createdOn: "2026-01-01" };

  test("gives advice for the target date", () => {
    expect(goalProgress(goal)).toMatchObject({ percent: 25, text: "Rs. 90,000.00 to go" });
    expect(goalProgress({ ...goal, saved: 120000 })).toMatchObject({ percent: 100, reached: true, text: "Goal reached" });
    const dated = { ...goal, targetDate: "2027-01-01" };
    expect(goalProgress(dated, "2026-04-01")).toMatchObject({ tone: "" }); // a quarter saved in a quarter of the time
    const late = goalProgress(dated, "2026-10-01");
    expect(late.tone).toBe("warn");
    expect(late.text).toMatch(/^Behind: save Rs\. 29,7\d\d\.00 a month/);
    expect(goalProgress(dated, "2027-02-01").text).toBe("The date has passed with Rs. 90,000.00 to go");
  });

  test("adds money, and takes out no more than there is", async () => {
    api.post.mockResolvedValue({ data: "" });
    mockGet({ "/goals": [goal] });
    renderWithApp(<GoalsPage />);

    userEvent.click(await screen.findByRole("button", { name: "Take money out of Laptop" }));
    userEvent.type(screen.getByLabelText("Amount (Rs.)"), "30001");
    userEvent.click(screen.getByRole("button", { name: "Take out" }));
    expect(screen.getByText("You have saved Rs. 30,000.00")).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();
    userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    userEvent.click(screen.getByRole("button", { name: "Add money to Laptop" }));
    userEvent.type(screen.getByLabelText("Amount (Rs.)"), "500.50");
    userEvent.click(screen.getByRole("button", { name: "Add money" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/goals/4/entries", { amount: 500.5, date: todayIso() }));
    expect(await screen.findByText("Rs. 500.50 added to Laptop")).toBeTruthy();
  });
});

describe("AppShell", () => {
  test("marks the current page in the navigation", () => {
    renderWithApp(<AppShell><p>content</p></AppShell>, "/expenses");
    const sidebar = screen.getAllByRole("navigation", { name: "Main" })[0];
    expect(within(sidebar).getByRole("link", { name: "Expenses" }).className).toContain("active");
    expect(screen.getAllByRole("button", { name: "Add expense" }).length).toBeGreaterThan(0);
  });
});

// ---- email verification ----------------------------------------------

function fillRegistration() {
  const values = { "First name": "New", "Last name": "Person", Username: "newbie", Email: "new@example.com", Password: "Secret@123", "Confirm password": "Secret@123" };
  Object.entries(values).forEach(([label, value]) => fireEvent.change(screen.getByLabelText(label), { target: { value } }));
  userEvent.click(screen.getByRole("checkbox"));
  userEvent.click(screen.getByRole("button", { name: "Create account" }));
}

function renderAuth(route) {
  return renderWithApp(
    <Routes>
      <Route path="/" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/verify" element={<VerifyCode />} />
    </Routes>, route);
}

test("after sign-up the user types the code on its own page", async () => {
  api.post.mockResolvedValueOnce({ data: { email: "new@example.com", verificationEmailSent: true } });
  renderAuth("/register");
  fillRegistration();
  expect(await screen.findByRole("heading", { name: "Check your email" })).toBeTruthy();
  expect(screen.getByText("new@example.com")).toBeTruthy();
  expect(screen.getByRole("button", { name: /Resend code in \d+s/ }).disabled).toBe(true);

  const code = screen.getByLabelText("6-digit code");
  api.post.mockRejectedValueOnce({ response: { data: { message: "That code isn't right." } } });
  fireEvent.change(code, { target: { value: "000000" } });
  expect(await screen.findByText("That code isn't right.")).toBeTruthy();
  expect(code.value).toBe("");

  api.post.mockResolvedValueOnce({ data: {} });
  fireEvent.change(code, { target: { value: " 123 456 " } }); // pasted with spaces
  expect(await screen.findByRole("heading", { name: "Email verified" })).toBeTruthy();
  expect(api.post).toHaveBeenLastCalledWith("/auth/verify-code", { email: "new@example.com", code: "123456" });
});

test("when the email could not be sent, the code page says so and can send it again", async () => {
  api.post.mockResolvedValueOnce({ data: { email: "new@example.com", verificationEmailSent: false } });
  renderAuth("/register");
  fillRegistration();
  expect(await screen.findByRole("heading", { name: "Account created, email not sent" })).toBeTruthy();

  api.post.mockResolvedValueOnce({ data: {} });
  userEvent.click(screen.getByRole("button", { name: "Resend code" }));
  expect(await screen.findByText(/We sent a new code/)).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Check your email" })).toBeTruthy();
  expect((await screen.findByRole("button", { name: /Resend code in/ })).disabled).toBe(true);
});

test("signing in goes to the code page only when the account is not verified", async () => {
  renderAuth("/");
  userEvent.type(screen.getByLabelText("Username"), "newbie");
  userEvent.type(screen.getByLabelText("Password"), "x");

  api.post.mockRejectedValueOnce({ response: { data: { message: "Invalid username or password" } } });
  userEvent.click(screen.getByRole("button", { name: "Sign in" }));
  await screen.findByText("Invalid username or password");

  api.post.mockRejectedValueOnce({ response: { data: { message: "Please verify", unverifiedEmail: "new@example.com" } } });
  userEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByLabelText("6-digit code")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Resend code" }).disabled).toBe(false);
});

test("the code page without an email goes to sign in", () => {
  renderAuth("/verify");
  expect(screen.getByRole("heading", { name: "Sign in" })).toBeTruthy();
});

test("an expired link lets the user ask for a new one", async () => {
  api.post.mockRejectedValueOnce({ response: { data: { message: "This link has expired. Ask for a new one below." } } });
  renderWithApp(<VerifyEmail />, "/verify-email?token=old");
  expect(await screen.findByText(/This link has expired/)).toBeTruthy();

  userEvent.click(screen.getByRole("button", { name: "Resend verification email" }));
  expect(await screen.findByText("Enter the email you signed up with.")).toBeTruthy();

  api.post.mockRejectedValueOnce({ response: { data: { message: "We couldn't send the email right now." } } });
  userEvent.type(screen.getByLabelText("Email you signed up with"), "new@example.com");
  userEvent.click(screen.getByRole("button", { name: "Resend verification email" }));
  expect(await screen.findByText("We couldn't send the email right now.")).toBeTruthy();
});

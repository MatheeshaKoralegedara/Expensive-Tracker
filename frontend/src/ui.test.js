import React from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import api from "./api";
import { ToastProvider } from "./components/Toast";
import ExpenseForm from "./components/ExpenseForm";
import ExpensesPage from "./pages/ExpensesPage";
import Dashboard from "./components/Dashboard";
import AppShell from "./components/AppShell";
import { formatCurrency, formatDay, todayIso, yesterdayIso } from "./lib/format";

jest.mock("./api", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));

// Chart.js needs a real canvas; the chart itself is not under test here.
jest.mock("react-chartjs-2", () => ({ Bar: () => null }));

function renderWithApp(ui, route = "/") {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  localStorage.setItem("username", "alice");
  localStorage.setItem("firstName", "Alice");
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
  test("shows errors and does not call the API when empty", () => {
    renderWithApp(<ExpenseForm />);
    userEvent.click(screen.getByRole("button", { name: "Add expense" }));

    expect(screen.getByText("Enter an amount")).toBeTruthy();
    expect(screen.getByText("Enter what the expense was for")).toBeTruthy();
    expect(screen.getByText("Pick a category")).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();
  });

  test("rejects more than two decimal places", () => {
    renderWithApp(<ExpenseForm />);
    userEvent.type(screen.getByLabelText("Amount"), "10.555");
    userEvent.click(screen.getByRole("button", { name: "Add expense" }));
    expect(screen.getByText("Use at most 2 decimal places")).toBeTruthy();
  });

  test("posts the expense with the chosen category and confirms", async () => {
    api.post.mockResolvedValue({ data: { id: 1 } });
    renderWithApp(<ExpenseForm />);

    userEvent.type(screen.getByLabelText("Amount"), "1250.50");
    userEvent.type(screen.getByLabelText("What was it for?"), "Groceries");
    userEvent.click(screen.getByRole("button", { name: "Food" }));
    expect(screen.getByRole("button", { name: "Food" }).getAttribute("aria-pressed")).toBe("true");
    userEvent.click(screen.getByRole("button", { name: "Add expense" }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/expenses", {
      title: "Groceries", amount: 1250.5, category: "Food", date: todayIso(),
    }));
    expect(await screen.findByText("Expense added")).toBeTruthy();
    expect(screen.getByLabelText("What was it for?").value).toBe("");
  });
});

describe("ExpensesPage", () => {
  const expenses = [
    { id: 1, title: "Rent", amount: 50000, category: "Bills", date: "2026-12-01" },
    { id: 2, title: "Coffee", amount: 450, category: "Food", date: "2026-12-10" },
    { id: 3, title: "Bus pass", amount: 1200, category: "Transportation", date: "2026-12-05" },
  ];

  test("filters by search and shows the total of what is visible", async () => {
    api.get.mockResolvedValue({ data: expenses });
    renderWithApp(<ExpensesPage />);

    expect((await screen.findAllByText("Coffee")).length).toBeGreaterThan(0);
    userEvent.type(screen.getByLabelText("Search"), "cof");

    expect(screen.queryAllByText("Rent")).toHaveLength(0);
    expect(screen.getByText(/Total shown/).textContent).toContain("Rs. 450.00");
  });

  test("asks before deleting, then removes the expense", async () => {
    api.get.mockResolvedValue({ data: expenses });
    api.delete.mockResolvedValue({ data: "Deleted Successfully" });
    renderWithApp(<ExpensesPage />);

    userEvent.click(await screen.findByRole("button", { name: "Delete Coffee" }));
    const dialog = screen.getByRole("alertdialog");
    expect(api.delete).not.toHaveBeenCalled();

    userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith("/expenses/2"));
    await waitFor(() => expect(screen.queryAllByText("Coffee")).toHaveLength(0));
    expect(screen.getByText("Expense deleted")).toBeTruthy();
  });

  test("shows an error with a retry when loading fails", async () => {
    api.get.mockRejectedValueOnce({ response: { data: { message: "Server down" } } });
    renderWithApp(<ExpensesPage />);
    expect(await screen.findByText("Server down")).toBeTruthy();

    api.get.mockResolvedValue({ data: expenses });
    userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect((await screen.findAllByText("Rent")).length).toBeGreaterThan(0);
  });
});

describe("Dashboard", () => {
  test("shows totals, budget left and top category", async () => {
    const responses = {
      "/expenses/total": 1000.35,
      "/expenses/weekly-summary": 250,
      "/expenses/category-summary": { Food: 800.35, Bills: 200 },
      "/expenses/weekly-trend": { [todayIso()]: 250 },
      "/expenses": [{ id: 1, title: "Keells", amount: 800.35, category: "Food", date: todayIso() }],
      "/users/me": { weeklyBudget: 1000 },
    };
    api.get.mockImplementation((url) => Promise.resolve({ data: responses[url] }));
    renderWithApp(<Dashboard />);

    expect((await screen.findAllByText("Rs. 1,000.35")).length).toBeGreaterThan(0);
    expect(screen.getByText("Rs. 750.00 left")).toBeTruthy();
    expect(screen.getByText("25% of weekly budget")).toBeTruthy();
    expect(screen.getAllByText("Food").length).toBeGreaterThan(0);
    expect(screen.getByText("Keells")).toBeTruthy();
  });
});

describe("AppShell", () => {
  test("marks the current page in the navigation", () => {
    renderWithApp(<AppShell><p>content</p></AppShell>, "/expenses");
    const sidebar = screen.getAllByRole("navigation", { name: "Main" })[0];
    expect(within(sidebar).getByRole("link", { name: "Expenses" }).className).toContain("active");
    expect(screen.getAllByRole("link", { name: "Add expense" }).length).toBeGreaterThan(0);
  });
});

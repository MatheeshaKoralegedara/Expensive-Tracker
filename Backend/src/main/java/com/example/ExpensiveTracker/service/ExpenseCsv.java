package com.example.ExpensiveTracker.service;

import com.example.ExpensiveTracker.model.Expense;

import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

/** Writes expenses as CSV that Excel and Google Sheets open directly. */
final class ExpenseCsv {

    /** Without this mark Excel does not read the file as UTF-8, and Sinhala and Tamil text breaks. */
    private static final String BYTE_ORDER_MARK = "\uFEFF";

    private ExpenseCsv() {
    }

    static String write(List<Expense> expenses) {
        StringBuilder csv = new StringBuilder(BYTE_ORDER_MARK);
        row(csv, "Date", "Title", "Category", "Amount", "Paid with", "Note", "Tags");
        for (Expense e : expenses) {
            row(csv, String.valueOf(e.getDate()), text(e.getTitle()), text(e.getCategory()),
                    e.getAmount().toPlainString(), text(e.getPaymentMethod()), text(e.getNote()),
                    text(e.getTags().stream().sorted().collect(Collectors.joining(", "))));
        }
        return csv.toString();
    }

    private static void row(StringBuilder csv, String... cells) {
        csv.append(Arrays.stream(cells).map(ExpenseCsv::quote).collect(Collectors.joining(","))).append("\r\n");
    }

    /** A spreadsheet would run text starting with one of these as a formula; the ' makes it plain text. */
    private static String text(String value) {
        if (value == null) {
            return "";
        }
        return !value.isEmpty() && "=+-@\t\r".indexOf(value.charAt(0)) >= 0 ? "'" + value : value;
    }

    private static String quote(String cell) {
        return cell.matches("(?s).*[\",\r\n].*") ? '"' + cell.replace("\"", "\"\"") + '"' : cell;
    }
}

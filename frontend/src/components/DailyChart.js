import React from "react";
import { Bar } from "react-chartjs-2";
import { Chart as ChartJS, BarElement, CategoryScale, LinearScale, Tooltip } from "chart.js";
import { formatCurrency, formatCurrencyShort, formatDay, formatMonth } from "../lib/format";

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip);

const TICKS = { color: "#9A9DAB", font: { family: "Inter" } };

/** One bar per day of the month, with the same figures in a table for screen readers. */
function DailyChart({ daily, month }) {
  const values = daily.map((d) => Number(d.amount));
  const data = {
    labels: daily.map((d) => Number(d.date.slice(8))),
    datasets: [{
      label: "Spent",
      data: values,
      backgroundColor: "#8B7CFF",
      hoverBackgroundColor: "#A99BFF",
      borderRadius: { topLeft: 4, topRight: 4 },
      borderSkipped: "bottom",
      maxBarThickness: 24,
    }],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    // Days are narrow, so the whole column reacts and not just the bar.
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "#1E2028",
        borderColor: "#34364A",
        borderWidth: 1,
        titleColor: "#E6E7EC",
        bodyColor: "#B4B7C4",
        padding: 10,
        displayColors: false,
        callbacks: {
          title: (items) => (items.length ? formatDay(daily[items[0].dataIndex].date) : ""),
          label: (item) => formatCurrency(item.raw),
        },
      },
    },
    scales: {
      x: { grid: { display: false }, border: { display: false }, ticks: { ...TICKS, maxRotation: 0, autoSkipPadding: 10 } },
      y: {
        beginAtZero: true,
        grid: { color: "rgba(255,255,255,0.06)" },
        border: { display: false },
        ticks: { ...TICKS, maxTicksLimit: 5, callback: (v) => formatCurrencyShort(v) },
      },
    },
  };

  return (
    <>
      <div style={{ height: 280 }}>
        <Bar data={data} options={options} aria-label={`Spending per day in ${formatMonth(month)}`} role="img" />
      </div>
      <table className="sr-only">
        <caption>Spending per day in {formatMonth(month)}</caption>
        <thead><tr><th scope="col">Day</th><th scope="col">Spent</th></tr></thead>
        <tbody>
          {daily.map((d, i) => (
            <tr key={d.date}><th scope="row">{formatDay(d.date)}</th><td>{formatCurrency(values[i])}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export default DailyChart;

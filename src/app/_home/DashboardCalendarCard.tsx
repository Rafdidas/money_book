"use client";

import AppIcon from "@/components/common/AppIcon";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { formatDate } from "@/utils/date";
import { weekdayLabels } from "./constants";
import type { DashboardExpense } from "./recurringPayments";
import { formatCurrency, getVisibleMemo, isInvestmentItem, isSavingsItem } from "./utils";

type DashboardCalendarCardProps = {
  selectedDateKey: string;
  todayKey: string;
  currentYear: number;
  currentMonth: number;
  calendarDays: Date[];
  dayMap: Record<string, number>;
  items: DashboardExpense[];
  onMonthChange: (offset: number) => void;
  onDateSelect: (date: Date) => void;
};

export default function DashboardCalendarCard({
  selectedDateKey,
  todayKey,
  currentYear,
  currentMonth,
  calendarDays,
  dayMap,
  items,
  onMonthChange,
  onDateSelect,
}: DashboardCalendarCardProps) {
  return (
    <Card as="div" className="overview-card main-overview--calendar-card column-group--center">
      <div className="column-group column-group--gap-16">
        <div className="main-overview--section-header row-group row-group--center row-group--between">
          <h4 className="main-overview--title title--sm">
            {selectedDateKey.replaceAll("-", ".")} 현황
          </h4>
          <div className="main-overview--calendar-nav row-group row-group--center">
            <Button
              type="button"
              variant="subtle" size="sm" iconOnly
              aria-label="이전 달"
              onClick={() => onMonthChange(-1)}
            >
              <AppIcon name="chevron_left" />
            </Button>
            <span className="label--lg">
              {currentYear}.{String(currentMonth + 1).padStart(2, "0")}
            </span>
            <Button
              type="button"
              variant="subtle" size="sm" iconOnly
              aria-label="다음 달"
              onClick={() => onMonthChange(1)}
            >
              <AppIcon name="chevron_right" />
            </Button>
          </div>
        </div>
        <div className="main-overview--calendar">
          <div className="main-overview--weekday-row">
            {weekdayLabels.map((label) => (
              <span key={label} className="label--sm">
                {label}
              </span>
            ))}
          </div>
          <div className="main-overview--calendar-grid">
            {calendarDays.map((date) => {
              const key = formatDate(date);
              const isCurrentMonth = date.getMonth() === currentMonth;
              const isToday = key === todayKey;
              const isSelected = key === selectedDateKey;
              const hasEntries = Boolean(dayMap[key]);
              return (
                <button
                  key={key}
                  type="button"
                  className={`main-overview--day body--sm ${!isCurrentMonth ? "is-muted" : ""} ${isToday ? "is-today" : ""} ${isSelected ? "is-selected" : ""}`}
                  onClick={() => onDateSelect(date)}
                >
                  <span className="day-unit body--lg">{date.getDate()}</span>
                  {hasEntries ? (
                    <span className="main-overview--day-dot" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
        <div className="main-overview--calendar-footer column-group column-group--gap-8">
          <div className="row-group row-group--center row-group--between">
            <span className="bodyBold--md">선택일</span>
            <strong className="bodyBold--md">
              {items.length}건
            </strong>
          </div>
          <ul className="calendar-content column-group column-group--gap-4">
            {items.map((item) => {
              const isIncome = item.type === "income";
              const isSavings = isSavingsItem(item);
              const isInvestment = isInvestmentItem(item);
              const isPaused = item.status === "cancelled";
              return (
                <li
                  key={item.id}
                  className="calendar-content--item row-group row-group--center row-group--gap-16"
                >
                  <p className="calendar-content--sort">
                    <Badge
                      tone={
                        isInvestment
                          ? "violet"
                          : isSavings
                            ? "info"
                            : isIncome
                              ? "success"
                              : "danger"
                      }
                    >
                      {isInvestment
                        ? "투자"
                        : isSavings
                          ? "저축"
                          : isIncome
                            ? "수입"
                            : "지출"}
                    </Badge>
                    {isPaused ? <Badge>일시정지</Badge> : null}
                  </p>
                  <div className="row-group row-group--center row-group--gap-8">
                    <p className="calendar-content--num label--lg">
                      {item.category}
                    </p>
                    <p className="calendar-content--num label--lg">
                      {formatCurrency(item.amount)}
                    </p>
                  </div>
                  <p className="calendar-content--num label--lg">
                    {getVisibleMemo(item.memo) || "-"}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </Card>
  );
}

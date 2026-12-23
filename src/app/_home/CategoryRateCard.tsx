import type { CSSProperties } from "react";
import { Card } from "@/components/ui/Card";
import CategoryPieChart from "./charts/CategoryPieChart";
import { categoryChartColors } from "./constants";
import type { CategoryExpenseSlice } from "./types";

type CategoryRateCardProps = {
  items: CategoryExpenseSlice[];
};

export default function CategoryRateCard({ items }: CategoryRateCardProps) {
  return (
    <Card as="div" className="overview-card main-overview--category-rate-card column-group column-group--gap-16">
      <div className="column-group column-group--gap-16">
        <h4 className="main-overview--title title--sm">카테고리 지출 비율</h4>
        <div className="graph-section">
          <CategoryPieChart items={items} />
        </div>
      </div>
      <div className="column-group column-group--gap-16">
        <ul className="content-rate column-group column-group--gap-16">
          {items.length ? (
            items.map((item, index) => (
              <li
                key={item.category}
                className="column-group column-group--gap-8"
                style={
                  {
                    "--content-rate": `${item.percentage}%`,
                    "--content-rate-color":
                      categoryChartColors[index % categoryChartColors.length],
                  } as CSSProperties
                }
              >
                <div className="row-group row-group--center row-group--between">
                  <span className="label--lg">{item.category}</span>
                  <span className="bodyBold--md">
                    {item.percentage.toFixed(1)}%
                  </span>
                </div>
                <div
                  className="content-rate--percentage"
                  role="progressbar"
                  aria-label={`${item.category} ${item.percentage.toFixed(1)}%`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Number(item.percentage.toFixed(1))}
                />
              </li>
            ))
          ) : (
            <li className="content-rate--empty label--md">
              이번 달 지출 내역이 없습니다.
            </li>
          )}
        </ul>
      </div>
    </Card>
  );
}

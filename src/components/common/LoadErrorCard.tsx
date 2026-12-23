import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

type LoadErrorCardProps = {
  title: string;
  isRetrying: boolean;
  onRetry: () => void;
};

export default function LoadErrorCard({
  title,
  isRetrying,
  onRetry,
}: LoadErrorCardProps) {
  return (
    <Card as="section" className="overview-card column-group column-group--gap-16">
      {/* 다시 실패했을 때도 읽히도록, 조회 중에는 문구만 비운다. */}
      <div role="alert" className="column-group column-group--gap-8">
        {isRetrying ? null : (
          <>
            <h3 className="title--md">{title}</h3>
            <p className="label--md">
              저장된 기록이 지워진 것은 아니에요. 인터넷 연결을 확인한 뒤 다시 시도해주세요.
            </p>
          </>
        )}
      </div>
      {/* disabled는 포커스를 잃을 수 있어 aria-disabled를 쓴다. 중복 요청은 onRetry에서 막는다. */}
      <div>
        <Button variant="primary" aria-disabled={isRetrying} onClick={onRetry}>
          다시 시도
        </Button>
      </div>
    </Card>
  );
}

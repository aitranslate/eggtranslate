import { RiAlertLine, RiRefreshLine } from '@remixicon/react';
import { Button, Card, CardContent } from '@/components/ui';
import { getUserMessage } from '@/utils/errors';

export function DefaultErrorFallback({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const userMessage = getUserMessage(error);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
      <Card className="w-full max-w-md gap-6 py-8 shadow-lg">
        <CardContent className="px-8">
          <div className="mb-6 flex justify-center">
            <div className="flex size-16 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <RiAlertLine size={32} />
            </div>
          </div>
          <h1 className="mb-2 text-center text-2xl font-semibold tracking-tight">出错了</h1>
          <div className="mb-6 rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-center text-sm text-foreground">
            {userMessage}
          </div>
          {import.meta.env.DEV && (
            <details className="mb-6">
              <summary className="cursor-pointer text-sm text-muted-foreground transition-colors hover:text-foreground">技术详情</summary>
              <pre className="mt-2 max-h-40 overflow-auto rounded-md bg-muted p-3 text-xs text-muted-foreground">
                {error.name}: {error.message}{'\n'}{error.stack}
              </pre>
            </details>
          )}
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button onClick={onRetry} className="flex-1">
              <RiRefreshLine size={16} />
              重试
            </Button>
            <Button variant="outline" className="flex-1" onClick={() => { window.location.href = '/'; }}>
              返回首页
            </Button>
          </div>
          <p className="mt-6 text-center text-sm text-muted-foreground">如果问题持续存在，请刷新页面或联系技术支持</p>
        </CardContent>
      </Card>
    </div>
  );
}

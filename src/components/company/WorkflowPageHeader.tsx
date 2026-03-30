import React from 'react';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';

interface WorkflowPageHeaderSummaryItem {
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
}

interface WorkflowPageHeaderProps {
  systemHref: string;
  systemName: string;
  stepLabel: string;
  eyebrow: string;
  title: string;
  description: React.ReactNode;
  icon: LucideIcon;
  summaryItems?: WorkflowPageHeaderSummaryItem[];
  actions?: React.ReactNode;
}

const WorkflowPageHeader: React.FC<WorkflowPageHeaderProps> = ({
  systemHref,
  systemName,
  stepLabel,
  eyebrow,
  title,
  description,
  icon: Icon,
  summaryItems = [],
  actions,
}) => {
  return (
    <Card className="border-border/50 bg-gradient-to-br from-card via-card to-card/70 backdrop-blur-sm">
      <CardContent className="p-5 md:p-6">
        <div className="space-y-5">
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link to="/company/systems">Systems</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link to={systemHref}>{systemName}</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>{stepLabel}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>

          <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex items-start gap-4">
                <div className="rounded-xl border border-primary/20 bg-primary/10 p-3">
                  <Icon className="h-5 w-5 text-primary" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                    {eyebrow}
                  </p>
                  <h1 className="text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
                    {title}
                  </h1>
                  <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground md:text-base">
                    {description}
                  </p>
                </div>
              </div>
            </div>

            {(summaryItems.length > 0 || actions) && (
              <div className="space-y-3 xl:w-[360px]">
                {summaryItems.length > 0 && (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                    {summaryItems.map((item) => (
                      <div key={item.label} className="rounded-2xl border border-border/60 bg-background/30 p-4">
                        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                          {item.label}
                        </p>
                        <div className="mt-3 text-2xl font-semibold text-foreground">{item.value}</div>
                        {item.detail && (
                          <div className="mt-2 text-xs text-muted-foreground">{item.detail}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {actions}
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default WorkflowPageHeader;
